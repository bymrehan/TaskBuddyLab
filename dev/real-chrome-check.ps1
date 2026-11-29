# Loads the real, unpacked TaskBuddyLab into a throwaway headless Chrome via the
# DevTools protocol (Extensions.loadUnpacked), then opens its pages with the REAL
# chrome.* APIs, collects console errors/exceptions, runs a scripted smoke test
# and saves screenshots. Usage: powershell -File dev\real-chrome-check.ps1 [-OutDir path]
param([string]$OutDir = "$env:TEMP\taskbuddy-check", [string]$Ext = "")
$ErrorActionPreference = "Stop"
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
$ext = if ($Ext) { $Ext } else { Split-Path -Parent $PSScriptRoot }
New-Item -ItemType Directory -Force $OutDir | Out-Null
$prof = Join-Path $OutDir ("prof-" + [guid]::NewGuid().ToString("N").Substring(0, 6))
$port = 9333
$proc = Start-Process -FilePath $chrome -PassThru -ArgumentList "--headless=new", "--disable-gpu", "--remote-debugging-port=$port", "--enable-unsafe-extension-debugging", "--user-data-dir=$prof", "--window-size=1440,860", "--no-first-run", "about:blank"
Start-Sleep 3

$script:ws = $null; $script:nextId = 0
function Connect($url) {
  $script:ws = New-Object System.Net.WebSockets.ClientWebSocket
  $script:ws.Options.KeepAliveInterval = [TimeSpan]::FromSeconds(20)
  $script:ws.ConnectAsync([Uri]$url, [Threading.CancellationToken]::None).Wait()
}
$script:events = New-Object System.Collections.ArrayList
function Recv() {
  $buf = New-Object byte[] 1048576; $sb = New-Object Text.StringBuilder
  do {
    $seg = New-Object ArraySegment[byte] -ArgumentList (, $buf)
    $t = $script:ws.ReceiveAsync($seg, [Threading.CancellationToken]::None)
    if (-not $t.Wait(30000)) { throw "timeout" }
    [void]$sb.Append([Text.Encoding]::UTF8.GetString($buf, 0, $t.Result.Count))
  } while (-not $t.Result.EndOfMessage)
  return $sb.ToString()
}
function Send($method, $params, $session) {
  $script:nextId++
  $msg = @{ id = $script:nextId; method = $method; params = $(if ($params) { $params } else { @{} }) }
  if ($session) { $msg.sessionId = $session }
  $json = $msg | ConvertTo-Json -Depth 20 -Compress
  $bytes = [Text.Encoding]::UTF8.GetBytes($json)
  $script:ws.SendAsync((New-Object ArraySegment[byte] -ArgumentList (, $bytes)), [System.Net.WebSockets.WebSocketMessageType]::Text, $true, [Threading.CancellationToken]::None).Wait()
  while ($true) {
    $raw = Recv
    $o = $raw | ConvertFrom-Json
    if ($o.id -eq $script:nextId) { if ($o.error) { throw ("CDP " + $method + ": " + $o.error.message) }; return $o.result }
    [void]$script:events.Add($o)
  }
}
function Eval($session, $expr) {
  $r = Send "Runtime.evaluate" @{ expression = $expr; awaitPromise = $true; returnByValue = $true } $session
  if ($r.exceptionDetails) { return "EXCEPTION: " + $r.exceptionDetails.exception.description }
  return $r.result.value
}
function Shot($session, $file) {
  $r = Send "Page.captureScreenshot" @{ format = "png" } $session
  [IO.File]::WriteAllBytes((Join-Path $OutDir $file), [Convert]::FromBase64String($r.data))
}
function Errors() {
  $script:events | Where-Object { $_.method -eq "Runtime.exceptionThrown" -or ($_.method -eq "Runtime.consoleAPICalled" -and $_.params.type -eq "error") -or ($_.method -eq "Log.entryAdded" -and $_.params.entry.level -eq "error") } |
    ForEach-Object { if ($_.params.exceptionDetails) { "EXC " + $_.params.exceptionDetails.exception.description } elseif ($_.params.entry) { "LOG " + $_.params.entry.text + " " + $_.params.entry.url } else { "ERR " + (($_.params.args | ForEach-Object { $_.value + $_.description }) -join " ") } }
}
function OpenPage($url) {
  $t = Send "Target.createTarget" @{ url = $url }
  $a = Send "Target.attachToTarget" @{ targetId = $t.targetId; flatten = $true }
  Send "Runtime.enable" $null $a.sessionId | Out-Null
  Send "Log.enable" $null $a.sessionId | Out-Null
  Send "Page.enable" $null $a.sessionId | Out-Null
  return $a.sessionId
}
try {
  $ver = Invoke-RestMethod "http://localhost:$port/json/version"
  Connect $ver.webSocketDebuggerUrl
  $res = Send "Extensions.loadUnpacked" @{ path = $ext }
  $id = $res.id
  "Loaded extension id: $id"
  Start-Sleep 2
  $targets = (Send "Target.getTargets").targetInfos
  $sw = $targets | Where-Object { $_.type -eq "service_worker" -and $_.url -like "chrome-extension://$id/*" }
  "Service worker running: " + [bool]$sw + "  " + $sw.url
  if ($sw) {
    $swa = Send "Target.attachToTarget" @{ targetId = $sw.targetId; flatten = $true }
    Send "Runtime.enable" $null $swa.sessionId | Out-Null
    "SW alarms: " + (Eval $swa.sessionId "new Promise(r => chrome.alarms.getAll(a => r(a.map(x => x.name).join(','))))")
    "SW storage keys: " + (Eval $swa.sessionId "new Promise(r => chrome.storage.local.get(null, d => r(Object.keys(d).join(','))))")
  }
  # Seed demo data straight into real extension storage, then open the dashboard
  $s = OpenPage "chrome-extension://$id/pages/app.html?surface=dash"
  Start-Sleep 3
  "Welcome tab / onboarding present: " + (Eval $s "!!document.querySelector('.ob')")
  $seed = @"
(async () => {
  const at = (m) => { const d = new Date(Date.now() + m * 60000); const p = (n) => String(n).padStart(2, '0'); return { dueDate: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), dueTime: p(d.getHours()) + ':' + p(d.getMinutes()) }; };
  const now = Date.now();
  const tasks = [
    Object.assign({ id: 'r1', title: 'Send the quarterly report', priority: 'urgent', characterId: 'rex', createdAt: now - 9e5, category: 'Work' }, at(4)),
    Object.assign({ id: 'r2', title: 'Call the dentist', priority: 'high', characterId: 'bix', createdAt: now - 8e5 }, at(-20)),
    Object.assign({ id: 'r3', title: 'Buy groceries', characterId: 'pip', createdAt: now - 7e5 }, at(300)),
    { id: 'r4', title: 'Read 20 pages', characterId: 'mochi', createdAt: now - 6e5 }
  ];
  const s = (await chrome.storage.local.get('tf.settings'))['tf.settings'] || {};
  s.onboarded = true; s.template = 'world';
  await chrome.storage.local.set({ 'tf.tasks': tasks, 'tf.settings': s });
  return 'seeded';
})()
"@
  "Seed: " + (Eval $s $seed)
  Start-Sleep 2
  $s2 = OpenPage "chrome-extension://$id/pages/app.html"
  Start-Sleep 4
  "New tab page actors: " + (Eval $s2 "document.querySelectorAll('.tfa').length")
  "Billboard visible: " + (Eval $s2 "!!document.querySelector('.bb:not([hidden])')")
  Shot $s2 "real-newtab.png"
  # trigger the reminder check now and look for the notification bookkeeping
  if ($sw) {
    Start-Sleep 1
    "Reminder check: " + (Eval $swa.sessionId "new Promise(r => chrome.storage.local.get('tf.fired', d => r(JSON.stringify(d['tf.fired'] || {}))))")
    "Badge text: " + (Eval $swa.sessionId "chrome.action.getBadgeText({})")
  }
  # smoke actions through the real UI
  "Complete via list: " + (Eval $s2 "(async()=>{ const b=document.querySelector('.tl-item[data-id=""r3""] .tl-check'); b.click(); await new Promise(r=>setTimeout(r,900)); const t=(await chrome.storage.local.get('tf.tasks'))['tf.tasks'].find(x=>x.id==='r3'); return t.done; })()")
  "Open settings: " + (Eval $s2 "(async()=>{ window.__tfApp.openSettings('reminders'); await new Promise(r=>setTimeout(r,400)); return !!document.querySelector('.st__perm'); })()")
  Shot $s2 "real-settings.png"
  $p = OpenPage "chrome-extension://$id/pages/popup.html"
  Start-Sleep 2
  "Popup items: " + (Eval $p "document.querySelectorAll('.pp__item').length")
  $ab = OpenPage "chrome-extension://$id/pages/about.html"
  Start-Sleep 1
  "About cast: " + (Eval $ab "document.querySelectorAll('.doc__member').length")
  $pv = OpenPage "chrome-extension://$id/pages/privacy.html"
  Start-Sleep 1
  "Errors collected:"
  $e = Errors
  if ($e) { $e } else { "  (none)" }
} catch { "FAILED: " + $_.Exception.Message } finally {
  try { Stop-Process -Id $proc.Id -Force } catch {}
  Start-Sleep 1
  Remove-Item $prof -Recurse -Force -ErrorAction SilentlyContinue
}

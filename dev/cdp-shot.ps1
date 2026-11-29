# Opens a URL in headless Chrome over DevTools, waits, prints console errors / exceptions,
# optionally evaluates a script, and saves a screenshot. Needs dev/serve.ps1 for localhost URLs.
param([Parameter(Mandatory)][string[]]$Url, [string]$OutDir = "$env:TEMP", [string[]]$Names, [int]$Wait = 4000, [int]$W = 1440, [int]$H = 860, [string]$Eval = "", [int]$Port = 9335)
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
$prof = Join-Path $env:TEMP ("tb-shot-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
$proc = Start-Process -FilePath $chrome -PassThru -ArgumentList "--headless=new", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=$Port", "--user-data-dir=$prof", "--window-size=$W,$H", "--no-first-run", "about:blank"
Start-Sleep 3
try {
  $page = (Invoke-RestMethod "http://localhost:$Port/json/list") | Where-Object { $_.type -eq "page" } | Select-Object -First 1
  $ws = New-Object System.Net.WebSockets.ClientWebSocket
  $ws.ConnectAsync([Uri]$page.webSocketDebuggerUrl, [Threading.CancellationToken]::None).Wait()
  $script:id = 0; $script:events = New-Object System.Collections.ArrayList
  $buf = New-Object byte[] 8388608
  function Recv { $sb = New-Object Text.StringBuilder; do { $r = $ws.ReceiveAsync((New-Object ArraySegment[byte] -ArgumentList (, $buf)), [Threading.CancellationToken]::None); if (-not $r.Wait(20000)) { throw "timeout" }; [void]$sb.Append([Text.Encoding]::UTF8.GetString($buf, 0, $r.Result.Count)) } while (-not $r.Result.EndOfMessage); return $sb.ToString() | ConvertFrom-Json }
  function Call($method, $params) {
    $script:id++
    $json = (@{ id = $script:id; method = $method; params = $(if ($params) { $params } else { @{} }) } | ConvertTo-Json -Depth 10 -Compress)
    $b = [Text.Encoding]::UTF8.GetBytes($json)
    $ws.SendAsync((New-Object ArraySegment[byte] -ArgumentList (, $b)), "Text", $true, [Threading.CancellationToken]::None).Wait()
    while ($true) { $o = Recv; if ($o.id -eq $script:id) { return $o.result }; [void]$script:events.Add($o) }
  }
  function Drain($ms) { $t0 = Get-Date; while (((Get-Date) - $t0).TotalMilliseconds -lt $ms) { Call "Runtime.evaluate" @{ expression = "1" } | Out-Null; Start-Sleep -Milliseconds 400 } }
  Call "Runtime.enable" | Out-Null; Call "Log.enable" | Out-Null; Call "Page.enable" | Out-Null
  for ($i = 0; $i -lt $Url.Count; $i++) {
    $script:events.Clear()
    Call "Page.navigate" @{ url = $Url[$i] } | Out-Null
    Drain $Wait
    if ($Eval) { $v = (Call "Runtime.evaluate" @{ expression = $Eval; awaitPromise = $true; returnByValue = $true }); "EVAL: " + ($v.result.value | ConvertTo-Json -Compress -Depth 6); Drain 800 }
    $name = if ($Names -and $Names[$i]) { $Names[$i] } else { "shot$i.png" }
    $s = Call "Page.captureScreenshot" @{ format = "png" }
    [IO.File]::WriteAllBytes((Join-Path $OutDir $name), [Convert]::FromBase64String($s.data))
    $errs = $script:events | Where-Object { $_.method -eq "Runtime.exceptionThrown" -or ($_.method -eq "Runtime.consoleAPICalled" -and ($_.params.type -eq "error" -or $_.params.type -eq "warning")) -or ($_.method -eq "Log.entryAdded" -and $_.params.entry.level -eq "error") }
    "== $name : " + @($errs).Count + " problem(s)"
    $errs | ForEach-Object { if ($_.params.exceptionDetails) { "  EXC " + $_.params.exceptionDetails.exception.description.Split("`n")[0..3] -join " | " } elseif ($_.params.entry) { "  LOG " + $_.params.entry.text + " " + $_.params.entry.url } else { "  " + $_.params.type.ToUpper() + " " + (($_.params.args | ForEach-Object { if ($_.value) { $_.value } else { $_.description } }) -join " ") } } | Select-Object -First 12
  }
} finally {
  Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep 1
  Remove-Item $prof -Recurse -Force -ErrorAction SilentlyContinue
}

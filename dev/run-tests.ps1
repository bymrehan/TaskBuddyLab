# Runs dev/tests.html in headless Chrome over the DevTools protocol (needs dev/serve.ps1
# running), waits until the suite reports DONE, and prints every result line.
param([int]$Port = 9334)
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
$prof = Join-Path $env:TEMP ("tb-test-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
$proc = Start-Process -FilePath $chrome -PassThru -ArgumentList "--headless=new", "--disable-gpu", "--remote-debugging-port=$Port", "--user-data-dir=$prof", "--window-size=1400,1000", "--no-first-run", "about:blank"
Start-Sleep 3
try {
  $page = (Invoke-RestMethod "http://localhost:$Port/json/list") | Where-Object { $_.type -eq "page" } | Select-Object -First 1
  $ws = New-Object System.Net.WebSockets.ClientWebSocket
  $ws.ConnectAsync([Uri]$page.webSocketDebuggerUrl, [Threading.CancellationToken]::None).Wait()
  $script:id = 0
  function Call($method, $params) {
    $script:id++
    $json = (@{ id = $script:id; method = $method; params = $params } | ConvertTo-Json -Depth 10 -Compress)
    $b = [Text.Encoding]::UTF8.GetBytes($json)
    $ws.SendAsync((New-Object ArraySegment[byte] -ArgumentList (, $b)), "Text", $true, [Threading.CancellationToken]::None).Wait()
    $buf = New-Object byte[] 4194304
    while ($true) {
      $sb = New-Object Text.StringBuilder
      do { $r = $ws.ReceiveAsync((New-Object ArraySegment[byte] -ArgumentList (, $buf)), [Threading.CancellationToken]::None); $r.Wait(); [void]$sb.Append([Text.Encoding]::UTF8.GetString($buf, 0, $r.Result.Count)) } while (-not $r.Result.EndOfMessage)
      $o = $sb.ToString() | ConvertFrom-Json
      if ($o.id -eq $script:id) { return $o.result }
    }
  }
  Call "Page.navigate" @{ url = "http://localhost:8765/dev/tests.html" } | Out-Null
  $t0 = Get-Date
  do { Start-Sleep 2; $title = (Call "Runtime.evaluate" @{ expression = "document.title"; returnByValue = $true }).result.value } while ($title -notlike "DONE*" -and ((Get-Date) - $t0).TotalSeconds -lt 180)
  $text = (Call "Runtime.evaluate" @{ expression = "document.getElementById('sum').textContent + '\n' + document.getElementById('out').innerText"; returnByValue = $true }).result.value
  $text -split "`n"
} finally {
  Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep 1
  Remove-Item $prof -Recurse -Force -ErrorAction SilentlyContinue
}

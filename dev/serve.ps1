# TaskBuddyLab dev server — serves the extension folder over http://localhost:8765/
# and injects dev/chrome-stub.js into every HTML page so the UI can run (and be
# screenshotted by headless Chrome) outside the extension. Not shipped in the ZIP.
param([int]$Port = 8765)
$root = Split-Path -Parent $PSScriptRoot
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Serving $root on http://localhost:$Port/"
$types = @{ ".html"="text/html; charset=utf-8"; ".js"="text/javascript; charset=utf-8"; ".css"="text/css; charset=utf-8"; ".svg"="image/svg+xml";
  ".png"="image/png"; ".jpg"="image/jpeg"; ".woff2"="font/woff2"; ".json"="application/json"; ".txt"="text/plain"; ".md"="text/plain" }
while ($listener.IsListening) {
  try {
    $ctx = $listener.GetContext()
    $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
    if ($path -eq "") { $path = "dev/index.html" }
    if ($path.StartsWith("_favicon")) { $path = "assets/icons/icon32.png" }
    $file = Join-Path $root $path
    if ((Test-Path $file -PathType Leaf) -and ([IO.Path]::GetFullPath($file).StartsWith($root))) {
      $ext = [IO.Path]::GetExtension($file).ToLower()
      $bytes = [IO.File]::ReadAllBytes($file)
      if ($ext -eq ".html" -and $path -notlike "dev/*") {
        $html = [Text.Encoding]::UTF8.GetString($bytes)
        $html = $html -replace '<head>', '<head><script src="/dev/chrome-stub.js"></script>'
        $bytes = [Text.Encoding]::UTF8.GetBytes($html)
      }
      $ctx.Response.ContentType = $types[$ext]
      $ctx.Response.Headers.Add("Cache-Control", "no-store")
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else { $ctx.Response.StatusCode = 404 }
    $ctx.Response.Close()
  } catch { }
}

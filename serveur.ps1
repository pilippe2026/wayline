# Wayline - mini serveur local pour Windows (aucune installation requise)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 8790
$prefix = "http://localhost:$port/"
$mime = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.mjs'='text/javascript; charset=utf-8'; '.css'='text/css';
  '.png'='image/png'; '.svg'='image/svg+xml'; '.json'='application/json'; '.webmanifest'='application/manifest+json'; '.wasm'='application/wasm'; '.gz'='application/octet-stream' }
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add($prefix)
try { $l.Start() } catch { Write-Host "Port $port deja utilise : Wayline est probablement deja ouvert." -ForegroundColor Yellow; Start-Process $prefix; exit }
Write-Host ""
Write-Host "  Wayline V1.0 - Votre voyage multidestinations, sans conflit." -ForegroundColor Cyan
Write-Host "  Adresse : $prefix"
Write-Host "  Laisse cette fenetre ouverte (reduis-la). Ferme-la pour arreter Wayline."
Start-Process $prefix
while ($l.IsListening) {
  try {
    $ctx = $l.GetContext()
    $res = $ctx.Response
    $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
    if ($rel -eq '') { $rel = 'index.html' }
    $file = [IO.Path]::GetFullPath((Join-Path $root $rel))
    if ($file.StartsWith($root) -and (Test-Path $file -PathType Leaf)) {
      $bytes = [IO.File]::ReadAllBytes($file)
      $ext = [IO.Path]::GetExtension($file).ToLower()
      $res.ContentType = if ($mime[$ext]) { $mime[$ext] } else { 'application/octet-stream' }
      $res.Headers.Add('Cache-Control', 'no-cache')
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } else { $res.StatusCode = 404 }
    $res.Close()
  } catch { }
}

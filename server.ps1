$port = 8080
$root = $PSScriptRoot

try {
    Add-Type -AssemblyName System.Net
    $listener = New-Object System.Net.HttpListener
    $listener.Prefixes.Add("http://localhost:${port}/")
    $listener.Start()
    Write-Host ""
    Write-Host "=========================================="
    Write-Host "  Server running at http://localhost:${port}"
    Write-Host "  Serving from: $root"
    Write-Host "  Press Ctrl+C to stop"
    Write-Host "=========================================="
    Write-Host ""
}
catch {
    Write-Host ""
    Write-Host "[ERROR] Cannot start server on port ${port}."
    Write-Host "  Another program might be using this port."
    Write-Host "  Try closing other servers or restart your computer."
    Write-Host ""
    Write-Host "Error details: $($_.Exception.Message)"
    Read-Host "Press Enter to exit"
    exit 1
}

$mimeTypes = @{
    ".html"  = "text/html; charset=utf-8"
    ".htm"   = "text/html; charset=utf-8"
    ".js"    = "application/javascript; charset=utf-8"
    ".mjs"   = "application/javascript; charset=utf-8"
    ".css"   = "text/css; charset=utf-8"
    ".json"  = "application/json; charset=utf-8"
    ".png"   = "image/png"
    ".jpg"   = "image/jpeg"
    ".jpeg"  = "image/jpeg"
    ".gif"   = "image/gif"
    ".svg"   = "image/svg+xml"
    ".ico"   = "image/x-icon"
    ".woff"  = "font/woff"
    ".woff2" = "font/woff2"
    ".ttf"   = "font/ttf"
    ".mp3"   = "audio/mpeg"
    ".wav"   = "audio/wav"
    ".ogg"   = "audio/ogg"
    ".mp4"   = "video/mp4"
    ".webm"  = "video/webm"
    ".webp"  = "image/webp"
    ".glb"   = "model/gltf-binary"
    ".gltf"  = "model/gltf+json"
}

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response
        $path = $request.Url.LocalPath

        if ($path -eq "/") { $path = "/index.html" }

        $filePath = Join-Path $root ($path.TrimStart("/").Replace("/", "\"))

        if (Test-Path $filePath -PathType Leaf) {
            $bytes = [System.IO.File]::ReadAllBytes($filePath)
            $ext = [System.IO.Path]::GetExtension($filePath).ToLower()

            if ($mimeTypes.ContainsKey($ext)) {
                $response.ContentType = $mimeTypes[$ext]
            }
            else {
                $response.ContentType = "application/octet-stream"
            }

            $response.StatusCode = 200
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
            Write-Host "[200] $path"
        }
        else {
            $response.StatusCode = 404
            $msg = [System.Text.Encoding]::UTF8.GetBytes("Not Found: $path")
            $response.ContentLength64 = $msg.Length
            $response.OutputStream.Write($msg, 0, $msg.Length)
            Write-Host "[404] $path"
        }

        $response.Close()
    }
}
catch {
    Write-Host ""
    Write-Host "[INFO] Server stopped."
}
finally {
    if ($listener -ne $null -and $listener.IsListening) {
        $listener.Stop()
        $listener.Close()
    }
}

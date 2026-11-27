param(
    [string]$DistDir = "$PSScriptRoot\..\dist",
    [int]$MaxGzipBytes = 8388608
)

$wasm = Get-ChildItem -Path $DistDir -Filter '*.wasm' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $wasm) {
    Write-Error "No .wasm artifact found under $DistDir. Run 'trunk build --release' first."
    exit 1
}

$rawBytes = [System.IO.File]::ReadAllBytes($wasm.FullName)
$ms = New-Object System.IO.MemoryStream
$gz = New-Object System.IO.Compression.GZipStream($ms, [System.IO.Compression.CompressionLevel]::Optimal)
$gz.Write($rawBytes, 0, $rawBytes.Length)
$gz.Dispose()
$gzipBytes = $ms.ToArray().Length
$ms.Dispose()

$mb = [Math]::Round($gzipBytes / 1MB, 2)
$budgetMb = [Math]::Round($MaxGzipBytes / 1MB, 2)
Write-Output "WASM artifact: $($wasm.Name) | Raw: $([Math]::Round($rawBytes.Length / 1MB, 2)) MB | Gzip: $mb MB (Budget: $budgetMb MB)"

if ($gzipBytes -gt $MaxGzipBytes) {
    Write-Error "WASM gzip size ($gzipBytes bytes) exceeded budget ($MaxGzipBytes bytes)."
    exit 1
}

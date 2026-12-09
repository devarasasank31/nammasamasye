$bytes = [System.IO.File]::ReadAllBytes('src\components\Providers.tsx')
for($i=0; $i -lt 20 -and $i -lt $bytes.Length; $i++) {
    Write-Host ('Byte {0}: 0x{0:X2}' -f $i, $bytes[$i])
}
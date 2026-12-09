$bytes = [System.IO.File]::ReadAllBytes('src\components\Providers.tsx')
$text = [System.Text.Encoding]::UTF8.GetString($bytes)
$lines = $text -split "`r`n|`r|`n"
for($i=48; $i -le 55 -and $i -lt $lines.Count; $i++) {
    $line = $lines[$i]
    $bytes_line = [System.Text.Encoding]::UTF8.GetBytes($lines[$i])
    $hex = ($bytes_line | ForEach-Object { '{0:X2}' -f $_ }) -join ' '
    Write-Host ("Line {0}: [{1}] {2}" -f ($i+1), $hex, $line)
}
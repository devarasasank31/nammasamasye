$bytes = [System.IO.File]::ReadAllBytes('src\components\Providers.tsx')
$text = [System.Text.Encoding]::UTF8.GetString($bytes)
$clean = $text -replace '^[\x00-\x1F]+', ''
[System.IO.File]::WriteAllText('src\components\Providers.tsx', $clean, [System.Text.Encoding]::UTF8)
Write-Host 'Cleaned'
Write-Host 'New length:' $clean.Length
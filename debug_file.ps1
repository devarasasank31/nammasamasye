$bytes = [System.IO.File]::ReadAllBytes('src\components\Providers.tsx')
$text = [System.Text.Encoding]::UTF8.GetString($bytes)
Write-Host "First 100 chars:"
Write-Host $text.Substring(0, [Math]::Min(100, $text.Length))
Write-Host "---"
Write-Host "Starts with control chars: " ($text -match '^[\x00-\x1F]+')
Write-Host "First char code: " [int]$text[0]
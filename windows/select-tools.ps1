#Requires -Version 7.0
# winget.json のうち入っていないツールを一覧から選んで入れる。setup.ps1 から呼ぶ。

$ErrorActionPreference = 'Stop'

if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
  Write-Host '⚠️ winget が見つからないため、ツールの選択をスキップしました。' -ForegroundColor Yellow
  return
}

$ids = (Get-Content -Raw (Join-Path $PSScriptRoot 'winget.json') | ConvertFrom-Json).Sources.Packages.PackageIdentifier

Write-Host '📦 入っていないツールを調べています...'
$missing = @($ids | Where-Object {
    winget list --id $_ --exact --accept-source-agreements | Out-Null
    $LASTEXITCODE -ne 0
  })
if ($missing.Count -eq 0) { return }

for ($i = 0; $i -lt $missing.Count; $i++) { Write-Host ('  {0}) {1}' -f ($i + 1), $missing[$i]) }

while ($true) {
  $answer = "$(Read-Host '入れるものの番号 (例: 1 3 / a = すべて / Enter = 入れない)')".Trim()
  if (-not $answer) { Write-Host '   何も入れずに進みます。'; return }
  if ($answer -eq 'a') { $selected = $missing; break }

  $numbers = $answer -split '[\s,]+' | Where-Object { $_ }
  $invalid = @($numbers | Where-Object { $_ -notmatch '^[1-9][0-9]?$' -or [int]$_ -gt $missing.Count })
  if ($invalid.Count -eq 0) { $selected = @($numbers | ForEach-Object { $missing[[int]$_ - 1] }); break }
  Write-Host "   一覧にない番号です: $($invalid -join ' ')"
}

if ((Read-Host "入れます: $($selected -join ', ')  よろしいですか? [y/N]") -notmatch '^[Yy]') {
  Write-Host '   何も入れずに進みます。'
  return
}
foreach ($id in $selected) {
  winget install --id $id --exact --source winget
  if ($LASTEXITCODE -ne 0) { Write-Host "⚠️ $id を入れられませんでした。" -ForegroundColor Yellow }
}

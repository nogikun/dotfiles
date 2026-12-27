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

$checked = @($missing | ForEach-Object { $true })
$cursor = 0

function Show-List {
  for ($i = 0; $i -lt $missing.Count; $i++) {
    $pointer = if ($i -eq $cursor) { '>' } else { ' ' }
    $mark = if ($checked[$i]) { 'x' } else { ' ' }
    Write-Host "`r`e[K$pointer [$mark] $($missing[$i])"
  }
}

Write-Host '📦 入れるツールを選んでください (↑↓: 移動 / スペース: 選択・解除 / Enter: 確定)'
# ReadKey の待機中は Ctrl+C が次のキーまで効かないので、キーとして受け取って止める
$treatControlC = [Console]::TreatControlCAsInput
[Console]::TreatControlCAsInput = $true
Write-Host -NoNewline "`e[?7l" # 幅の狭い端末で行が折り返すと、描き直しがずれる
try {
  Show-List
  while (($key = [Console]::ReadKey($true)).Key -ne 'Enter') {
    if ($key.Key -eq 'C' -and $key.Modifiers -eq 'Control') { throw '中断しました。何も入れていません。' }
    switch ($key.Key) {
      'UpArrow' { $cursor = ($cursor + $missing.Count - 1) % $missing.Count }
      'DownArrow' { $cursor = ($cursor + 1) % $missing.Count }
      'Spacebar' { $checked[$cursor] = -not $checked[$cursor] }
    }
    Write-Host -NoNewline "`e[$($missing.Count)A"
    Show-List
  }
} finally {
  Write-Host -NoNewline "`e[?7h"
  [Console]::TreatControlCAsInput = $treatControlC
}

$selected = @(for ($i = 0; $i -lt $missing.Count; $i++) { if ($checked[$i]) { $missing[$i] } })
if ($selected.Count -eq 0) { Write-Host '   何も入れずに進みます。'; return }
foreach ($id in $selected) {
  winget install --id $id --exact --source winget
  if ($LASTEXITCODE -ne 0) { Write-Host "⚠️ $id を入れられませんでした。" -ForegroundColor Yellow }
}

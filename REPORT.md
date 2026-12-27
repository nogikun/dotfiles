# セキュリティ評価の推移

最新: `ee2d0e6`（2026-12-27T07:45Z）。全記録は [history.csv](history.csv)。

## 前回との差

> 検査の道具かルールが前回と違います。件数の差は、中身の変化とは限りません。

| 項目 | 前回 `7c2f12e` | 今回 `ee2d0e6` | 変化 |
|---|---|---|---|
| 秘密情報（件） | 0 | 0 | 変化なし |
| 個人情報（件） | 7 | 0 | -7 改善 |
| 基準点より後のコミットの検出（件） | - | 0 | 比較なし |
| Scorecard 採用項目の総合点 | 6.7 | 8.3 | +1.6 改善 |
| Binary-Artifacts | 10 | 10 | 変化なし |
| Dangerous-Workflow | - | 10 | 比較なし |
| Token-Permissions | - | 10 | 比較なし |
| Vulnerabilities | 10 | 10 | 変化なし |
| Pinned-Dependencies | - | 10 | 比較なし |
| License | 0 | 0 | 変化なし |
| Security-Policy | 0 | 0 | 変化なし |

`-` は対象なし、または未測定です。

## 推移（直近20回）

```mermaid
xychart-beta
  title "Scorecard score"
  x-axis ["7c2f12e", "ee2d0e6"]
  y-axis "Scorecard score" 0 --> 10
  line [6.7, 8.3]
```

```mermaid
xychart-beta
  title "Secrets"
  x-axis ["7c2f12e", "ee2d0e6"]
  y-axis "Secrets" 0 --> 1
  line [0, 0]
```

```mermaid
xychart-beta
  title "Personal data"
  x-axis ["7c2f12e", "ee2d0e6"]
  y-axis "Personal data" 0 --> 7
  line [7, 0]
```

| 記録日時 | 対象 | コミット日 | 秘密情報 | 個人情報 | 新しいコミットの検出 | 総合点 |
|---|---|---|---|---|---|---|
| 2026-12-27T07:45Z | `ee2d0e6` | 2026-12-27 | 0 | 0 | 0 | 8.3 |
| 2026-12-23T03:38Z | `7c2f12e` | 2026-12-23 | 0 | 7 | - | 6.7 |

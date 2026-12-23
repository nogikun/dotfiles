# セキュリティ評価の自動化

秘密情報、個人情報、リポジトリの安全性を機械的に検査し、結果の推移を残す仕組みです。

| いつ | 何をするか | 問題があると |
|---|---|---|
| コミット直前（手元） | コミットする内容と、作者メールを検査 | コミットを止める |
| push、PR、毎週月曜 9:23（GitHub Actions） | 全ファイル、新しい全コミット、Scorecardの採用項目を検査 | `security` の実行が失敗になる |
| `main` へのpush、毎週月曜 | 評価を記録し、前回との差を作る | 記録だけ行い、止めない |

## 準備（手元で使う場合）

1. [Node.js](https://nodejs.org/) 20以上と gitleaks 8.30以上を入れる。
   - macOS: `brew install gitleaks`
   - Windows: `winget install Gitleaks.Gitleaks`
   - Linux: `bash security/install-tools.sh ~/.local/bin`（x64。Scorecardも入る）
2. リポジトリ直下で次を実行する（`direnv allow` を使う場合、1行目は自動）。

   ```sh
   git config --local core.hooksPath .githooks
   git config --local user.email "<ID>+<ユーザー名>@users.noreply.github.com"
   ```

   noreplyアドレスは [GitHubのメール設定](https://github.com/settings/emails) に表示されます。同じ画面の「Keep my email addresses private」と「Block command line pushes that expose my email」も有効にしてください。
3. 本名、学校名、学籍番号など、固有の語を登録する（任意だが推奨）。1行に1語、大文字と小文字は区別しません。
   - 手元: `.git/info/pii-denylist` に書く。このファイルはコミットされません。
   - GitHub: リポジトリの Settings → Secrets and variables → Actions で、同じ内容を `PII_DENYLIST` として登録する。

## 実行方法

```sh
node security/check.mjs staged                 # コミット直前と同じ検査
node security/check.mjs all                    # CIと同じ検査
node security/check.mjs record                 # いまの評価を security-report/ に記録
node security/check.mjs record v0.1.0 HEAD     # 過去と現在を比較
node --test security/check.test.mjs            # 仕組み自体のテスト
```

Scorecardがない場合とWindowsでは、`all` はその項目を省き、`record` は空欄にします（Windows版はワークフローを正しく判定できないため）。CIでは必ず実行します。
GitHubでは、Actions → security → Run workflow でも実行できます。

## 結果の見方

検査の終了コードは、0が合格、1が検出あり、2が検査を完了できなかったことを表します。出るのは種類と場所だけで、値は表示しません。

推移は [`security-history` ブランチ](https://github.com/nogikun/dotfiles/tree/security-history)にあります。

- `REPORT.md`: 前回との差（改善、悪化）と、直近20回の表とグラフ。
- `history.csv`: 全記録。表計算ソフトで開けます。
- 任意の2時点の差は、そのブランチのコミット履歴でも見られます。

| 列 | 意味 | 良い方向 |
|---|---|---|
| `secrets` / `personal` | その時点の全ファイルでの検出件数（1つの値に複数のルールが当たると重複して数える） | 0 |
| `new_commit_findings` | 基準点より後のコミットでの検出件数。空欄は対象なし | 0 |
| `score` と各項目 | Scorecardの採用項目の点。空欄は対象なし | 10 |
| `tools` | gitleaksの版、ルールの識別子、禁止語の有無 | - |

`tools` が前回と違うときは、検査のしかたが変わっています。中身の変化とは限りません。
「対象なし」だった項目が採点対象になるだけでも `score` は動くので、項目ごとの点も見てください。
`score` は採用項目だけの点なので、公開されているScorecardの総合点とは比べられません。

## 検出したときの直し方

- **秘密情報:** まず発行元で無効化する。ファイルから消すだけでは履歴に残ります。
- **`personal-home-path`:** `$HOME` や `$USER` に置き換える。
- **`personal-commit-email`:** 上の `user.email` を設定し、pushする前なら `git commit --amend --reset-author --no-edit` で直す。
- **誤検出:** その行の末尾に `gitleaks:allow` と書くか、`.gitleaks.toml` の対象ルールに例外を足す。理由も残してください。

## 採用した基準と、外した基準

| OpenSSF Scorecardの項目 | 扱い | 理由 |
|---|---|---|
| Binary-Artifacts、Dangerous-Workflow、Pinned-Dependencies、Token-Permissions、Vulnerabilities | 必須（10点未満で失敗） | 個人用でも、利用者の安全に直結する |
| License、Security-Policy | 参考（記録のみ） | 必要だが、内容は持ち主が決める |
| Branch-Protection | 外した | 判定に管理権限が要る。GitHubで `main` の強制pushと削除を一度禁止すればよい |
| Dependency-Update-Tool | 外した | `.github/dependabot.yml` を置いて対応済み |
| Code-Review、Contributors、CII-Best-Practices、Fuzzing、SAST、Packaging、Signed-Releases、Maintained、CI-Tests | 外した | 複数人の開発や製品の配布が前提で、個人の設定ファイルには過剰 |

ISO/IEC 5230（OpenChain）と OSPS Baseline は、組織や運用の基準が多く、機械では判定しきれないため自動化していません。
TruffleHogは、gitleaksと役割が重なるため入れていません。

## 検出できないもの

- 基準点（`baseline.txt`）より前の履歴にあるもの。
- 禁止語に登録していない、本名や学校名などの単独の語。
- 画像、PDF、圧縮ファイルなどの中身。サブモジュール先のコード。
- 決まった形のない短いパスワードや、分割、暗号化、変換された値。
- キーが有効か、使われたか。
- 設定やスクリプトの危険な動作（既存設定の上書き、版を固定しない自動取得など）。
- PR本文、Issue、Wiki、リリースの文章。
- `git commit --no-verify` で飛ばしたコミット。push後にCIが検出しますが、その時点で公開されています。

GitHubは、公開リポジトリで60日間活動がないと定期実行を止めます。止まった場合は、Actionsの画面で再度有効にしてください。

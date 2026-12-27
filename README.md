# dotfiles
[![GitHub release](https://img.shields.io/github/release/nogikun/dotfiles)](https://github.com/nogikun/dotfiles/releases)
[![Docs](https://img.shields.io/badge/Docs--0D1117?logo=github&logoColor=0D1117f&style=flat)](https://github.com/nogikun/dotfiles/wiki)
<!-- 
リリースしたら：
[![GitHub release](https://img.shields.io/github/release/nogikun/dotfiles)](https://github.com/nogikun/dotfiles/releases)
タグなら：
[![GitHub tag (latest SemVer)](https://img.shields.io/github/v/tag/nogikun/dotfiles?sort=semver)](https://github.com/nogikun/dotfiles/tags)
-->

自身が利用する環境ファイルをこちらで管理する。  
このリポジトリは、 `~` 直下に配置するようにしてください。

## 📦 Included Configurations

以下の設定ファイルが含まれています。

- **zsh**: Oh My Zsh をベースとした設定 (macOS / Linux)
- **PowerShell**: oh-my-posh をベースとした設定 (Windows)
- **WezTerm**: ターミナルエミュレータの設定
- **Coding Agents**: AIコーディングエージェント用の設定
- **Claude Code**: 共通設定 (モデル・プラグイン) と statusLine (macOS / Linux / Windows 共通、`tools/claude/`)

## 🔒 Security checks

秘密情報と個人情報の混入を、コミット前とGitHub Actionsで検査しています。準備、実行方法、結果の見方は [security/README.md](security/README.md) を参照してください。

## 🚀 Getting started

### 1. Install tools

必要なツール等をインストールする。

■ Linux

```sh
sudo apt install stow
```

■ macOS

```sh
brew install stow
```

■ Windows

stow は不要。PowerShell 7 (pwsh) と oh-my-posh を用意する。

```powershell
winget install Microsoft.PowerShell -s winget
winget install JanDeDobbeleer.OhMyPosh -s winget
```

glow などの CLI ツールは `windows/winget.json` で管理し、まとめてインストールする。
追加するときは `PackageIdentifier` を1行足して再実行する (インストール済みのものは更新されない)。

```powershell
cd windows
winget import -i .\winget.json --no-upgrade   # または task packages
```

あわせて、プロンプトのアイコンを表示するために [Nerd Font](https://www.nerdfonts.com/) をインストールし、
ターミナル (Windows Terminal など) のフォントに設定してください。

### 2. Run setup.sh

自身のOSに従って任意のシェルスクリプトを実行する。

■ Linuxの場合

```sh
cd linux
chmod +x setup.sh
./setup.sh
```

■ macOSの場合

```sh
cd macos
chmod +x setup.sh
./setup.sh
```

■ Windowsの場合

PowerShell 7 (pwsh) で実行する。`oh-my-posh` が未インストールの場合は、
スクリプト内で winget によるインストールを確認されます。

```powershell
cd windows
pwsh -File .\setup.ps1
```

`$PROFILE` からリポジトリ内のプロファイルへシンボリックリンクを張ります。
シンボリックリンクの作成には開発者モード (もしくは管理者権限) が必要で、
利用できない場合は代わりに dot-source するスタブが書き出されます。

プロンプトのテーマは macOS の `heapbytes-mac` (Oh My Zsh) の見た目を
oh-my-posh へ移植した `windows/ohmyposh/heapbytes-mac.omp.json` を使用します。

```
╭─[ ~/dotfiles] [ 192.168.1.5] ( main) ( .venv) ( dotfiles)
╰─▶
```

### Claude Code の設定

各 OS の setup スクリプトが `node tools/claude/setup.js` を実行し、
`tools/claude/settings.json` (モデル・プラグインなど) を `~/.claude/settings.json` に反映し、
`statusLine` を `tools/claude/statusline.js` に向けます。node が必要です。

同じ項目はリポジトリ側が優先され、リポジトリにない設定 (hooks や permissions など) はそのまま残ります。
公開リポジトリのため、`.credentials.json` や API キーなどの秘密情報は `tools/claude/` に入れないでください。

```
dotfiles  main* +120 -34
main | Opus 5.6 high | ctx ████░░░░░░ 42% | 5h 90% →18:30 | 7d 5% →1/2
```

setup.js だけを単体で実行することもできます。statusline.js をリポジトリから直接参照しているため、
dotfiles の置き場所を移動したときは再実行してください。

```sh
node tools/claude/setup.js
```

#### 今の作業とサブエージェントの表示 (`tools/claude/mods/agent-tree`)

プロンプトの下に、メインとサブエージェントの使用率と今の作業を、同じ書式で表示します。

- `main` をクリックすると、サブエージェントの一覧が開閉します。`/agent-tree` でも切り替えられます
- 行の最後に、今の作業と経過時間を出します。作業は 30 桁で表示し、長いときは右から左へ流します
- 終わったサブエージェントは 30 秒後に消えます。標準のエージェント一覧は隠すので、会話を開くときは `/tasks` を使ってください

`setup.js` が `CLAUDE_CODE_PLUGIN_DIRS` に登録するので、反映後に Claude Code を再起動してください (v2.1.280 以降)。

```
dotfiles  main* +120 -34
▾ main                    | Opus 5.6 medium | ctx ███████░░░ 68%  | 5h 13% →20:10 | 7d 7% →12/30 | 3s     テストを実行
└ Explore: 設定を調べる   | Opus 5.6 medium | ctx █░░░░░░░░░ 12%  | 1s     Read README.md
└ Explore: 使用箇所を探す | Opus 5.6 medium | ctx █████████░ 85%  | 完了 5s
```

#### 設定をほかの PC と共有する

`/theme` やプラグインの追加などで変えた設定は、変えた PC で保存して push する。

```sh
git pull
node tools/claude/setup.js --save
git diff tools/claude/settings.json   # 公開してよい内容か、古い値に戻った項目がないか確認する
git commit -m ":wrench: Claude Code の設定を更新" tools/claude/settings.json
git push
```

ほかの PC では、pull して反映する。

```sh
git pull
node tools/claude/setup.js
```

このリポジトリで Claude Code を開いていれば、「Claude の設定を適用して」「今の設定を保存して」と頼むだけでも行えます
(`.claude/skills/claude-settings`)。

保存されるのは `setup.js` の `SHARED` にある項目だけです。hooks、permissions、環境変数などは保存されません。
プラグインを使わなくするときは、削除ではなく無効化すると、その状態も共有されます。

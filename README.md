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
Opus 5.6 high | ctx ████░░░░░░ 42% | 5h 90% →18:30 | 7d 5% →1/2
```

setup.js だけを単体で実行することもできます。statusline.js をリポジトリから直接参照しているため、
dotfiles の置き場所を移動したときは再実行してください。

```sh
node tools/claude/setup.js
```

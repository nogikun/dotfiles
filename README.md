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
- **Claude Code**: statusLine の設定 (macOS / Linux / Windows 共通、`common/claude/`)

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

### Claude Code の statusLine

各 OS の setup スクリプトが `node common/claude/setup.js` を実行し、
`~/.claude/settings.json` の `statusLine` だけを `common/claude/statusline.js` に向けます。
settings.json のほかの設定 (hooks や permissions など) はそのまま残ります。node が必要です。

```
Opus 5.5 | ctx: 42% | 5h: 90% | 7d: -
```

setup.js だけを単体で実行することもできます。statusline.js をリポジトリから直接参照しているため、
dotfiles の置き場所を移動したときは再実行してください。

```sh
node common/claude/setup.js
```

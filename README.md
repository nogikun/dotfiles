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

> [!WARNING]
> 個人用の設定です。alias やキー操作は作者の好みで、予告なく変わります。
> そのまま使うより、fork するか、必要な部分だけを写して使うことをおすすめします。
> 使う場合は、下の「変更されるもの」を先に確認してください。

## 📦 Included Configurations

以下の設定ファイルが含まれています。

- **zsh**: Oh My Zsh をベースとした設定 (macOS / Linux)
- **PowerShell**: oh-my-posh をベースとした設定 (Windows)
- **WezTerm**: ターミナルエミュレータの設定
- **Coding Agents**: AIコーディングエージェント用の設定
- **Claude Code**: 共通設定 (プラグインなど) と statusLine (macOS / Linux / Windows 共通、`tools/claude/`)

## 🔒 Security checks

秘密情報と個人情報の混入を、コミット前とGitHub Actionsで検査しています。準備、実行方法、結果の見方は [security/README.md](security/README.md) を参照してください。

## 🚀 Getting started

### 1. Install tools

必要なツールをインストールし、リポジトリを `~` 直下に clone する。

■ Linux (Ubuntu / WSL)

WSL では、`/mnt/c` ではなく WSL 側の `~` に clone する。

```sh
sudo apt install stow zsh git curl
chsh -s "$(command -v zsh)"   # 反映するにはログインし直す
RUNZSH=no CHSH=no sh -c "$(curl -fsSL https://raw.githubusercontent.com/ohmyzsh/ohmyzsh/master/tools/install.sh)"
git clone https://github.com/nogikun/dotfiles.git ~/dotfiles
```

■ macOS

```sh
brew install stow
RUNZSH=no CHSH=no sh -c "$(curl -fsSL https://raw.githubusercontent.com/ohmyzsh/ohmyzsh/master/tools/install.sh)"
git clone https://github.com/nogikun/dotfiles.git ~/dotfiles
```

■ Linux / macOS 共通 (任意)

fzf、fd、bat、eza、direnv、node、gitleaks は、次の `setup.sh` で入っていないものだけが一覧に出るので、選んで入れられる。
選択には [Homebrew](https://brew.sh/) が必要 (apt の fzf は古いことがあるため、Linux でも Homebrew を使う)。

■ Windows

stow は不要。node は Claude Code の設定に使う。

```powershell
winget install Git.Git -s winget
winget install Microsoft.PowerShell -s winget
winget install JanDeDobbeleer.OhMyPosh -s winget
winget install OpenJS.NodeJS.LTS -s winget   # 入っていない場合だけ
```

ターミナルを開き直してから clone する。

```powershell
git clone https://github.com/nogikun/dotfiles.git $HOME\dotfiles
```

Windows Terminal の「設定 → 既定のプロファイル」は「PowerShell」(PowerShell 7) にする。「Windows PowerShell」には設定が反映されない。

glow などの CLI ツールは `windows/winget.json` で管理する。次の `setup.ps1` で、入っていないものを選んで入れられる。
追加するときは `PackageIdentifier` を1行足す。選ばずにすべて入れる場合は次を実行する (インストール済みのものは更新されない)。

```powershell
cd ~\dotfiles\windows
winget import -i .\winget.json --no-upgrade   # または task packages
```

あわせて、プロンプトのアイコンを表示するために [Nerd Font](https://www.nerdfonts.com/) をインストールし、
ターミナル (Windows Terminal など) のフォントに設定してください。

### 2. Run setup.sh

自身のOSに従って任意のシェルスクリプトを実行する。何度実行してもよい。

入っていないツールがあると、最初に一覧が出る。すべて選ばれた状態なので、要らないものを外して Enter で確定する。
↑↓ で移動し、スペースで選択と解除を切り替える。**そのまま Enter を押すと、すべて入る。**

```
📦 入れるツールを選んでください (↑↓: 移動 / スペース: 選択・解除 / Enter: 確定)
> [x] fzf       あいまい検索
  [ ] bat       ファイルのプレビュー
  [x] eza       アイコン付きの ls
```

■ Linuxの場合

WSL か Ubuntu かは自動で判別する。`./setup.sh wsl` のように指定もできる。

```sh
cd ~/dotfiles/linux
./setup.sh
```

■ macOSの場合

```sh
cd ~/dotfiles/macos
./setup.sh
```

zsh のプラグイン (サブモジュール) は自動で取得し、既存の `~/.zshrc` は `~/.zshrc.<日時>.bak` に退避する。
`conflict` と表示されて止まったときは、表示されたファイルを移動してから再実行する。

**標準の「ターミナル」で縦罫線をつなげる (任意)**

表やペインの縦線が行ごとに途切れるときは、行間の狭い MesloLGS Nerd Font Mono (13pt) を使う。
フォントがない場合は先に `brew install --cask font-meslo-lg-nerd-font` で入れる。
`setup.sh` は以下の設定を自動では適用しない。

普段のタブでも使うには、次のコマンドで Basic のフォントだけを変更する。
配色やキー設定、既定のプロファイルの選択は変わらない。Basic が既定なら、新しいタブを開くと反映される。

```sh
osascript ~/dotfiles/macos/terminal/basic-font.applescript
```

herdr 用のタブだけで使うには、代わりに [`Herdr` プロファイル](macos/terminal/Herdr.terminal) を追加する。

```sh
open ~/dotfiles/macos/terminal/Herdr.terminal
```

開いたウインドウで `herdr` を実行する。次回からは「シェル → 新規タブ → Herdr」を選ぶ。

■ Windowsの場合

PowerShell 7 (pwsh) で実行する。`oh-my-posh` が未インストールの場合は、
スクリプト内で winget によるインストールを確認されます。

```powershell
cd ~\dotfiles\windows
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

#### 変更されるもの

| OS | 変更されるもの |
| --- | --- |
| macOS | `~/.zshrc`、`~/.oh-my-zsh/custom`、`~/.config/wezterm`、`~/.copilot` の `config.json` と `mcp-config.json` |
| Linux | `~/.zshrc`、`~/.oh-my-zsh/custom` |
| Windows | `$PROFILE` |

どれもリポジトリ内のファイルへのリンクになるため、`git pull` やブランチの切り替えで中身も変わります。
プロンプトにはローカル IP アドレスが表示されます。スクリーンショットや画面共有では注意してください。

#### この PC だけの設定

PATH や alias など、この PC だけで使うものは `~/.zshrc.local` に書きます。`.zshrc` から読み込まれ、リポジトリには入りません。
ツールが `~/.zshrc` に追記した行はリポジトリの変更になるので、`~/.zshrc.local` に移してください。

#### 元に戻す

```sh
# macOS
cd ~/dotfiles/macos
stow -D -t ~ zsh wezterm
stow -D -d coding-agents -t ~/.copilot .copilot

# Linux (WSL では wsl)
cd ~/dotfiles/linux/ubuntu
stow -D -t ~ zsh
```

リンクだけが外れます。セットアップで入れたツールは残るので、不要なら `brew uninstall` や `winget uninstall` で消してください。その後、退避された `~/.zshrc.<日時>.bak` を `~/.zshrc` に戻します。
Windows では `$PROFILE` を削除し、`$PROFILE.<日時>.bak` があれば戻します。

### Claude Code の設定 (任意)

setup スクリプトには含まれません。使う場合は、内容を確認してから実行します。node が必要です。

```sh
node tools/claude/setup.js
```

`tools/claude/settings.json` を `~/.claude/settings.json` に反映します。**他作者のプラグイン (`ponytail`、`yomiyasu` など) と、プッシュ通知が有効になります。**
また、`statusLine` を `tools/claude/statusline.js` に向けます (ほかのツールが設定した `statusLine` は残します)。
実行前の設定は `~/.claude/settings.json.bak` に残りますが、次の実行で上書きされます。

同じ項目はリポジトリ側が優先され、リポジトリにない設定 (hooks や permissions など) はそのまま残ります。
公開リポジトリのため、`.credentials.json` や API キーなどの秘密情報は `tools/claude/` に入れないでください。

```
[ ~/dotfiles] [ 192.168.1.5] ( main*)  +120 -34
main | Opus 5.6 high | ctx ████░░░░░░ 42% | 5h 90% →18:30 | 7d 5% →1/2
```

1行目は、その PC のプロンプトのテーマ (macOS / Linux は Oh My Zsh、Windows は oh-my-posh) をそのまま表示します。
テーマを変えると、ステータスラインも変わります。取得できない環境では、代わりにパスとブランチを `[~/dotfiles] (main)` のように出します。

statusline.js をリポジトリから直接参照しているため、dotfiles の置き場所を移動したときは再実行してください。

#### 今の作業とサブエージェントの表示 (`tools/claude/mods/agent-tree`)

プロンプトの下に、メインとサブエージェントの使用率と今の作業を、同じ書式で表示します。

- `main` をクリックすると、サブエージェントの一覧が開閉します。`/agent-tree` でも切り替えられます
- サブエージェントの名前をクリックすると、その会話を表示します。`main` をクリックすると、メインの会話に戻ります。表示中の会話の名前には色が付きます
- 行の最後に、今の作業と経過時間を出します。作業は 30 桁で表示し、長いときは右から左へ流します
- 終わったサブエージェントは 30 秒後に消えます。標準のエージェント一覧は隠すので、消えたあとに会話を開くときは `/tasks` を使ってください

`setup.js` が `CLAUDE_CODE_PLUGIN_DIRS` に登録するので、反映後に Claude Code を再起動してください (v2.1.280 以降)。

```
[ ~/dotfiles] [ 192.168.1.5] ( main*)  +120 -34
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

保存されるのは `setup.js` の `SHARED` にある項目だけです。既定のモデル、hooks、permissions、環境変数などは保存されません。
自作のスキル (`nogikun` のプラグイン) は [nogikun/skills](https://github.com/nogikun/skills) で管理し、ここには保存しません。
プラグインを使わなくするときは、削除ではなく無効化すると、その状態も共有されます。

## 📄 License

[MIT](LICENSE)。他作者のものは [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) を参照してください。

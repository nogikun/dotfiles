#!/bin/bash
# 使い方: ./setup.sh [wsl|ubuntu]   省略すると自動で判別する
set -euo pipefail

# =============================== #
#    Check System Requirements    #
# =============================== #

if [[ "$(uname -s)" != "Linux" ]]; then
  echo "❌️ This setup script is intended for Linux systems only."
  exit 1
fi

if [[ "${SHELL:-}" != *"zsh"* ]]; then
  echo "⚠️ The default shell is not zsh."
  echo "zsh をデフォルトシェルに設定し、ログインし直してから再度実行してください。"
  exit 1
fi

# 足りないツールを一覧から選んで入れる。選ばなければ何も入れない
bash "$(dirname "$0")/../scripts/select-tools.sh"

if ! command -v stow > /dev/null 2>&1; then
  echo "⚠️ GNU Stow がインストールされていません。先にインストールしてください。"
  exit 1
fi

# ないまま stow すると、~/.oh-my-zsh 自体がリポジトリへのリンクになる
if [[ ! -f ~/.oh-my-zsh/oh-my-zsh.sh ]]; then
  echo "⚠️ Oh My Zsh がインストールされていません。README の手順で先にインストールしてください。"
  exit 1
fi

if grep -qi microsoft /proc/version; then target=wsl; else target=ubuntu; fi
target="${1:-$target}"
if [[ "$target" != wsl && "$target" != ubuntu ]]; then
  echo "❌️ wsl か ubuntu を指定してください: $target"
  exit 1
fi

# =============================== #
#          Symlink Setup          #
# =============================== #

# dotfiles ディレクトリの絶対パス
DOTFILES_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$DOTFILES_DIR/linux/$target"

# zsh (Oh My Zsh) --------------- #
# プラグイン (サブモジュール) が未取得なら取得する
if git submodule status . | grep '^-' > /dev/null; then
  git submodule update --init .
fi

# 既存の .zshrc は退避する
if [[ -f ~/.zshrc && ! -L ~/.zshrc ]]; then
  backup=~/.zshrc."$(date +%Y%m%d%H%M%S)".bak
  mv ~/.zshrc "$backup"
  echo "🗃️ 既存の .zshrc を退避しました: $backup"
fi

# example* は Oh My Zsh 本体にも同じファイルがあり、競合する
stow --ignore='example\..*' -t ~ zsh
echo "🔗 zsh ($target)"
# ------------------------------- #

echo "✅ Setup completed successfully!"
echo "💡 Claude Code の共有設定も使う場合は、README で内容を確認してから実行してください:"
echo "   node $DOTFILES_DIR/tools/claude/setup.js"

exec "$SHELL"

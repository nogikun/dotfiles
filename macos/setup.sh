#!/bin/bash
set -euo pipefail

# =============================== #
#    Check System Requirements    #
# =============================== #

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "❌️ This setup script is intended for macOS systems only."
  exit 1
fi

if [[ "${SHELL:-}" != *"zsh"* ]]; then
  echo "⚠️ The default shell is not zsh."
  echo "zsh をデフォルトシェルに設定し、ログインし直してから再度実行してください。"
  exit 1
fi

if ! command -v stow > /dev/null 2>&1; then
  echo "⚠️ GNU Stow がインストールされていません。先にインストールしてください。"
  exit 1
fi

# ないまま stow すると、~/.oh-my-zsh 自体がリポジトリへのリンクになる
if [[ ! -f ~/.oh-my-zsh/oh-my-zsh.sh ]]; then
  echo "⚠️ Oh My Zsh がインストールされていません。README の手順で先にインストールしてください。"
  exit 1
fi

# =============================== #
#          Symlink Setup          #
# =============================== #

# dotfiles ディレクトリの絶対パス
DOTFILES_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$DOTFILES_DIR/macos"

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

# example* は Oh My Zsh 本体にも同じファイルがあり、競合する。.DS_Store は Finder が両方に作る
stow --ignore='example\..*' --ignore='\.DS_Store' -t ~ zsh
echo "🔗 zsh"
# ------------------------------- #

# WezTerm ----------------------- #
# ないまま stow すると、~/.config 全体がリポジトリへのリンクになる
mkdir -p ~/.config/wezterm
stow --ignore='\.DS_Store' -t ~ wezterm
echo "🔗 WezTerm"
# ------------------------------- #

# coding-agents ----------------- #
mkdir -p ~/.copilot
# 既存の設定があると競合する。残したまま、続きの設定に進む
if stow --ignore='\.DS_Store' -d coding-agents -t ~/.copilot .copilot; then
  echo "🔗 Copilot"
else
  echo "⚠️ ~/.copilot に既存の設定があるため、Copilot の設定をスキップしました。"
fi
# ------------------------------- #

# Claude Code ------------------- #
if command -v node > /dev/null 2>&1; then
  node "$DOTFILES_DIR/tools/claude/setup.js"
else
  echo "⚠️ node が見つからないため、Claude Code の設定をスキップしました。"
fi
# ------------------------------- #

echo "✅ Setup completed successfully!"

exec "$SHELL"

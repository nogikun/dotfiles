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

# example* は Oh My Zsh 本体にも同じファイルがあり、競合する
stow --ignore='example\..*' -t ~ zsh
echo "🔗 zsh"
# ------------------------------- #

# WezTerm ----------------------- #
# ないまま stow すると、~/.config 全体がリポジトリへのリンクになる
mkdir -p ~/.config/wezterm
stow -t ~ wezterm
echo "🔗 WezTerm"
# ------------------------------- #

# coding-agents ----------------- #
mkdir -p ~/.copilot
stow -d coding-agents -t ~/.copilot .copilot
echo "🔗 Copilot"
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

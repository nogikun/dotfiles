#!/bin/bash
# 入っていないツールを一覧から選んで、Homebrew で入れる。macos/setup.sh と linux/setup.sh から呼ぶ。
# macOS 標準の bash 3.2 でも動く書き方にする。
set -euo pipefail

# コマンド名:説明 (Homebrew での名前も同じもの)
TOOLS=(
  "stow:設定ファイルのリンク (必須)"
  "fzf:あいまい検索"
  "fd:ファイル検索 (fzf の候補)"
  "bat:ファイルのプレビュー"
  "eza:アイコン付きの ls"
  "direnv:フォルダーごとの環境変数"
  "node:Claude Code の設定、コミット前の検査"
  "gitleaks:コミット前の秘密情報の検査"
)

missing=()
for tool in "${TOOLS[@]}"; do
  command -v "${tool%%:*}" > /dev/null 2>&1 || missing+=("$tool")
done
[[ ${#missing[@]} -gt 0 ]] || exit 0

echo "📦 入っていないツール:"
for i in "${!missing[@]}"; do
  printf '  %d) %-9s %s\n' "$((i + 1))" "${missing[$i]%%:*}" "${missing[$i]#*:}"
done

if [[ ! -t 0 ]]; then
  echo "   対話できない環境のため、何も入れずに進みます。"
  exit 0
fi
if ! command -v brew > /dev/null 2>&1; then
  echo "   Homebrew (https://brew.sh/) がないため、ここでは入れられません。README を参照してください。"
  exit 0
fi

while true; do
  read -r -p "入れるものの番号 (例: 1 3 / a = すべて / Enter = 入れない): " answer || answer=""
  [[ -n "${answer// /}" ]] || { echo "   何も入れずに進みます。"; exit 0; }
  if [[ "$answer" == a ]]; then answer="$(seq 1 ${#missing[@]})"; fi

  selected=()
  for n in ${answer//,/ }; do
    if [[ ! "$n" =~ ^[1-9][0-9]?$ ]] || ((n > ${#missing[@]})); then
      echo "   一覧にない番号です: $n"
      continue 2
    fi
    selected+=("${missing[$((n - 1))]%%:*}")
  done
  break
done

read -r -p "実行します: brew install ${selected[*]}  よろしいですか? [y/N]: " answer || answer=""
if [[ "$answer" != [Yy]* ]]; then
  echo "   何も入れずに進みます。"
  exit 0
fi
brew install "${selected[@]}"

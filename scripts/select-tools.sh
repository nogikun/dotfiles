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

if [[ ! -t 0 || ! -t 1 ]]; then
  echo "📦 入っていないツール: ${missing[*]%%:*}"
  echo "   対話できない環境のため、何も入れずに進みます。"
  exit 0
fi
if ! command -v brew > /dev/null 2>&1; then
  echo "📦 入っていないツール: ${missing[*]%%:*}"
  echo "   Homebrew (https://brew.sh/) がないため、ここでは入れられません。README を参照してください。"
  exit 0
fi

count=${#missing[@]}
cursor=0
checked=()
for tool in "${missing[@]}"; do checked+=(1); done

draw() {
  local i mark pointer
  for ((i = 0; i < count; i++)); do
    mark=' '; pointer=' '
    if ((checked[i])); then mark='x'; fi
    if ((i == cursor)); then pointer='>'; fi
    printf '\r\033[K%s [%s] %-9s %s\n' "$pointer" "$mark" "${missing[$i]%%:*}" "${missing[$i]#*:}"
  done
}

echo "📦 入れるツールを選んでください (↑↓: 移動 / スペース: 選択・解除 / Enter: 確定)"
# 幅の狭い端末で行が折り返すと描き直しがずれるので、折り返しも止める。途中で終わっても元に戻す
trap 'printf "\033[?25h\033[?7h"' EXIT
printf '\033[?25l\033[?7l'
draw
while true; do
  # 入力が途切れたときは、確定とみなさず止める
  IFS= read -rsn1 key || exit 1
  case "$key" in
    '') break ;;
    ' ') checked[cursor]=$((1 - checked[cursor])) ;;
    $'\033')
      # 矢印キーは ESC の後に2文字続く。ESC だけを押した直後の Enter は、確定として扱う
      if IFS= read -rsn2 -t 1 key; then [[ -n "$key" ]] || break; else key=''; fi
      case "$key" in
        '[A' | OA) cursor=$(((cursor + count - 1) % count)) ;;
        '[B' | OB) cursor=$(((cursor + 1) % count)) ;;
      esac
      ;;
  esac
  printf '\033[%dA' "$count"
  draw
done
printf '\033[?25h\033[?7h'

selected=()
for ((i = 0; i < count; i++)); do
  if ((checked[i])); then selected+=("${missing[$i]%%:*}"); fi
done
if [[ ${#selected[@]} -eq 0 ]]; then
  echo "   何も入れずに進みます。"
  exit 0
fi
echo "▶ brew install ${selected[*]}"
# 一覧で確定済みなので、Homebrew 自身の確認 (7.0 以降の既定) は出さない
if ! HOMEBREW_NO_ASK=1 brew install "${selected[@]}"; then
  echo "❌ 入らなかったツールがあるため、設定を変えずに中断しました。もう一度実行すると、残りのツールから再開します。" >&2
  exit 1
fi

# 使用中の Oh My Zsh テーマのプロンプトを出力する。statusline.js から zsh -f で呼ぶ。
# .zshrc 全体を読むと遅いので、テーマの表示に要るものだけを読み込む。
ZSH="${ZSH:-$HOME/.oh-my-zsh}"
custom="${ZSH_CUSTOM:-$ZSH/custom}"
name="$(sed -nE 's/^[[:space:]]*(export[[:space:]]+)?ZSH_THEME=["'\'']?([^"'\''#[:space:]]+).*/\2/p' ~/.zshrc 2> /dev/null | tail -1)"
[[ -n "$name" ]] || exit 1

setopt prompt_subst
autoload -Uz colors && colors
zstyle ':omz:alpha:lib:git' async-prompt no
for lib in git prompt_info_functions theme-and-appearance spectrum; do
  [[ -r "$ZSH/lib/$lib.zsh" ]] && source "$ZSH/lib/$lib.zsh"
done
for theme in "$custom/$name" "$custom/themes/$name" "$ZSH/themes/$name"; do
  if [[ -r "$theme.zsh-theme" ]]; then
    source "$theme.zsh-theme"
    print -rP -- "$PROMPT"
    exit
  fi
done
exit 1

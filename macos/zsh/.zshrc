# If you come from bash you might have to change your $PATH.
# export PATH=$HOME/bin:$HOME/.local/bin:/usr/local/bin:$PATH

# Path to your Oh My Zsh installation.
export ZSH="$HOME/.oh-my-zsh"

# Set name of the theme to load --- if set to "random", it will
# load a random theme each time Oh My Zsh is loaded, in which case,
# to know which specific one was loaded, run: echo $RANDOM_THEME
# See https://github.com/ohmyzsh/ohmyzsh/wiki/Themes
# ZSH_THEME="robbyrussell"
# ZSH_THEME="common"
ZSH_THEME="heapbytes-mac"
# ZSH_THEME="rkj"
# ZSH_THEME="heapbytes"
# ZSH_THEME="simple"

# Set list of themes to pick from when loading at random
# Setting this variable when ZSH_THEME=random will cause zsh to load
# a theme from this variable instead of looking in $ZSH/themes/
# If set to an empty array, this variable will have no effect.
# ZSH_THEME_RANDOM_CANDIDATES=( "robbyrussell" "agnoster" )

# Uncomment the following line to use case-sensitive completion.
# CASE_SENSITIVE="true"

# Uncomment the following line to use hyphen-insensitive completion.
# Case-sensitive completion must be off. _ and - will be interchangeable.
# HYPHEN_INSENSITIVE="true"

# Uncomment one of the following lines to change the auto-update behavior
# zstyle ':omz:update' mode disabled  # disable automatic updates
# zstyle ':omz:update' mode auto      # update automatically without asking
# zstyle ':omz:update' mode reminder  # just remind me to update when it's time

# Uncomment the following line to change how often to auto-update (in days).
# zstyle ':omz:update' frequency 13

# Uncomment the following line if pasting URLs and other text is messed up.
# DISABLE_MAGIC_FUNCTIONS="true"

# Uncomment the following line to disable colors in ls.
# DISABLE_LS_COLORS="true"

# Uncomment the following line to disable auto-setting terminal title.
# DISABLE_AUTO_TITLE="true"

# Uncomment the following line to enable command auto-correction.
# ENABLE_CORRECTION="true"

# Uncomment the following line to display red dots whilst waiting for completion.
# You can also set it to another string to have that shown instead of the default red dots.
# e.g. COMPLETION_WAITING_DOTS="%F{yellow}waiting...%f"
# Caution: this setting can cause issues with multiline prompts in zsh < 5.7.1 (see #5765)
# COMPLETION_WAITING_DOTS="true"

# Uncomment the following line if you want to disable marking untracked files
# under VCS as dirty. This makes repository status check for large repositories
# much, much faster.
# DISABLE_UNTRACKED_FILES_DIRTY="true"

# Uncomment the following line if you want to change the command execution time
# stamp shown in the history command output.
# You can set one of the optional three formats:
# "mm/dd/yyyy"|"dd.mm.yyyy"|"yyyy-mm-dd"
# or set a custom format using the strftime function format specifications,
# see 'man strftime' for details.
# HIST_STAMPS="mm/dd/yyyy"

# Would you like to use another custom folder than $ZSH/custom?
# ZSH_CUSTOM=/path/to/new-custom-folder

# Which plugins would you like to load?
# Standard plugins can be found in $ZSH/plugins/
# Custom plugins may be added to $ZSH_CUSTOM/plugins/
# Example format: plugins=(rails git textmate ruby lighthouse)
# Add wisely, as too many plugins slow down shell startup.
plugins=(virtualenv git docker brew gh pyenv pip python celery macos zsh-completions zsh-autosuggestions zsh-syntax-highlighting)

# プラグインとして読み込むだけでは、補完の初期化 (compinit) に間に合わない
# Homebrew の補完も、~/.zprofile に brew shellenv がなくても使えるようにする
fpath+=("$ZSH/custom/plugins/zsh-completions/src" /opt/homebrew/share/zsh/site-functions)
source $ZSH/oh-my-zsh.sh

# User configuration

# export MANPATH="/usr/local/man:$MANPATH"

# You may need to manually set your language environment
# export LANG=en_US.UTF-8

# Preferred editor for local and remote sessions
# if [[ -n $SSH_CONNECTION ]]; then
#   export EDITOR='vim'
# else
#   export EDITOR='mvim'
# fi

# Compilation flags
# export ARCHFLAGS="-arch $(uname -m)"

# Set personal aliases, overriding those provided by Oh My Zsh libs,
# plugins, and themes. Aliases can be placed here, though Oh My Zsh
# users are encouraged to define aliases within a top-level file in
# the $ZSH_CUSTOM folder, with .zsh extension. Examples:
# - $ZSH_CUSTOM/aliases.zsh
# - $ZSH_CUSTOM/macos.zsh
# For a full list of active aliases, run `alias`.
#
# Example aliases
# alias zshconfig="mate ~/.zshrc"
# alias ohmyzsh="mate ~/.oh-my-zsh"

zshcache_time="$(date +%s%N)"

autoload -Uz add-zsh-hook

rehash_precmd() {
  if [[ -a /var/cache/zsh/pacman ]]; then
    local paccache_time="$(date -r /var/cache/zsh/pacman +%s%N)"
    if (( zshcache_time < paccache_time )); then
      rehash
      zshcache_time="$paccache_time"
    fi
  fi
}

add-zsh-hook -Uz precmd rehash_precmd

# omz
alias zshconfig="geany ~/.zshrc"
alias ohmyzsh="thunar ~/.oh-my-zsh"

# ls
if command -v eza > /dev/null; then
  alias ls='eza --icons'
  alias l='eza --icons -lh'
  alias ll='eza --icons -lah'
  alias la='eza --icons -A'
  alias lm='eza --icons -m'
  alias lr='eza --icons -R'
  alias lg='eza --icons -l --group-directories-first'
fi

# git
alias gcl='git clone --depth 1'
alias gi='git init'
alias ga='git add'
alias gc='git commit -m'

#my

#alias nvim='$HOME/.local/bin/lvim'
#alias lvim='$HOME/.local/bin/lvim'
alias pinstall='sudo pacman -S'
alias upinstall='sudo pacman -Sy'
alias yinstall='yay -S'

precmd(){
	precmd(){
		echo
	}
}


# Set up fzf key bindings and fuzzy completion
eval "$(fzf --zsh 2> /dev/null)" # 0.48 以降

# --- setup fzf theme ---
export FZF_DEFAULT_OPTS="--color=fg:#CBE0F0,bg:#011628,hl:#B388FF,fg+:#CBE0F0,bg+:#143652,hl+:#B388FF,info:#06BCE4,prompt:#2CF9ED,pointer:#2CF9ED,marker:#2CF9ED,spinner:#2CF9ED,header:#2CF9ED"

# -- Use fd instead of find --
if command -v fd > /dev/null; then

export FZF_DEFAULT_COMMAND="fd --hidden --strip-cwd-prefix --exclude .git"
export FZF_CTRL_T_COMMAND="$FZF_DEFAULT_COMMAND"
export FZF_ALT_C_COMMAND="fd --type=d --hidden --strip-cwd-prefix --exclude .git"

# Use fd (https://github.com/sharkdp/fd) for listing path candidates.
# - The first argument to the function ($1) is the base path to start traversal
# - See the source code (completion.{bash,zsh}) for the details.
_fzf_compgen_path() {
  fd --hidden --exclude .git . "$1"
}

# Use fd to generate the list for directory completion
_fzf_compgen_dir() {
  fd --type=d --hidden --exclude .git . "$1"
}

fi

[ -f ~/.oh-my-zsh/custom/fzf-git/fzf-git.sh ] && source ~/.oh-my-zsh/custom/fzf-git/fzf-git.sh

if command -v bat > /dev/null && command -v eza > /dev/null; then

show_file_or_dir_preview="if [ -d {} ]; then eza --tree --color=always {} | head -200; else bat -n --color=always --line-range :500 {}; fi"

export FZF_CTRL_T_OPTS="--preview '$show_file_or_dir_preview'"
export FZF_ALT_C_OPTS="--preview 'eza --tree --color=always {} | head -200'"

# Advanced customization of fzf options via _fzf_comprun function
# - The first argument to the function is the name of the command.
# - You should make sure to pass the rest of the arguments to fzf.
_fzf_comprun() {
  local command=$1
  shift

  case "$command" in
    cd)           fzf --preview 'eza --tree --color=always {} | head -200' "$@" ;;
    export|unset) fzf --preview "eval 'echo \${}'"         "$@" ;;
    ssh)          fzf --preview 'dig {}'                   "$@" ;;
    *)            fzf --preview "$show_file_or_dir_preview" "$@" ;;
  esac
}

fi

# ----- Bat (better cat) -----

[ -f ~/.config/bat/themes/tokyonight_night.tmTheme ] && export BAT_THEME=tokyonight_night

# ---- Eza (better ls) -----

command -v eza > /dev/null && alias ls="eza --icons=always"


# -- git switcher --
# s : https://zenn.dev/yamo/articles/5c90852c9c64ab

function select-git-switch() {
  target_br=$(
    git branch -a |
      fzf --exit-0 --layout=reverse --info=hidden --no-multi --preview-window="right,65%" --prompt="CHECKOUT BRANCH > " --preview="echo {} | tr -d ' *' | xargs git log --graph --all --decorate --color=always" |
      head -n 1 |
      perl -pe "s/\s//g; s/\*//g; s/remotes\/origin\///g"
  )
  if [ -n "$target_br" ]; then
    BUFFER="git switch $target_br"
    zle accept-line
  fi
}
zle -N select-git-switch
bindkey "^g" select-git-switch # 「control + G」で実行
# -- direnv --
eval "$(direnv hook zsh 2> /dev/null)"

# sssh: Scan SSH（LAN内のSSHサーバーを調べる）
# 自分が管理するネットワークだけで使う。対象は ~/.zshrc.local で SSSH_SUBNETS=("10.0.0.0/24") のように変えられる
function sssh() {
  if ! command -v nmap > /dev/null || ! command -v fzf > /dev/null; then
    echo "nmap と fzf が必要です: brew install nmap fzf"
    return 1
  fi

  local host username scan_file
  local common_users=("root" "admin" "ubuntu" "$USER" "pi")
  local subnets=("${SSSH_SUBNETS[@]:-192.168.1.0/24}")

  scan_file="$(mktemp)" || return

  # スキャン完了を待つ
  echo "スキャン中..."
  nmap -p 22 ${subnets[@]} -oG "$scan_file" 2>/dev/null
  echo "スキャン完了"

  # ホスト選択
  host=$(grep "/open/" "$scan_file" 2>/dev/null | \
    awk '{print $2}' | \
    sort -V | \
    fzf --height 40% \
        --reverse \
        --border \
        --prompt="SSH接続先 > " \
        --preview 'nmap -sV -p 22 {}' \
        --preview-window=right:50% \
        --header="矢印キーで選択、Enterで次へ")

  if [ -n "$host" ]; then
    # ユーザー名選択
    username=$(printf "%s\n" "${common_users[@]}" | \
      fzf --height 20% \
          --reverse \
          --border \
          --prompt="ユーザー名 > " \
          --print-query \
          --header="↑↓選択 | 直接入力可" | tail -1)

    [ -n "$username" ] && ssh "$username@$host"
  fi

  rm -f "$scan_file"
}

export PATH="$HOME/.local/bin:$PATH"

# この PC だけの設定 (リポジトリには入れない)
[ -f ~/.zshrc.local ] && source ~/.zshrc.local

# --- nvm を最後に有効化して他の node より優先させる ---
# PATH を書き換える他の設定より後に置く。~/.local/bin や .zprofile の /usr/local/bin にも
# node がありうるため、先に置くと nvm で選んだバージョンが使われない。
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh" && nvm use default > /dev/null 2>&1

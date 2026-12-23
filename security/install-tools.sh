#!/usr/bin/env bash
# CI（Linux x64）用。版を上げるときは、公式リリースの checksums.txt の値も一緒に変える。
set -euo pipefail
dest="${1:?保存先を指定してください}"
mkdir -p "$dest"
fetch() { # URL SHA256 取り出すファイル
  local file; file="$(mktemp)"
  curl -fsSL --retry 3 -o "$file" "$1"
  echo "$2  $file" | sha256sum -c - > /dev/null
  tar -xzf "$file" -C "$dest" "$3"
  rm -f "$file"
}
fetch https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz \
  551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb gitleaks
fetch https://github.com/ossf/scorecard/releases/download/v5.7.0/scorecard_5.7.0_linux_amd64.tar.gz \
  3b08ec0a8681806c3e744ec9210742a502c7d66f06f25523b70f7128738235d3 scorecard

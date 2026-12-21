#!/bin/sh
# Keep WorkBuddy's private runtime local to this process. Never search the project for node.
set -eu
entry=$(CDPATH='' cd -P -- "${0%/*}" && pwd -P)/launch.mjs
run() {
  [ -f "$1" ] && [ -x "$1" ] || return 0
  runtime=$1
  shift
  exec "$runtime" "$entry" "$@"
}
case "$(/usr/bin/uname -s)-$(/usr/bin/uname -m)" in
  Darwin-arm64) platform=darwin-arm64 ;;
  Darwin-x86_64) platform=darwin-x64 ;;
  Linux-aarch64) platform=linux-arm64 ;;
  Linux-x86_64) platform=linux-x64 ;;
  *) platform=unknown ;;
esac
case "${HOME-}" in
  /*)
    for dir in "$HOME/.workbuddy/binaries/node/platforms/$platform/versions/"*; do
      v=${dir##*/}
      case "$v" in *[!0123456789.-]*|.*|-*) continue ;; esac
      [ "${v%%.*}" -ge 18 ] 2>/dev/null || continue
      [ ! -L "$dir" ] || continue
      run "$dir/bin/node" "$@"
    done
    ;;
esac
for exe in /opt/homebrew/bin/node /usr/local/bin/node /usr/bin/node; do
  run "$exe" "$@"
done
# Per-user runtimes (nvm, fnm, Volta, etc.) must be absolute, never relative PATH entries.
exe=$(command -v node 2>/dev/null || :)
case "$exe" in
  "$PWD"/*|*/../*|*/./*|*/node_modules/*) ;;
  "${HOME-}"/.nvm/versions/node/*/bin/node|"${HOME-}"/.volta/bin/node|"${HOME-}"/.local/bin/node|"${HOME-}"/.local/share/fnm/*/bin/node|/Applications/*.app/Contents/Resources/node) run "$exe" "$@" ;;
esac
echo '未找到 Node.js 18 或更高版本。请使用助手自带的 Node.js 或安装运行环境。' >&2
exit 127

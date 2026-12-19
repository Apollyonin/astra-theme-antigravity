#!/bin/bash
# Ad Astra // Runtime Loader — double-click to start.
#
# Starts the unmodified Antigravity.app with a loopback-only DevTools bridge and
# injects the packaged Ad Astra overlay. Nothing inside the app bundle is
# modified and no background service is installed.

set -u

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR" || exit 2

pause() {
  printf '\n'
  read -r -p "Press Return to close this window..." _
}

if ! command -v node >/dev/null 2>&1; then
  cat <<'EOF'

Ad Astra needs Node.js 22 or newer, and it is not installed.

  1. Install the LTS build from https://nodejs.org/
  2. Double-click this file again.

Nothing was changed in Antigravity.
EOF
  pause
  exit 2
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
if [ "${NODE_MAJOR:-0}" -lt 22 ]; then
  printf '\nAd Astra needs Node.js 22 or newer (found %s).\n' "$(node -v 2>/dev/null)"
  printf 'Install the LTS build from https://nodejs.org/ and try again.\n'
  pause
  exit 2
fi

node "$DIR/astra-runtime-loader.mjs" "$@"
STATUS=$?

case "$STATUS" in
  0)   printf '\nAd Astra stopped. The stock Antigravity UI is back.\n' ;;
  2)   printf '\nAntigravity could not be found, or the bundled assets are missing.\n'
       printf 'Install it in /Applications, or pass the path:\n'
       printf '  node astra-runtime-loader.mjs "/path/to/Antigravity.app"\n' ;;
  3)   printf '\nQuit Antigravity completely (Cmd+Q) and double-click this file again.\n' ;;
  4)   printf '\nThe local DevTools bridge did not come up. Nothing was injected.\n'
       printf 'Run with --verbose for details: node astra-runtime-loader.mjs --verbose\n' ;;
  5)   printf '\nNo Antigravity window matched the safety checks. Nothing was injected.\n' ;;
  6)   printf '\nThe overlay could not be installed. Nothing was left behind.\n' ;;
  130) printf '\nInterrupted. The stock Antigravity UI is back.\n' ;;
  *)   printf '\nThe loader stopped with status %s.\n' "$STATUS" ;;
esac

pause
exit "$STATUS"

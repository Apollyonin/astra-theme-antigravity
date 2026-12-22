#!/bin/bash
# Ad Astra // macOS LaunchAgent & lossless launcher helper
#
# Installs an optional, low-priority LaunchAgent running
# `astra-runtime-loader.mjs --watch` so Ad Astra attaches automatically whenever
# Antigravity launches with `--remote-debugging-port=0` (whether opened via
# `Antigravity Ad Astra.app` or another launcher such as Obsidian Prism's
# `Antigravity Prism.app`).
#
# Never modifies /Applications/Antigravity.app or any third-party launcher.
#
# Usage:
#   ./install-launchagent.sh install-launcher       # standalone icon (no LaunchAgent)
#   ./install-launchagent.sh install [--no-launcher] # background LaunchAgent (--watch)
#   ./install-launchagent.sh uninstall
#   ./install-launchagent.sh status

set -euo pipefail
# Keep replacement ampersands literal on Bash 5.2 as on macOS Bash 3.2.
shopt -u patsub_replacement 2>/dev/null || true

LABEL="io.github.apollyonin.ad-astra-runtime-loader"
PLIST_PATH="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG_DIR="$HOME/Library/Logs/ad-astra-runtime-loader"
LAUNCHER_APP="$HOME/Applications/Antigravity Ad Astra.app"
LAUNCHER_MARKER="$LAUNCHER_APP/Contents/Resources/.ad-astra-launcher"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
LOADER_SCRIPT="$SCRIPT_DIR/astra-runtime-loader.mjs"
CORE_SCRIPT="$SCRIPT_DIR/astra-runtime-core.mjs"

xml_escape() {
  local s="$1"
  s="${s//&/&amp;}"
  s="${s//</&lt;}"
  s="${s//>/&gt;}"
  s="${s//\"/&quot;}"
  s="${s//\'/&apos;}"
  printf '%s' "$s"
}

sh_single_quote() {
  local s="$1"
  local out=""
  while :; do
    case "$s" in
      *"'"*)
        out="${out}${s%%\'*}'\\''"
        s="${s#*\'}"
        ;;
      *)
        out="${out}${s}"
        break
        ;;
    esac
  done
  printf "'%s'" "$out"
}

resolve_app() {
  local candidate
  for candidate in \
    "${ANTIGRAVITY_APP:-}" \
    "/Applications/Antigravity.app" \
    "$HOME/Applications/Antigravity.app" \
    "/Applications/Antigravity Insiders.app" \
    "$HOME/Applications/Antigravity Insiders.app"
  do
    if [ -n "$candidate" ] && [ -x "$candidate/Contents/MacOS/Antigravity" ] && [ -f "$candidate/Contents/Resources/app.asar" ]; then
      (cd -P -- "$candidate" && pwd -P)
      return 0
    fi
  done
  return 1
}

require_darwin() {
  if [ "$(uname -s)" != "Darwin" ]; then
    printf 'This script is for macOS only.\n' >&2
    exit 2
  fi
}

require_node_and_assets() {
  if ! command -v node >/dev/null 2>&1; then
    printf 'Ad Astra needs Node.js 22 or newer (not found in PATH).\n' >&2
    exit 2
  fi
  local node_bin node_major
  node_bin="$(command -v node)"
  node_major="$("$node_bin" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  if [ "${node_major:-0}" -lt 22 ]; then
    printf 'Ad Astra needs Node.js 22 or newer (found %s).\n' "$("$node_bin" -v 2>/dev/null)" >&2
    exit 2
  fi
  local f
  for f in "$LOADER_SCRIPT" "$CORE_SCRIPT"; do
    if [ -L "$f" ] || [ ! -f "$f" ]; then
      printf 'Missing or non-regular loader file: %s\n' "$f" >&2
      exit 2
    fi
  done
  printf '%s\n' "$node_bin"
}

probe_agent() {
  local output rc
  if output="$(launchctl print "$1" 2>&1)"; then
    agent_loaded=true
    return 0
  else
    rc=$?
  fi
  if [ "$rc" -eq 113 ] || [[ "$output" == *"Could not find service"* ]]; then
    agent_loaded=false
    return 0
  fi
  printf 'launchctl print %s failed (%s): %s\n' "$1" "$rc" "$output" >&2
  return 1
}

bootout_agent() {
  local uid="$1" agent_loaded
  probe_agent "gui/$uid/$LABEL" || return 1
  [ "$agent_loaded" = true ] || return 0
  launchctl bootout "gui/$uid/$LABEL" >/dev/null 2>&1 || true
  # bootout returns asynchronously on macOS; wait briefly and fail closed if still loaded.
  local _i
  for _i in 1 2 3 4 5 6 7 8 9 10; do
    probe_agent "gui/$uid/$LABEL" || return 1
    [ "$agent_loaded" = true ] || return 0
    sleep 0.2
  done
  printf 'Failed to unload existing LaunchAgent: %s\n' "$LABEL" >&2
  return 1
}

remove_plist_safely() {
  if [ -L "$PLIST_PATH" ]; then
    printf 'Refusing to remove symlinked LaunchAgent plist: %s\n' "$PLIST_PATH" >&2
    return 1
  fi
  if [ -f "$PLIST_PATH" ]; then
    rm -f "$PLIST_PATH"
    printf '[ok] removed LaunchAgent plist: %s\n' "$PLIST_PATH"
  fi
  return 0
}

owns_launcher() {
  local item
  for item in "$LAUNCHER_APP" "$LAUNCHER_APP/Contents" "$LAUNCHER_APP/Contents/"{MacOS,Resources,Info.plist,MacOS/launch,Resources/icon.icns} "$LAUNCHER_MARKER"; do
    [ ! -L "$item" ] || return 1
  done
  [ -f "$LAUNCHER_MARKER" ] && [ "$(cat "$LAUNCHER_MARKER")" = "$LABEL" ]
}

check_launcher_path() {
  if { [ -e "$LAUNCHER_APP" ] || [ -L "$LAUNCHER_APP" ]; } && ! owns_launcher; then
    printf 'Refusing to overwrite unrelated app bundle: %s\n' "$LAUNCHER_APP" >&2
    exit 2
  fi
}

create_launcher() {
  local target_app="$1"
  local mode="${2:-agent}"
  local node_bin="${3:-}"
  check_launcher_path
  mkdir -p "$LAUNCHER_APP/Contents/MacOS" "$LAUNCHER_APP/Contents/Resources"
  local escaped_app
  escaped_app="$(sh_single_quote "$target_app")"

  if [ "$mode" = "standalone" ]; then
    local escaped_node escaped_loader escaped_log_dir env_line=""
    escaped_node="$(sh_single_quote "$node_bin")"
    escaped_loader="$(sh_single_quote "$LOADER_SCRIPT")"
    escaped_log_dir="$(sh_single_quote "$LOG_DIR")"
    if [ -n "${AD_ASTRA_HOME:-}" ]; then
      env_line=$'\n'"export AD_ASTRA_HOME=$(sh_single_quote "$AD_ASTRA_HOME")"
    fi
    cat > "$LAUNCHER_APP/Contents/MacOS/launch" <<EOF
#!/bin/bash
set -eu

PREFERRED_APP=$escaped_app
if [ -d "\$PREFERRED_APP" ]; then
  TARGET_APP="\$PREFERRED_APP"
elif [ -d "/Applications/Antigravity.app" ]; then
  TARGET_APP="/Applications/Antigravity.app"
elif [ -d "\$HOME/Applications/Antigravity.app" ]; then
  TARGET_APP="\$HOME/Applications/Antigravity.app"
else
  /usr/bin/osascript -e 'display dialog "Antigravity.app was not found." with title "Antigravity Ad Astra" buttons {"OK"} default button "OK"' >/dev/null 2>&1 || true
  exit 1
fi

LOG_DIR=$escaped_log_dir
mkdir -p "\$LOG_DIR"
chmod 0700 "\$LOG_DIR"
LOADER_SCRIPT=$escaped_loader
NODE=$escaped_node$env_line
EOF
    cat >> "$LAUNCHER_APP/Contents/MacOS/launch" <<'EOF'
# Keep logs bounded (rotate at 2 MiB, keep one backup).
for log_file in "$LOG_DIR/stdout.log" "$LOG_DIR/stderr.log"; do
  if [ -f "$log_file" ] && [ ! -L "$log_file" ]; then
    log_size="$(wc -c < "$log_file" 2>/dev/null || echo 0)"
    if [ "${log_size:-0}" -gt 2097152 ]; then
      mv -f "$log_file" "$log_file.1"
    fi
  fi
done

# Serialize the process check and spawn. Only remove an observed owner's
# unique directory; rmdir cannot take a replacement's non-empty lock.
umask 077
LOCK="$HOME/Library/Caches/io.github.apollyonin.ad-astra-runtime-loader/launch.lock"
mkdir -p "${LOCK%/*}"
if ! mkdir "$LOCK" 2>/dev/null; then
  [ -d "$LOCK" ] && [ ! -L "$LOCK" ] || exit 1
  # Allow an in-flight mkdir to publish its PID before recovering an empty lock.
  sleep 0.1
  for owner in "$LOCK"/launch.*; do
    [ -d "$owner" ] || continue
    pid=${owner##*/launch.}
    pid=${pid%%.*}
    case "$pid" in ''|*[!0-9]*) exit 1 ;; esac
    if kill -0 "$pid" 2>/dev/null; then
      case "$(/bin/ps -p "$pid" -o args= 2>/dev/null || true)" in
        *"/Contents/MacOS/launch"*|*"$LOADER_SCRIPT"*) exit 0 ;;
      esac
    fi
    rmdir "$owner" 2>/dev/null || exit 0
  done
  rmdir "$LOCK" 2>/dev/null || exit 0
  mkdir "$LOCK" 2>/dev/null || exit 0
fi
OWNER=$(mktemp -d "$LOCK/launch.$$.XXXXXXXX") || exit 1
trap 'rmdir "$OWNER" 2>/dev/null && rmdir "$LOCK" 2>/dev/null || true' EXIT
trap 'exit 1' HUP INT TERM
# Another click may have reclaimed an empty lock before mktemp completed.
set -- "$LOCK"/launch.*
[ "$#" -eq 1 ] && [ "$1" = "$OWNER" ] || exit 0

if /bin/ps -ax -o comm=,args= | /usr/bin/awk -v s="$LOADER_SCRIPT" 'index($1, "node") > 0 && index($0, s) > 0 { found=1 } END { exit !found }'; then
  /usr/bin/osascript -e 'display notification "Ad Astra is already running for this window." with title "Antigravity Ad Astra"' >/dev/null 2>&1 || true
  exit 0
fi
if /bin/ps -ax -o comm= | /usr/bin/grep -Fqx "$TARGET_APP/Contents/MacOS/Antigravity"; then
  # Ignore readiness and error messages from previous sessions.
  touch "$LOG_DIR/stdout.log" "$LOG_DIR/stderr.log"
  offset=$(( $(wc -c < "$LOG_DIR/stdout.log") + 1 ))
  err_offset=$(( $(wc -c < "$LOG_DIR/stderr.log") + 1 ))
  nohup "$NODE" "$LOADER_SCRIPT" --attach "$TARGET_APP" >>"$LOG_DIR/stdout.log" 2>>"$LOG_DIR/stderr.log" </dev/null &
  LOADER_PID=$!
  deadline=$((SECONDS + 5))
  while kill -0 "$LOADER_PID" 2>/dev/null; do
    if tail -c "+$offset" "$LOG_DIR/stdout.log" | /usr/bin/grep -Fq ' is active in the Antigravity window.'; then
      exit 0
    fi
    [ "$SECONDS" -lt "$deadline" ] || exit 0
    sleep 0.2
  done
  if ! wait "$LOADER_PID"; then
    dialog_msg="Ad Astra could not attach. Quit Antigravity (Cmd+Q) and click Antigravity Ad Astra again."
    if tail -c "+$err_offset" "$LOG_DIR/stderr.log" 2>/dev/null | /usr/bin/grep -Fq 'did not write its DevTools port record'; then
      dialog_msg="Antigravity is already running without a local DevTools port. Quit Antigravity (Cmd+Q) and click Antigravity Ad Astra again."
    fi
    choice="$(/usr/bin/osascript -e "display dialog \"$dialog_msg\" with title \"Antigravity Ad Astra\" buttons {\"View Log\", \"OK\"} default button \"OK\"" 2>/dev/null || true)"
    if [[ "$choice" == *"View Log"* ]]; then
      /usr/bin/open "$LOG_DIR" >/dev/null 2>&1 || true
    fi
    exit 1
  fi
else
  nohup "$NODE" "$LOADER_SCRIPT" "$TARGET_APP" >>"$LOG_DIR/stdout.log" 2>>"$LOG_DIR/stderr.log" </dev/null &
fi
EOF
  else
    cat > "$LAUNCHER_APP/Contents/MacOS/launch" <<EOF
#!/bin/sh
set -eu

PREFERRED_APP=$escaped_app
if [ -d "\$PREFERRED_APP" ]; then
  TARGET_APP="\$PREFERRED_APP"
elif [ -d "/Applications/Antigravity.app" ]; then
  TARGET_APP="/Applications/Antigravity.app"
elif [ -d "\$HOME/Applications/Antigravity.app" ]; then
  TARGET_APP="\$HOME/Applications/Antigravity.app"
else
  /usr/bin/osascript -e 'display dialog "Antigravity.app was not found." with title "Antigravity Ad Astra" buttons {"OK"} default button "OK"' >/dev/null 2>&1 || true
  exit 1
fi

exec /usr/bin/open -a "\$TARGET_APP" --args --remote-debugging-port=0
EOF
  fi
  chmod 0755 "$LAUNCHER_APP/Contents/MacOS/launch"

  local has_icon="false"
  if [ -f "$target_app/Contents/Resources/icon.icns" ]; then
    cp "$target_app/Contents/Resources/icon.icns" "$LAUNCHER_APP/Contents/Resources/icon.icns"
    has_icon="true"
  fi

  local icon_xml=""
  if [ "$has_icon" = "true" ]; then
    icon_xml=$'  <key>CFBundleIconFile</key>\n  <string>icon.icns</string>\n'
  fi

  local bundle_version="1.0"
  if [ -f "$SCRIPT_DIR/VERSION" ] && [ ! -L "$SCRIPT_DIR/VERSION" ]; then
    local raw_ver
    raw_ver="$(tr -d ' \t\r\n' < "$SCRIPT_DIR/VERSION" 2>/dev/null || true)"
    if [[ "$raw_ver" =~ ^[0-9]+\.[0-9]+\.[0-9]+(\.[0-9]+)?$ ]]; then
      bundle_version="$raw_ver"
    fi
  fi
  local x_bundle_version
  x_bundle_version="$(xml_escape "$bundle_version")"

  cat > "$LAUNCHER_APP/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>Antigravity Ad Astra</string>
  <key>CFBundleDisplayName</key>
  <string>Antigravity Ad Astra</string>
  <key>CFBundleIdentifier</key>
  <string>io.github.apollyonin.ad-astra.launcher</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleExecutable</key>
  <string>launch</string>
  <key>CFBundleShortVersionString</key>
  <string>$x_bundle_version</string>
  <key>CFBundleVersion</key>
  <string>$x_bundle_version</string>
  <key>LSUIElement</key>
  <true/>
$icon_xml</dict>
</plist>
EOF
  /usr/bin/plutil -lint "$LAUNCHER_APP/Contents/Info.plist" >/dev/null
  printf '%s\n' "$LABEL" > "$LAUNCHER_MARKER"
  printf '[ok] launcher ready: %s\n' "$LAUNCHER_APP"
}

remove_launcher() {
  if [ ! -e "$LAUNCHER_APP" ]; then
    return 0
  fi
  if ! owns_launcher; then
    printf '[skip] leaving unrelated app bundle untouched: %s\n' "$LAUNCHER_APP"
    return 0
  fi
  rm -rf "$LAUNCHER_APP"
  printf '[ok] removed launcher: %s\n' "$LAUNCHER_APP"
}

cmd_install() {
  require_darwin
  local with_launcher="true"
  local arg
  for arg in "$@"; do
    case "$arg" in
      --no-launcher) with_launcher="false" ;;
      --with-launcher) with_launcher="true" ;;
      *)
        printf 'Unknown option: %s\n' "$arg" >&2
        exit 2
        ;;
    esac
  done

  local node_bin target_app uid
  node_bin="$(require_node_and_assets)"
  target_app="$(resolve_app || true)"
  if [ -z "$target_app" ]; then
    printf 'Antigravity.app was not found in /Applications or ~/Applications.\n' >&2
    exit 2
  fi
  uid="$(id -u)"

  if [ "$with_launcher" = "true" ]; then
    check_launcher_path
  fi
  if [ -L "$PLIST_PATH" ] || [ -L "$LOG_DIR" ] || [ -L "$LOG_DIR/stdout.log" ] || [ -L "$LOG_DIR/stderr.log" ]; then
    printf 'Refusing symlinked LaunchAgent or log paths.\n' >&2
    exit 2
  fi
  mkdir -p "$HOME/Library/LaunchAgents" "$LOG_DIR"
  chmod 0700 "$LOG_DIR"

  local x_app x_label x_node x_loader x_dir x_out x_err
  x_app="$(xml_escape "$target_app")"
  x_label="$(xml_escape "$LABEL")"
  x_node="$(xml_escape "$node_bin")"
  x_loader="$(xml_escape "$LOADER_SCRIPT")"
  x_dir="$(xml_escape "$SCRIPT_DIR")"
  x_out="$(xml_escape "$LOG_DIR/stdout.log")"
  x_err="$(xml_escape "$LOG_DIR/stderr.log")"

  local x_ad_astra_home=""
  if [ -n "${AD_ASTRA_HOME:-}" ]; then
    x_ad_astra_home="$(xml_escape "$AD_ASTRA_HOME")"
  fi

  local env_block=""
  if [ -n "$x_ad_astra_home" ]; then
    env_block=$'  <key>EnvironmentVariables</key>\n  <dict>\n    <key>AD_ASTRA_HOME</key>\n    <string>'"$x_ad_astra_home"$'</string>\n  </dict>\n'
  fi

  cat > "$PLIST_PATH" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>$x_label</string>
  <key>ProgramArguments</key>
  <array>
    <string>$x_node</string>
    <string>$x_loader</string>
    <string>--watch</string>
    <string>$x_app</string>
  </array>
  <key>WorkingDirectory</key>
  <string>$x_dir</string>
$env_block  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <key>ThrottleInterval</key>
  <integer>10</integer>
  <key>ProcessType</key>
  <string>Background</string>
  <key>LowPriorityIO</key>
  <true/>
  <key>StandardOutPath</key>
  <string>$x_out</string>
  <key>StandardErrorPath</key>
  <string>$x_err</string>
</dict>
</plist>
EOF
  chmod 0644 "$PLIST_PATH"
  /usr/bin/plutil -lint "$PLIST_PATH" >/dev/null

  bootout_agent "$uid"
  launchctl bootstrap "gui/$uid" "$PLIST_PATH"
  printf '[ok] LaunchAgent installed and started: %s\n' "$LABEL"

  if [ "$with_launcher" = "true" ]; then
    create_launcher "$target_app" "agent" "$node_bin"
  fi
}

cmd_install_launcher() {
  require_darwin
  local node_bin target_app uid
  node_bin="$(require_node_and_assets)"
  target_app="$(resolve_app || true)"
  if [ -z "$target_app" ]; then
    printf 'Antigravity.app was not found in /Applications or ~/Applications.\n' >&2
    exit 2
  fi
  uid="$(id -u)"
  # Validate launcher destination and log/plist paths before changing any LaunchAgent state.
  check_launcher_path
  if [ -L "$PLIST_PATH" ] || [ -L "$LOG_DIR" ] || [ -L "$LOG_DIR/stdout.log" ] || [ -L "$LOG_DIR/stderr.log" ]; then
    printf 'Refusing symlinked LaunchAgent or log paths.\n' >&2
    exit 2
  fi
  mkdir -p "$LOG_DIR"
  chmod 0700 "$LOG_DIR"
  mkdir -p "$HOME/Applications"
  stage="$(mktemp -d "$HOME/Applications/.ad-astra.XXXXXXXX")"
  trap 'rollback_launcher' EXIT
  trap 'exit 1' HUP INT TERM
  (
    LAUNCHER_APP="$stage/new.app"
    LAUNCHER_MARKER="$LAUNCHER_APP/Contents/Resources/.ad-astra-launcher"
    create_launcher "$target_app" standalone "$node_bin" >/dev/null
  )
  check_launcher_path
  if [ -d "$LAUNCHER_APP" ]; then
    mv "$LAUNCHER_APP" "$stage/previous.app"
  fi
  touch "$stage/publishing"
  mv "$stage/new.app" "$LAUNCHER_APP"
  bootout_agent "$uid"
  remove_plist_safely
  trap - EXIT HUP INT TERM
  rm -rf "$stage"
  printf '[ok] launcher ready: %s\n' "$LAUNCHER_APP"
}

rollback_launcher() {
  if [ -f "$stage/publishing" ] && [ ! -d "$stage/new.app" ] && owns_launcher; then
    mv "$LAUNCHER_APP" "$stage/new.app" || return 1
  fi
  if [ -d "$stage/previous.app" ]; then
    [ ! -e "$LAUNCHER_APP" ] || return 1
    mv "$stage/previous.app" "$LAUNCHER_APP" || return 1
  fi
  rm -rf "$stage"
}

cmd_uninstall() {
  require_darwin
  local uid
  uid="$(id -u)"
  bootout_agent "$uid"
  if [ -f "$PLIST_PATH" ] || [ -L "$PLIST_PATH" ]; then
    remove_plist_safely
  else
    printf '[ok] LaunchAgent plist was not installed.\n'
  fi
  remove_launcher
}

cmd_status() {
  require_darwin
  local uid
  uid="$(id -u)"
  if [ -f "$PLIST_PATH" ]; then
    printf 'plist    : installed (%s)\n' "$PLIST_PATH"
  else
    printf 'plist    : not installed\n'
  fi
  local line
  line="$(launchctl list 2>/dev/null | awk -v lbl="$LABEL" '$3 == lbl { print }')"
  if [ -n "$line" ]; then
    printf 'agent    : loaded (%s)\n' "$line"
  else
    printf 'agent    : not loaded\n'
  fi
  if owns_launcher; then
    printf 'launcher : installed (%s)\n' "$LAUNCHER_APP"
  else
    printf 'launcher : not installed\n'
  fi
  if [ -f "$LOG_DIR/stdout.log" ]; then
    printf 'last log : %s\n' "$(tail -n 1 "$LOG_DIR/stdout.log" 2>/dev/null || true)"
  fi
}

ACTION="${1:-status}"
if [ "$#" -gt 0 ]; then
  shift
fi

case "$ACTION" in
  install) cmd_install "$@" ;;
  install-launcher) cmd_install_launcher "$@" ;;
  uninstall) cmd_uninstall "$@" ;;
  status) cmd_status "$@" ;;
  -h|--help|help)
    sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'
    ;;
  *)
    printf 'Usage: %s {install-launcher|install [--no-launcher]|uninstall|status}\n' "$0" >&2
    exit 2
    ;;
esac

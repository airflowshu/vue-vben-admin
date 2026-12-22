#!/bin/sh
set -eu

OUTPUT_FILE="/usr/share/nginx/html/runtime-config.js"

js_escape() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g; s/\r//g'
}

MODE="$(js_escape "${FILE_PREVIEW_MODE:-}")"
URL="$(js_escape "${FILE_PREVIEW_URL:-}")"
SOURCE_BASE="$(js_escape "${FILE_PREVIEW_SOURCE_BASE:-}")"

cat > "${OUTPUT_FILE}" <<EOF
window.__FLEXBOOT4_RUNTIME__ = Object.assign(
  {},
  window.__FLEXBOOT4_RUNTIME__,
  {
    VITE_GLOB_FILE_PREVIEW_MODE: "${MODE}",
    VITE_GLOB_FILE_PREVIEW_URL: "${URL}",
    VITE_GLOB_FILE_PREVIEW_SOURCE_BASE: "${SOURCE_BASE}"
  }
);
EOF

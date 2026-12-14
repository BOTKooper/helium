#!/bin/bash
# Keep the development browser's profile separate from installed Helium.
set -eu
work=${HELIUM_MAC_WORK:-"$HOME/.cache/helium-pip-mac"}
binary="$work/build/src/out/Default/Helium.app/Contents/MacOS/Helium"
if [[ ! -x "$binary" ]]; then
  echo 'Build Helium with devutils/pip/build-mac.sh before launching.' >&2
  exit 1
fi
exec "$binary" --user-data-dir="$HOME/Library/Application Support/Helium PiP" "$@"

#!/bin/bash
# Build the committed PiP sources on Apple Silicon without touching /Applications.
set -euo pipefail

repo=$(cd "$(dirname "$0")/../.." && pwd)
_root_dir=${HELIUM_MAC_WORK:-"$HOME/.cache/helium-pip-mac"}
platform=ff17952636a4793b42732fd81344867dd912bc52
jobs=${HELIUM_JOBS:-12}
[[ $(uname -sm) == 'Darwin arm64' && $jobs =~ ^[1-9][0-9]*$ ]] || exit 2
xcodebuild -checkFirstLaunchStatus
xcrun --find metal >/dev/null
mkdir -p "$_root_dir"
cd "$_root_dir"
_root_dir=$PWD

# Keep the platform tools and snapshot separate from the working checkout.
inputs=$(git -C "$repo" ls-tree HEAD -- chromium patches utils resources i18n \
    downloads.ini deps.ini flags.gn chromium_version.txt version.txt revision.txt \
    domain_regex.list domain_substitution.list pruning.list | shasum -a 256 | cut -d' ' -f1)
if [[ ! -f .pip-inputs ]]; then
  if [[ -e build || -e helium-chromium ]]; then
    echo "Select a fresh HELIUM_MAC_WORK directory for the build." >&2
    exit 1
  fi
  git clone --no-checkout https://github.com/imputnet/helium-macos.git platform
  git -C platform archive "$platform" | tar xf -
  mkdir -p helium-chromium
  git -C "$repo" archive HEAD | tar xf - -C helium-chromium
  echo "$platform $inputs" >.pip-inputs
fi
if [[ $(cat .pip-inputs) != "$platform $inputs" ]]; then
  echo "Source inputs changed. Select a fresh HELIUM_MAC_WORK directory." >&2
  exit 1
fi

if [[ ! -x .venv/bin/python3 ]]; then
  uv venv --python 3.13 .venv
  uv pip install --python .venv/bin/python3 requests pillow
fi
source .venv/bin/activate
if [[ -z ${PATCH_BIN:-} ]]; then
  if command -v gpatch >/dev/null; then
    PATCH_BIN=$(command -v gpatch)
  else
    if [[ ! -d gpatch ]]; then
      brew fetch gpatch
      tar xf "$(brew --cache gpatch)"
    fi
    patches=("$PWD"/gpatch/*/bin/gpatch)
    PATCH_BIN=${patches[0]}
  fi
fi
export PATCH_BIN
source "$_root_dir/devutils/shared.sh"

# Reuse the platform's fetch, patch and branding steps, but avoid the release
# script's unconditional removal of out/ when resuming an interrupted build.
if [[ ! -e build/.fetched ]]; then
  mkdir -p "$_src_dir"
  fetch_sources true
  touch build/.fetched
fi
if [[ ! -e build/.patched ]]; then
  python3 "$_main_repo/utils/prune_binaries.py" --keep-build-dependencies \
      "$_src_dir" "$_main_repo/pruning.list"
  python3 "$_main_repo/utils/patches.py" apply "$_src_dir" \
      "$_main_repo/patches" "$_root_dir/patches"
  touch build/.patched
fi
if [[ ! -e build/.branded ]]; then
  python3 "$_main_repo/utils/domain_substitution.py" apply \
      -r "$_main_repo/domain_regex.list" -f "$_main_repo/domain_substitution.list" "$_src_dir"
  python3 "$_main_repo/utils/name_substitution.py" --sub -t "$_src_dir"
  python3 "$_main_repo/utils/i18n_apply.py" -t "$_src_dir"
  helium_resources
  python3 "$_main_repo/utils/helium_version.py" --tree "$_main_repo" \
      --platform-tree "$_root_dir" --chromium-tree "$_src_dir"
  touch build/.branded
fi

write_gn_args arm64 dev
sed -i '' -e 's/^symbol_level=1$/symbol_level=0/' \
    -e 's/^is_component_build=true$/is_component_build=false/' "$_out_dir/args.gn"
echo 'chrome_pgo_phase=0' >>"$_out_dir/args.gn"
gn_gen
cd "$_src_dir"
"$_siso_path" ninja -C out/Default -local_jobs="$jobs" chrome
app="$_out_dir/Helium.app"
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"
echo "Built $app"

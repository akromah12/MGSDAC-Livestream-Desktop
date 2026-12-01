#!/bin/bash
# Builds the Mac app (MGSDAC Livestream.app and a .dmg installer) on a Mac.
# First time only: installs Apple's command line tools, Rust and the Tauri build tool.
# Run from Terminal:   bash scripts/build-mac.sh
# Result:  src-tauri/target/universal-apple-darwin/release/bundle/dmg/MGSDAC Livestream_<version>_universal.dmg
#          (works on Apple Silicon and Intel Macs)
set -e
cd "$(dirname "$0")/.."

if ! xcode-select -p >/dev/null 2>&1; then
  echo "Installing Apple command line tools (a window opens; click Install, then run this script again)."
  xcode-select --install
  exit 1
fi
if ! command -v cargo >/dev/null 2>&1; then
  echo "Installing Rust..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
  source "$HOME/.cargo/env"
fi
rustup target add aarch64-apple-darwin x86_64-apple-darwin
if ! cargo tauri --version >/dev/null 2>&1; then
  echo "Installing the Tauri build tool (takes a few minutes, once)..."
  cargo install tauri-cli --version "^2" --locked
fi

cd src-tauri
cargo tauri build --target universal-apple-darwin
echo
echo "Done. Installer:"
ls -1 target/universal-apple-darwin/release/bundle/dmg/*.dmg
echo
echo "The app is not signed with an Apple Developer ID: the first time, right-click the app > Open > Open."

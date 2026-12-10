#!/bin/bash
# Installs (or updates) Learn Everything on a Mac from the newest build, without
# the "can't be opened" / "Open anyway" prompt each time.
#
#   curl -fsSL https://raw.githubusercontent.com/alexkhwa/learn-everything/claude/friendly-fermi-e5nsnq/tools/install-mac.sh | bash
#
# Why it works: macOS only asks about apps that carry the "downloaded from the
# internet" (quarantine) mark, which browsers add. Files fetched by curl don't
# get it. The app itself is signed ad hoc (free, no Apple account), which Apple
# Silicon requires. Usage: install-mac.sh [release-tag]   (default: latest)
set -euo pipefail

REPO="alexkhwa/learn-everything"
TAG="${1:-latest}"
APP="/Applications/Learn Everything.app"

[ "$(uname -s)" = "Darwin" ] || { echo "This installer is for macOS."; exit 1; }

echo "• Finding the newest Mac build ($TAG)…"
DMG_URL=$(curl -fsSL "https://api.github.com/repos/$REPO/releases/tags/$TAG" \
  | grep -o '"browser_download_url": *"[^"]*Mac[^"]*\.dmg"' | head -1 | sed 's/.*"\(https[^"]*\)"/\1/')
[ -n "$DMG_URL" ] || { echo "No Mac build found in release '$TAG'."; exit 1; }
echo "  $(basename "$DMG_URL")"

WORK=$(mktemp -d)
MNT="$WORK/mnt"
cleanup() { hdiutil detach "$MNT" -quiet 2>/dev/null || true; rm -rf "$WORK"; }
trap cleanup EXIT

echo "• Downloading…"
curl -fL --progress-bar -o "$WORK/app.dmg" "$DMG_URL"

echo "• Installing to /Applications…"
mkdir -p "$MNT"
hdiutil attach "$WORK/app.dmg" -nobrowse -readonly -mountpoint "$MNT" -quiet
SRC=$(find "$MNT" -maxdepth 1 -name "*.app" | head -1)
[ -n "$SRC" ] || { echo "The download didn't contain the app."; exit 1; }
osascript -e 'tell application "Learn Everything" to quit' >/dev/null 2>&1 || true
if [ -d "$APP" ]; then
  # Replace the old copy (no sudo needed for an app the user installed).
  mv "$APP" "$WORK/old.app"
fi
ditto "$SRC" "$APP"
# Belt and braces: make sure no quarantine mark came along.
xattr -dr com.apple.quarantine "$APP" 2>/dev/null || true

VERSION=$(defaults read "$APP/Contents/Info.plist" CFBundleShortVersionString 2>/dev/null || echo "?")
echo "✓ Learn Everything $VERSION is installed. Opening it…"
open "$APP"

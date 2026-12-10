#!/usr/bin/env bash
# Copyright (c) 2026 justttapo (apolololo). All rights reserved. See LICENSE.
set -euo pipefail

file="clean-share.js"
expected_version="1.0.0"
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source_file="$(cd -- "$script_dir/.." && pwd)/$file"

if ! command -v spicetify >/dev/null 2>&1; then
	echo "Spicetify was not found. Install it first: https://spicetify.app" >&2
	exit 1
fi
if [ ! -f "$source_file" ]; then
	echo "Could not find $file next to the tools folder. Extract the complete Clean Share archive first." >&2
	exit 1
fi

version="$(sed -n 's#^// VERSION: ##p' "$source_file" | head -n 1 | tr -d '\r')"
if [ "$version" != "$expected_version" ]; then
	echo "Refusing to install version '${version:-unknown}'. Clean Share is locked to $expected_version." >&2
	exit 1
fi

folder="$(spicetify path userdata)/Extensions"
mkdir -p "$folder"
target="$folder/$file"
if [ -f "$target" ]; then
	cp -p "$target" "$target.before-spotify-link-cleaner-$(date +%Y%m%d-%H%M%S)"
fi
install -m 644 "$source_file" "$target"
spicetify config extensions "$file"
spicetify apply || spicetify backup apply

echo "Spotify Link Cleaner $expected_version is installed. Restart Spotify if it was open."

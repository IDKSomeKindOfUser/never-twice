#!/usr/bin/env bash
# Лепит кота и собирает снимки с четырёх сторон.
set -e
cd "$(dirname "$0")/.."
S=mockups/models-preview
"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --python-exit-code 1 -P tools/build_cat.py -- mockups/shared/cat.glb "$S" 2>&1 | grep -E "CAT|Error|error|line [0-9]" || true
ffmpeg -v error -y $(for a in 000 040 085 180; do echo "-i $S/cat-$a.png"; done) -filter_complex "[0][1]hstack[a];[2][3]hstack[b];[a][b]vstack" "$S/cat-sheet.png"
ls -la mockups/shared/cat.glb

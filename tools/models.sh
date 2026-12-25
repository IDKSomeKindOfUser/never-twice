#!/usr/bin/env bash
# Собирает модели и контрольный лист со снимками.
set -e
cd "$(dirname "$0")/.."
S=mockups/models-preview
"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --python-exit-code 1 -P tools/build_models.py -- mockups/shared/models.glb "$S" 2>&1 | grep -E "TRIS|Error|error|line [0-9]" || true
ffmpeg -v error -y $(for f in hero; do for a in 000 040 085 180; do echo "-i $S/$f-$a.png"; done; done) -filter_complex "[0][1][2][3]hstack=4" "$S/sheet.png"
ls -la mockups/shared

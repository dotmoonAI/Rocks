#!/bin/bash
# The clips of the app for the page: python design/shots.py site-en site-pt, then bash site/clip.sh <moonwalk>/docs/rocks
cd "$(dirname "$0")/../design/out"
for l in en pt; do ffmpeg -loglevel error -y -framerate 25 -i site-$l/%04d.png -c:v libx264 -preset slow -crf 21 -pix_fmt yuv420p -movflags +faststart "$1/app-$l.mp4"; ffmpeg -loglevel error -y -i site-$l/0204.png -quality 82 "$1/app-$l.webp"; done; ls -la "$1" | awk '{print $5,$9}'

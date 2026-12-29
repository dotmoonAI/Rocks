#!/bin/bash
# The film for the page: bash web.sh <folder>. A smaller film, its poster and the picture that shows up when somebody shares the link.
cd "$(dirname "$0")"; O="$1"
ffmpeg -loglevel error -y -i out/rocks-film.mp4 -vf scale=1600:-2:flags=lanczos,fps=60 -c:v libx264 -preset slow -crf 24 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart "$O/film.mp4" &
ffmpeg -loglevel error -y -ss 39.2 -i out/rocks-film.mp4 -frames:v 1 -vf scale=1600:-2 -quality 82 "$O/film.webp" &
ffmpeg -loglevel error -y -ss 9.75 -i out/rocks-film.mp4 -frames:v 1 -vf "scale=1200:-2,crop=1200:630" "$O/share.png" & wait; ls -la "$O" | awk '{print $5,$9}'

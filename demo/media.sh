#!/usr/bin/env bash
# Turns the output of run.sh into docs/media: README photos, one video and a short preview.
# Usage: demo/media.sh <photos folder> <videos folder> <output folder>
set -euo pipefail
photos=$1 videos=$2 out=$3
mkdir -p "$out"
for photo in "$photos"/[01][0-9]-*.png; do
  ffmpeg -loglevel error -y -i "$photo" -vf scale=540:-2 -c:v libwebp -quality 82 "$out/$(basename "${photo%.png}").webp"
done
inputs=() parts='' names='' i=0
for clip in 1-tour 2-report 3-staff; do
  inputs+=(-i "$videos/$clip.mp4")
  # Pauses are cut to about a second.
  parts+="[$i:v]fps=30,scale=590:1280:force_original_aspect_ratio=decrease,pad=590:1280:(ow-iw)/2:(oh-ih)/2:white,setsar=1,mpdecimate=keep=36:hi=1000:lo=500:frac=0.05,setpts=N/30/TB[v$i];"
  names+="[v$i]"
  i=$((i + 1))
done
ffmpeg -loglevel error -y "${inputs[@]}" -filter_complex "$parts${names}concat=n=$i:v=1[v]" -map '[v]' -an -c:v libx264 -crf 25 -pix_fmt yuv420p -movflags +faststart "$out/demo.mp4"
ffmpeg -loglevel error -y -i "$out/demo.mp4" -vf 'setpts=PTS/5,fps=6,scale=270:-2' -loop 0 -c:v libwebp_anim -quality 55 "$out/demo.webp"

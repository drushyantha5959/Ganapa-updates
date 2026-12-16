#!/bin/sh
# Mix a voiceover over the generated sound bed, ducking the bed under speech.
# Usage: sh sound/mix_vo.sh path/to/voiceover.(wav|mp3) [vo_delay_seconds]
set -e
cd "$(dirname "$0")/.."
VO="$1"; DELAY="${2:-0}"
[ -f "$VO" ] || { echo "voiceover file not found"; exit 1; }
DUR=$(node -e "console.log(require('./timing.json').duration)")
MS=$(node -e "console.log(Math.round($DELAY*1000))")
ffmpeg -loglevel error -y -i sound/sfx-bed.wav -i "$VO" -filter_complex \
 "[1:a]aresample=48000,pan=stereo|c0=c0|c1=c0,adelay=${MS}|${MS},highpass=f=80,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,volume=1.6,apad[vo];\
  [vo]asplit[vo1][vo2];\
  [0:a][vo1]sidechaincompress=threshold=0.03:ratio=6:attack=15:release=350[bed];\
  [bed][vo2]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,atrim=0:${DUR}" \
 -ar 48000 -c:a libmp3lame -b:a 224k music.mp3
echo "music.mp3 now has the voiceover. Rebuild with: npm run preview"

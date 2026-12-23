#!/bin/bash
# 使い方: promo/mux.sh <TAG> [CRF]   フレームと書き出した音(raw.wav)から mp4 を作る
TAG=${1:-v1}; CRF=${2:-19}; T=${FRAMES:-$(node -e "console.log(require('os').tmpdir())")/gc-frames-$TAG}; D=$(cd "$(dirname "$0")" && pwd)
OUT=$D/out/griddle-clean-x-$TAG.mp4
N=$(ls $T/f*.jpg | wc -l); SEC=$(echo "scale=3; $N/30" | bc)
ffmpeg -y -loglevel error -i $T/raw.wav -t $SEC -af "loudnorm=I=-16:TP=-2:LRA=11,aresample=48000,alimiter=limit=0.8:level=false,afade=t=out:st=$(echo "$SEC-0.5"|bc):d=0.5" -ar 48000 $T/a.wav
ffmpeg -y -loglevel error -framerate 30 -i $T/f%04d.jpg -i $T/a.wav -filter_complex "[0:v]scale=1080:1920:flags=lanczos:out_range=tv:out_color_matrix=bt709,setsar=1,fps=30,format=yuv420p[v]" -map "[v]" -map 1:a -c:v libx264 -preset slow -crf $CRF -maxrate 12M -bufsize 24M -pix_fmt yuv420p -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -profile:v high -level 4.1 -c:a aac_at -b:a 192k -ac 2 -ar 48000 -bsf:v h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0 -movflags +faststart -shortest $OUT
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,pix_fmt,r_frame_rate,color_space,color_primaries,color_transfer -of compact $OUT
ffmpeg -hide_banner -i $OUT -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | tail -2
echo $OUT

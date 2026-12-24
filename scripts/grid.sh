#!/bin/sh
# previews/ の p-*.jpg を 2 列に並べる
cd "$(dirname "$0")/../previews" || exit 1
args=""; for n in "$@"; do args="$args p-$n.jpg"; done
magick montage $args -tile 2x -geometry 960x540+4+4 -quality 90 grid.jpg

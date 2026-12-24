cd "$(dirname "$0")/../previews"
for t in dusk night; do ffmpeg -loglevel error -y -pattern_type glob -i "*-$t.jpg" -vf "scale=960:-1,tile=2x5" -frames:v 1 ../.cache/sheet-$t.jpg; done

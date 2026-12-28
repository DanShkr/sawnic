#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -x node_modules/electron/dist/electron ] || [ ! -f dist/index.html ]; then
  exec npm start
fi
exec node_modules/electron/dist/electron --class=sawn-music .

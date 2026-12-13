#!/bin/sh
# Assemble the static page into _site/.
set -eu
rm -rf _site && mkdir -p _site/data
cp web/* _site/ && cp -r src _site/src && cp data/grid.json _site/data/

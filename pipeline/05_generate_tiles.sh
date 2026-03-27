#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROCESSED_DIR="${ROOT_DIR}/data/processed"
TILES_DIR="${ROOT_DIR}/data/tiles"
mkdir -p "${TILES_DIR}"

echo "Generating vector tiles with tippecanoe..."
tippecanoe \
  -o "${TILES_DIR}/msoa_constraints.mbtiles" \
  -zg \
  --drop-densest-as-needed \
  --extend-zooms-if-still-dropping \
  "${PROCESSED_DIR}/msoa_enriched.geojson"

echo "Converting MBTiles to PMTiles..."
pmtiles convert \
  "${TILES_DIR}/msoa_constraints.mbtiles" \
  "${TILES_DIR}/msoa_constraints.pmtiles"

echo "Tile generation complete: ${TILES_DIR}/msoa_constraints.pmtiles"

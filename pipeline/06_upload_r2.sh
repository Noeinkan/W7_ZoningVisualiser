#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TILES_DIR="${ROOT_DIR}/data/tiles"

if [[ -z "${R2_BUCKET_NAME:-}" ]]; then
  echo "R2_BUCKET_NAME is required."
  exit 1
fi

if [[ -z "${R2_ENDPOINT_URL:-}" ]]; then
  echo "R2_ENDPOINT_URL is required."
  exit 1
fi

if [[ -z "${AWS_ACCESS_KEY_ID:-}" || -z "${AWS_SECRET_ACCESS_KEY:-}" ]]; then
  echo "AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY are required."
  exit 1
fi

echo "Uploading PMTiles files to Cloudflare R2..."
aws s3 cp "${TILES_DIR}/msoa_constraints.pmtiles" \
  "s3://${R2_BUCKET_NAME}/tiles/msoa_constraints.pmtiles" \
  --endpoint-url "${R2_ENDPOINT_URL}" \
  --content-type "application/octet-stream"

echo "Upload complete."

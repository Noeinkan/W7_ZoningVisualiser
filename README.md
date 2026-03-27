# UK Planning Constraints x Housing Cost Visualiser

MVP web app for England that overlays planning constraints with MSOA-level housing costs and estimates a directional planning premium.

## Project layout

- `pipeline/`: offline data ingestion, spatial joins, PCI calculation, and tile helper scripts
- `web/`: Next.js + MapLibre frontend
- `.github/workflows/quarterly-refresh.yml`: scheduled refresh pipeline

## Pipeline quickstart

```bash
cd pipeline
python -m venv .venv
source .venv/bin/activate  # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
python 01_download_data.py
python 02_process_housing.py
python 03_process_constraints.py
python 04_compute_pci.py
```

Outputs:

- `pipeline/data/processed/msoa_house_prices.csv`
- `pipeline/data/processed/msoa_constraints_metrics.csv`
- `pipeline/data/processed/msoa_pci.csv`
- `pipeline/data/processed/msoa_enriched.geojson`

## Tile generation and upload

Requirements:

- `tippecanoe`
- `pmtiles` CLI
- `aws` CLI configured for Cloudflare R2

```bash
cd pipeline
bash 05_generate_tiles.sh
bash 06_upload_r2.sh
```

Set environment variables before upload:

- `R2_BUCKET_NAME`
- `R2_ENDPOINT_URL`
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`

## Frontend quickstart

```bash
cd web
npm install
npm run dev
```

Open `http://localhost:3000`.

## Notes

- The frontend currently ships with `web/public/data/msoa_pci_sample.json` sample rows so the UI can run immediately.
- Replace placeholder geometry generation in `web/src/app/page.tsx` with real MSOA GeoJSON/PMTiles once the pipeline outputs are available.

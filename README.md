# UK Planning Constraints x Housing Cost Visualiser

MVP web app for England that overlays planning constraints with MSOA-level housing costs and estimates a directional planning premium.

## Features

- **12 constraint layers** from planning.data.gov.uk: Green Belt, Conservation Areas, Listed Buildings, Flood Risk Zones, Article 4 Directions, Brownfield Land, AONB / National Landscapes, National Parks, SSSI, Scheduled Monuments, Tree Preservation Zones, World Heritage Sites
- **Choropleth map** toggling between median house price and Planning Constraint Intensity (PCI)
- **Regression-based PCI weights** — OLS on log(price) vs constraint metrics when data supports it, falling back to expert-calibrated defaults
- **"What if" calculator** — toggle off individual constraints to estimate counterfactual house prices
- **Per-constraint PCI contributions** showing each layer's impact on local prices
- **PMTiles support** — serve vector tiles via Cloudflare R2 with zero tile-server infrastructure
- **Deep linking** — share specific MSOAs and colour modes via URL hash
- **Postcode search** via postcodes.io API with automatic MSOA matching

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
- `pipeline/data/processed/regression_diagnostics.json`

### Optional: Land Registry Price Paid

The pipeline can also download the full HM Land Registry Price Paid dataset (~4GB). This is optional — the main pipeline uses ONS median summaries.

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

### PMTiles mode

To use pre-built vector tiles instead of raw GeoJSON, set the environment variable before starting the dev server:

```bash
NEXT_PUBLIC_PMTILES_URL=https://your-r2-bucket.example.com/tiles/msoa_constraints.pmtiles npm run dev
```

The map will automatically switch from GeoJSON source to PMTiles vector source.

## Data sources

| Source | Type | Coverage |
|--------|------|----------|
| ONS MSOA median house prices | Housing costs | England & Wales |
| planning.data.gov.uk | 12 constraint layers | England |
| ONS MSOA 2021 boundaries | Geography | England & Wales |
| HM Land Registry Price Paid | Transaction-level prices | England & Wales (optional) |
| postcodes.io | Postcode geocoding | UK |

## Academic basis

- **Hilber & Vermeulen (2016)** — regulatory constraints and house prices in England
- PCI weights derived via OLS regression when data supports it
- "What if" counterfactuals use per-constraint PCI decomposition

## Notes

- The frontend ships with `web/public/data/msoa_pci_sample.json` so the UI runs immediately without the pipeline
- Replace placeholder geometry generation in `web/src/app/page.tsx` with real MSOA GeoJSON or PMTiles once pipeline outputs are available
- Planning data downloads are now paginated to capture full national coverage

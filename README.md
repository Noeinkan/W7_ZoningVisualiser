# Site Design Dashboard

Planning Constraints runs at `/`. Garden Design runs at `/garden`. Both tools share one Next.js app.

## Garden Design

Garden Design supports concept planning and indicative estimation for RIBA Stages 1–2. Open `http://localhost:3000/garden` after starting the frontend.

### Generate a concept from a plot

1. Choose **Find a plot**. Select the UK or Italy. Search a UK postcode or enter latitude, longitude in either country. You can also browse the map.
2. In Italy, zoom to street level and click the plot to query [Agenzia delle Entrate cadastral data](https://www.dati.gov.it/node/view-dataset/dataset?id=8a269e6e-fd68-4d3b-88e9-a2a7d9ac6f59), licensed CC BY 4.0. Coverage excludes areas served by the autonomous cadastres of Trento and Bolzano. For UK plots and areas without live coverage, trace the outline or import a local WGS 84 GeoJSON extract. [HM Land Registry](https://use-land-property-data.service.gov.uk/datasets/inspire) and [Registers of Scotland](https://www.ros.gov.uk/open-data) provide downloadable subsets. Observe the source attribution and reuse terms when sharing imported data.
3. Review the selected parcel and its mapped building footprints. The map and building lookups use OpenStreetMap data. Trace missing buildings using **Trace building**. Imported inner rings and features tagged `building` or `kind: building` are also excluded. UK postcode queries go to [postcodes.io](https://postcodes.io/).
4. Review the footprints, confirm the exclusions, and choose **Use this site**. In the generator, choose a preset, adjust planting density or path width, and try alternatives. The isometric and plan previews and indicative cost use the same geometry. Select **Apply layout** to move to the measured editor.

The generator uses the selected site boundary and cuts exclusions out of the proposed zones. Review access, existing features and boundary evidence before relying on the concept. The isometric view uses stylised vegetation and flat terrain. The map shows street context. Licensed aerial imagery is a later milestone. Building footprints come from [OpenFreeMap](https://openfreemap.org/) vector tiles produced from OpenStreetMap. Tile footprints are approximate and may be incomplete. Set `GARDEN_OVERPASS_URL` to a compatible service to prefer its building geometry, with the tiles as fallback. PlaceMaker’s area-based recipes informed the workflow. The implementation uses independent placement and layout rules.

### Draw a measured plan manually

1. Inspect the example or select **New plan**. Draw a site by clicking the corners or apply known width and depth under **Set rectangular boundary**. With keyboard focus on the plan, use the arrow keys to move and Enter to add each corner.
2. Pick a zone type and select **Draw zone**. Zones must stay inside the site and can share edges. Use **Retained area** to reserve existing features and prevent proposed work in that footprint.
3. Select a zone on the plan or in the zone list to change its surface, move or resize it, redraw it, or include perimeter edging. Planting zones place trees and shrubs. Patio and recreation zones can place benches. Minimum spacing applies within each zone.
4. Open **Estimate** to see measured quantities, edit unit rates and set a percentage allowance. Surface items are measured in m², edging by the full perimeter of each selected zone in m and elements by count. Assess shared edging separately wherever two priced perimeters meet.

The plan and rates save in local browser storage. The flat, local metre grid snaps to 0.5 m. Each shape supports up to 100 corners and 200 m in each direction. Placement has a 0.5 m edge clearance and is capped at 750 elements per zone. Site width and depth are the overall extents along the grid axes.

The baseline rates are illustrative GBP inputs, excluding VAT. The total includes the configured allowance. Survey and price unknown access, slope, drainage, soil and services before preparing a quotation. See the [roadmap](roadmap.md) for aerial capture, design alternatives and proposal PDF milestones.

The garden editor keeps validation and measurement in `web/src/lib/garden/geometry.ts`, layout in `layout.ts`, placement in `generate.ts`, quantity take-off in `quantities.ts` and pricing in `costs.ts`. The preview components live under `web/src/components/garden/`.

Run the frontend tests with `npm test` and a production compilation with `npm run build` from `web/`.

## UK Planning Constraints x Housing Cost Visualiser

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

From the repository root, install the frontend dependencies once and start the development server.

```bash
npm --prefix web install
npm start
```

Open [Planning Constraints](http://localhost:3000/) or [Garden Design](http://localhost:3000/garden).

### PMTiles mode

To use pre-built vector tiles instead of raw GeoJSON, set the environment variable before starting the dev server:

```bash
cd web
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

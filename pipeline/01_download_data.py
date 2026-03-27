"""
Download raw data for the UK Planning Constraints x Housing Cost pipeline.

Core sources:
  - ONS MSOA boundaries (GeoJSON via ArcGIS FeatureServer)
  - ONS MSOA median house prices (XLSX)
  - NSPL postcode lookup (catalogue page - manual download)

Planning constraint layers (GeoJSON from planning.data.gov.uk entity API):
  - Green Belt, Conservation Areas, Listed Buildings,
    Flood Risk Zones, Article 4 Directions, Brownfield Land
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Dict, Iterable

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

ROOT = Path(__file__).resolve().parent
DATA_RAW = ROOT / "data" / "raw"
DATA_RAW.mkdir(parents=True, exist_ok=True)

# ArcGIS FeatureServer query that returns all MSOA polygons as GeoJSON.
# Uses the ONS Open Geography Portal hosted service.
MSOA_BOUNDARIES_URL = (
    "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/"
    "MSOA_DEC_2021_EW_BGC_V3/FeatureServer/0/query"
    "?where=1%3D1&outFields=*&outSR=4326&f=geojson&resultRecordCount=10000"
)

SOURCES: Dict[str, str] = {
    "ons_msoa_prices.xlsx": (
        "https://www.ons.gov.uk/file?uri=/peoplepopulationandcommunity/housing/"
        "datasets/medianhousepricesbymiddlelayersuperoutputarea/current/"
        "medianhousepricesbymiddlelayersuperoutputarea.xlsx"
    ),
}

PLANNING_DATA_DATASETS: Dict[str, str] = {
    "green_belt": "green-belt",
    "conservation_area": "conservation-area",
    "listed_building": "listed-building",
    "flood_risk_zone": "flood-risk-zone",
    "article_4_direction": "article-4-direction",
    "brownfield_land": "brownfield-land",
}


def _retry_session() -> requests.Session:
    retry = Retry(
        total=4,
        backoff_factor=1.0,
        status_forcelist=[429, 500, 502, 503, 504],
        allowed_methods=["GET"],
    )
    adapter = HTTPAdapter(max_retries=retry)
    session = requests.Session()
    session.mount("https://", adapter)
    session.mount("http://", adapter)
    return session


def _download(url: str, out_file: Path, *, stream: bool = False) -> None:
    print(f"  -> {out_file.name}")
    session = _retry_session()
    with session.get(url, timeout=300, stream=stream) as resp:
        resp.raise_for_status()
        if stream:
            with open(out_file, "wb") as f:
                for chunk in resp.iter_content(chunk_size=1 << 20):
                    f.write(chunk)
        else:
            out_file.write_bytes(resp.content)


def download_msoa_boundaries() -> None:
    """
    Download MSOA boundaries from ArcGIS FeatureServer in paginated batches.
    The server caps results at ~2000 per request, so we paginate.
    """
    out_file = DATA_RAW / "msoa_boundaries.geojson"
    print("Downloading MSOA boundaries (paginated)...")
    session = _retry_session()
    all_features: list = []
    offset = 0
    page_size = 2000
    while True:
        url = (
            "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/"
            "MSOA_DEC_2021_EW_BGC_V3/FeatureServer/0/query"
            f"?where=1%3D1&outFields=*&outSR=4326&f=geojson"
            f"&resultRecordCount={page_size}&resultOffset={offset}"
        )
        resp = session.get(url, timeout=120)
        resp.raise_for_status()
        data = resp.json()
        features = data.get("features", [])
        if not features:
            break
        all_features.extend(features)
        print(f"  fetched {len(all_features)} features so far...")
        if len(features) < page_size:
            break
        offset += page_size

    geojson = {"type": "FeatureCollection", "features": all_features}
    out_file.write_text(json.dumps(geojson), encoding="utf-8")
    print(f"  -> {out_file.name} ({len(all_features)} features)")


def download_core_sources() -> None:
    print("Downloading core data sources...")
    for filename, url in SOURCES.items():
        out_file = DATA_RAW / filename
        try:
            _download(url, out_file, stream=True)
        except Exception as exc:
            print(f"  FAILED {filename}: {exc}")
            raise


def _planning_dataset_url(dataset: str, limit: int = 10_000) -> str:
    return (
        f"https://www.planning.data.gov.uk/entity.geojson"
        f"?dataset={dataset}&limit={limit}"
    )


def download_planning_data(datasets: Iterable[tuple[str, str]]) -> None:
    planning_dir = DATA_RAW / "planning_data"
    planning_dir.mkdir(parents=True, exist_ok=True)
    print("Downloading planning constraint layers...")
    for short_name, slug in datasets:
        url = _planning_dataset_url(slug)
        out_file = planning_dir / f"{short_name}.geojson"
        try:
            _download(url, out_file, stream=True)
        except Exception as exc:
            print(f"  FAILED {slug}: {exc}")
            raise


def write_manifest() -> None:
    manifest = {
        "core_sources": SOURCES,
        "planning_data_datasets": PLANNING_DATA_DATASETS,
        "msoa_boundaries": "paginated ArcGIS FeatureServer query",
    }
    manifest_path = DATA_RAW / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Wrote manifest to {manifest_path}")


if __name__ == "__main__":
    download_msoa_boundaries()
    download_core_sources()
    download_planning_data(PLANNING_DATA_DATASETS.items())
    write_manifest()
    print("Download step complete.")

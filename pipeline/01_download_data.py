"""
Download raw data for the UK Planning Constraints x Housing Cost pipeline.

Core sources:
  - ONS MSOA boundaries (GeoJSON via ArcGIS FeatureServer)
  - ONS MSOA median house prices (XLSX)
  - HM Land Registry Price Paid (yearly CSV)

Planning constraint layers (GeoJSON from planning.data.gov.uk entity API):
  - Green Belt, Conservation Areas, Listed Buildings,
    Flood Risk Zones, Article 4 Directions, Brownfield Land,
    AONB / National Landscapes, National Parks, SSSI,
    Scheduled Monuments, Tree Preservation Zones, World Heritage Sites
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
    "aonb": "area-of-outstanding-natural-beauty",
    "national_park": "national-park",
    "sssi": "site-of-special-scientific-interest",
    "scheduled_monument": "scheduled-monument",
    "tree_preservation_zone": "tree-preservation-zone",
    "world_heritage_site": "world-heritage-site",
}

LAND_REGISTRY_PP_URL = (
    "http://prod.publicdata.landregistry.gov.uk.s3-website-eu-west-1.amazonaws.com/"
    "pp-complete.csv"
)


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


def download_planning_data(datasets: Iterable[tuple[str, str]]) -> None:
    """Download planning constraint layers with pagination.

    planning.data.gov.uk caps results per request, so we paginate through
    all available features for each dataset.
    """
    planning_dir = DATA_RAW / "planning_data"
    planning_dir.mkdir(parents=True, exist_ok=True)
    print("Downloading planning constraint layers (paginated)...")
    session = _retry_session()

    for short_name, slug in datasets:
        out_file = planning_dir / f"{short_name}.geojson"
        print(f"  {slug}...")
        all_features: list = []
        offset = 0
        page_size = 5000
        while True:
            url = (
                f"https://www.planning.data.gov.uk/entity.geojson"
                f"?dataset={slug}&limit={page_size}&offset={offset}"
            )
            try:
                resp = session.get(url, timeout=300)
                resp.raise_for_status()
                data = resp.json()
            except Exception as exc:
                print(f"    page fetch failed at offset {offset}: {exc}")
                break
            features = data.get("features", [])
            if not features:
                break
            all_features.extend(features)
            print(f"    fetched {len(all_features)} features...")
            if len(features) < page_size:
                break
            offset += page_size

        geojson = {"type": "FeatureCollection", "features": all_features}
        out_file.write_text(json.dumps(geojson), encoding="utf-8")
        print(f"  -> {out_file.name} ({len(all_features)} features)")


def download_land_registry(out_file: Path | None = None) -> None:
    """Download HM Land Registry Price Paid complete dataset (large ~4GB CSV).

    This is optional — the pipeline works with ONS medians alone, but Price
    Paid enables transaction-level analysis and time-series views.
    """
    if out_file is None:
        out_file = DATA_RAW / "pp-complete.csv"
    print("Downloading HM Land Registry Price Paid (this may take a while)...")
    try:
        _download(LAND_REGISTRY_PP_URL, out_file, stream=True)
    except Exception as exc:
        print(f"  FAILED Land Registry download: {exc}")
        print("  (This dataset is optional — pipeline continues without it.)")


def write_manifest() -> None:
    manifest = {
        "core_sources": SOURCES,
        "planning_data_datasets": PLANNING_DATA_DATASETS,
        "msoa_boundaries": "paginated ArcGIS FeatureServer query",
        "land_registry": LAND_REGISTRY_PP_URL,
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
    print("(Run with --land-registry to also download HM Land Registry Price Paid)")

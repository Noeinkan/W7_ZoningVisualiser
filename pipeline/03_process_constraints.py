from __future__ import annotations

from pathlib import Path
from typing import Dict, Set

import geopandas as gpd
import pandas as pd

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "data" / "raw"
PROCESSED = ROOT / "data" / "processed"
PROCESSED.mkdir(parents=True, exist_ok=True)

MSOA_FILE = RAW / "msoa_boundaries.geojson"
PLANNING_DIR = RAW / "planning_data"

CONSTRAINT_FILES: Dict[str, str] = {
    "green_belt": "green_belt.geojson",
    "conservation_area": "conservation_area.geojson",
    "listed_building": "listed_building.geojson",
    "flood_risk_zone": "flood_risk_zone.geojson",
    "article_4_direction": "article_4_direction.geojson",
    "brownfield_land": "brownfield_land.geojson",
    "aonb": "aonb.geojson",
    "national_park": "national_park.geojson",
    "sssi": "sssi.geojson",
    "scheduled_monument": "scheduled_monument.geojson",
    "tree_preservation_zone": "tree_preservation_zone.geojson",
    "world_heritage_site": "world_heritage_site.geojson",
}

POINT_COUNT_METRICS: Set[str] = {
    "listed_building",
    "article_4_direction",
    "scheduled_monument",
    "tree_preservation_zone",
}


def _get_msoa_columns(gdf: gpd.GeoDataFrame) -> tuple[str, str]:
    code_col = next((c for c in gdf.columns if "msoa" in c.lower() and "cd" in c.lower()), None)
    name_col = next((c for c in gdf.columns if "msoa" in c.lower() and "nm" in c.lower()), None)
    if not code_col:
        code_col = next((c for c in gdf.columns if "code" in c.lower()), None)
    if not name_col:
        name_col = next((c for c in gdf.columns if "name" in c.lower()), None)
    if not code_col or not name_col:
        raise ValueError("Unable to infer MSOA code/name columns.")
    return code_col, name_col


def _safe_read(path: Path) -> gpd.GeoDataFrame | None:
    if not path.exists():
        print(f"Missing file: {path}")
        return None
    try:
        return gpd.read_file(path)
    except Exception as exc:
        print(f"Failed reading {path}: {exc}")
        return None


def _is_point_layer(gdf: gpd.GeoDataFrame) -> bool:
    sample = gdf.geometry.dropna()
    if sample.empty:
        return False
    return sample.iloc[0].geom_type in ("Point", "MultiPoint")


def compute_constraint_metrics() -> pd.DataFrame:
    msoa = gpd.read_file(MSOA_FILE).to_crs(3857)
    code_col, name_col = _get_msoa_columns(msoa)
    msoa = msoa[[code_col, name_col, "geometry"]].rename(
        columns={code_col: "msoa_code", name_col: "msoa_name"}
    )
    msoa["msoa_area_m2"] = msoa.geometry.area
    msoa["msoa_area_km2"] = (msoa["msoa_area_m2"] / 1_000_000).clip(lower=0.000001)

    out = msoa[["msoa_code", "msoa_name", "msoa_area_km2"]].copy()

    for metric, filename in CONSTRAINT_FILES.items():
        layer = _safe_read(PLANNING_DIR / filename)
        if layer is None or layer.empty:
            out[f"{metric}_pct"] = 0.0
            if metric in POINT_COUNT_METRICS:
                out[f"{metric}_count"] = 0
            continue

        layer = layer.to_crs(3857)

        if _is_point_layer(layer):
            joined = gpd.sjoin(
                layer[["geometry"]],
                msoa[["msoa_code", "geometry"]],
                how="inner",
                predicate="within",
            )
            if joined.empty:
                out[f"{metric}_pct"] = 0.0
                if metric in POINT_COUNT_METRICS:
                    out[f"{metric}_count"] = 0
                continue

            out[f"{metric}_pct"] = 0.0
            if metric in POINT_COUNT_METRICS:
                counts = (
                    joined.groupby("msoa_code", as_index=False)
                    .size()
                    .rename(columns={"size": f"{metric}_count"})
                )
                out = out.merge(counts, on="msoa_code", how="left")
                out[f"{metric}_count"] = out[f"{metric}_count"].fillna(0).astype(int)
            continue

        overlay = gpd.overlay(
            msoa[["msoa_code", "msoa_area_m2", "geometry"]],
            layer[["geometry"]],
            how="intersection",
        )
        if overlay.empty:
            out[f"{metric}_pct"] = 0.0
            if metric in POINT_COUNT_METRICS:
                out[f"{metric}_count"] = 0
            continue

        overlay["intersect_area_m2"] = overlay.geometry.area
        grouped = overlay.groupby("msoa_code", as_index=False)["intersect_area_m2"].sum()
        merged = msoa[["msoa_code", "msoa_area_m2"]].merge(grouped, on="msoa_code", how="left").fillna(0)
        out[f"{metric}_pct"] = (
            (merged["intersect_area_m2"] / merged["msoa_area_m2"]) * 100
        ).clip(lower=0, upper=100)

        if metric in POINT_COUNT_METRICS:
            counts = overlay.groupby("msoa_code", as_index=False).size().rename(columns={"size": f"{metric}_count"})
            out = out.merge(counts, on="msoa_code", how="left")
            out[f"{metric}_count"] = out[f"{metric}_count"].fillna(0).astype(int)

    return out.fillna(0)


if __name__ == "__main__":
    metrics = compute_constraint_metrics()
    output_path = PROCESSED / "msoa_constraints_metrics.csv"
    metrics.to_csv(output_path, index=False)
    print(f"Wrote constraints metrics: {output_path}")

from __future__ import annotations

from pathlib import Path

import geopandas as gpd
import pandas as pd

ROOT = Path(__file__).resolve().parent
PROCESSED = ROOT / "data" / "processed"
PROCESSED.mkdir(parents=True, exist_ok=True)

# Tunable weights; Green Belt weighted highest by design.
WEIGHTS = {
    "green_belt_pct": 0.35,
    "conservation_area_pct": 0.2,
    "listed_building_density": 0.2,
    "article_4_presence": 0.1,
    "flood_risk_zone_pct": 0.1,
    "brownfield_land_pct": -0.05,
}


def min_max_scale(series: pd.Series) -> pd.Series:
    mn, mx = series.min(), series.max()
    if pd.isna(mn) or pd.isna(mx) or mn == mx:
        return pd.Series([0.0] * len(series), index=series.index)
    return (series - mn) / (mx - mn)


def compute_pci(
    constraints_file: Path,
    housing_file: Path,
    output_file: Path,
    msoa_boundaries_file: Path | None = None,
    msoa_geojson_output: Path | None = None,
) -> None:
    constraints = pd.read_csv(constraints_file)
    housing = pd.read_csv(housing_file)

    housing_summary = (
        housing.groupby(["msoa_code", "msoa_name"], as_index=False)["median_price"].median()
    )

    df = constraints.merge(housing_summary, on=["msoa_code", "msoa_name"], how="left")

    area_km2 = pd.to_numeric(
        df.get("msoa_area_km2", pd.Series([1.0] * len(df))), errors="coerce"
    ).fillna(1.0).replace(0, 1.0)
    df["listed_building_density"] = (
        pd.to_numeric(df.get("listed_building_count", 0), errors="coerce").fillna(0) / area_km2
    )
    df["article_4_presence"] = (df.get("article_4_direction_count", 0) > 0).astype(float)

    components = {}
    for metric, weight in WEIGHTS.items():
        scaled = min_max_scale(df.get(metric, pd.Series([0.0] * len(df))))
        components[metric] = scaled * weight

    df["pci_raw"] = sum(components.values())
    df["pci_score"] = (min_max_scale(df["pci_raw"]) * 100).round(1)

    # Regulatory premium range: simple calibrated heuristic for MVP.
    df["regulatory_premium_low_pct"] = (df["pci_score"] * 0.15).round(1)
    df["regulatory_premium_high_pct"] = (df["pci_score"] * 0.35).round(1)

    df["listed_buildings_density"] = df["listed_building_density"].round(2)
    df["article4_present"] = df["article_4_presence"].astype(int)
    df["flood_risk_pct"] = df.get("flood_risk_zone_pct", pd.Series([0.0] * len(df)))
    df["brownfield_pct"] = df.get("brownfield_land_pct", pd.Series([0.0] * len(df)))

    for metric in WEIGHTS:
        df[f"{metric}_component"] = (min_max_scale(df.get(metric, 0)) * 100).round(1)

    df.to_csv(output_file, index=False)
    print(f"Wrote PCI dataset: {output_file}")

    if msoa_boundaries_file and msoa_geojson_output:
        boundaries = gpd.read_file(msoa_boundaries_file)
        code_col = next(
            (c for c in boundaries.columns if "msoa" in c.lower() and "cd" in c.lower()),
            None,
        )
        if not code_col:
            code_col = next((c for c in boundaries.columns if "code" in c.lower()), None)
        if not code_col:
            raise ValueError("Unable to infer MSOA code column in boundaries file.")
        merged = boundaries.merge(df, left_on=code_col, right_on="msoa_code", how="left")
        merged.to_file(msoa_geojson_output, driver="GeoJSON")
        print(f"Wrote enriched GeoJSON: {msoa_geojson_output}")


if __name__ == "__main__":
    constraints_path = PROCESSED / "msoa_constraints_metrics.csv"
    housing_path = PROCESSED / "msoa_house_prices.csv"
    output_path = PROCESSED / "msoa_pci.csv"
    boundaries_path = ROOT / "data" / "raw" / "msoa_boundaries.geojson"
    geojson_out_path = PROCESSED / "msoa_enriched.geojson"
    compute_pci(
        constraints_path,
        housing_path,
        output_path,
        msoa_boundaries_file=boundaries_path,
        msoa_geojson_output=geojson_out_path,
    )

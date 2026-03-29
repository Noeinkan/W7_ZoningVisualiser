from __future__ import annotations

import json
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
PROCESSED = ROOT / "data" / "processed"
PROCESSED.mkdir(parents=True, exist_ok=True)

DEFAULT_WEIGHTS = {
    "green_belt_pct": 0.22,
    "conservation_area_pct": 0.10,
    "listed_building_density": 0.08,
    "article_4_presence": 0.06,
    "flood_risk_zone_pct": 0.06,
    "brownfield_land_pct": -0.04,
    "aonb_pct": 0.18,
    "national_park_pct": 0.15,
    "sssi_pct": 0.05,
    "scheduled_monument_density": 0.03,
    "tree_preservation_zone_density": 0.04,
    "world_heritage_site_pct": 0.03,
}

METRICS_FROM_COUNTS = {
    "listed_building_density": ("listed_building_count", "msoa_area_km2"),
    "scheduled_monument_density": ("scheduled_monument_count", "msoa_area_km2"),
    "tree_preservation_zone_density": ("tree_preservation_zone_count", "msoa_area_km2"),
}

BINARY_METRICS = {
    "article_4_presence": "article_4_direction_count",
}


def min_max_scale(series: pd.Series) -> pd.Series:
    mn, mx = series.min(), series.max()
    if pd.isna(mn) or pd.isna(mx) or mn == mx:
        return pd.Series([0.0] * len(series), index=series.index)
    return (series - mn) / (mx - mn)


def _derive_metrics(df: pd.DataFrame) -> pd.DataFrame:
    """Create density and binary metrics from raw count columns."""
    area = pd.to_numeric(
        df.get("msoa_area_km2", pd.Series([1.0] * len(df))), errors="coerce"
    ).fillna(1.0).replace(0, 1.0)

    for derived, (count_col, area_col) in METRICS_FROM_COUNTS.items():
        raw_count = pd.to_numeric(df.get(count_col, 0), errors="coerce").fillna(0)
        df[derived] = raw_count / area

    for derived, count_col in BINARY_METRICS.items():
        df[derived] = (pd.to_numeric(df.get(count_col, 0), errors="coerce").fillna(0) > 0).astype(float)

    return df


def estimate_weights_ols(
    df: pd.DataFrame, metrics: list[str], min_obs: int = 200
) -> tuple[dict[str, float], dict] | None:
    """Regress log(median_price) on constraint metrics to derive empirical weights.

    Returns (weights_dict, diagnostics_dict) or None if regression is infeasible.
    Weights are normalised absolute standardised coefficients, preserving sign.
    """
    valid = df.dropna(subset=["median_price"])
    valid = valid[valid["median_price"] > 0]
    available = [m for m in metrics if m in valid.columns]
    if len(valid) < min_obs or len(available) < 3:
        return None

    y = np.log(valid["median_price"].values)
    X = np.column_stack([valid[m].fillna(0).values for m in available])

    X_std = X.std(axis=0)
    X_std[X_std == 0] = 1
    X_mean = X.mean(axis=0)
    X_norm = (X - X_mean) / X_std
    X_design = np.column_stack([np.ones(len(X_norm)), X_norm])

    try:
        coeffs, residuals, rank, _ = np.linalg.lstsq(X_design, y, rcond=None)
    except np.linalg.LinAlgError:
        return None

    beta = coeffs[1:]
    y_hat = X_design @ coeffs
    ss_res = np.sum((y - y_hat) ** 2)
    ss_tot = np.sum((y - y.mean()) ** 2)
    r_squared = 1 - ss_res / ss_tot if ss_tot > 0 else 0.0

    abs_sum = sum(abs(b) for b in beta)
    if abs_sum == 0:
        return None

    weights = {}
    raw_coeffs = {}
    for metric, b, std in zip(available, beta, X_std):
        sign = 1 if b >= 0 else -1
        weights[metric] = float(sign * abs(b) / abs_sum)
        raw_coeffs[metric] = float(b / std) if std > 0 else 0.0

    diagnostics = {
        "r_squared": round(r_squared, 4),
        "n_obs": len(valid),
        "n_metrics": len(available),
        "raw_coefficients": raw_coeffs,
        "method": "OLS on log(median_price)",
    }

    return weights, diagnostics


def compute_pci(
    constraints_file: Path,
    housing_file: Path,
    output_file: Path,
    msoa_boundaries_file: Path | None = None,
    msoa_geojson_output: Path | None = None,
    regression_output: Path | None = None,
) -> None:
    constraints = pd.read_csv(constraints_file)
    housing = pd.read_csv(housing_file)

    housing_summary = (
        housing.groupby(["msoa_code", "msoa_name"], as_index=False)["median_price"].median()
    )

    df = constraints.merge(housing_summary, on=["msoa_code", "msoa_name"], how="left")
    df = _derive_metrics(df)

    metrics = list(DEFAULT_WEIGHTS.keys())
    ols_result = estimate_weights_ols(df, metrics)

    if ols_result is not None:
        weights, diagnostics = ols_result
        diagnostics["source"] = "OLS regression"
        for m in metrics:
            if m not in weights:
                weights[m] = DEFAULT_WEIGHTS.get(m, 0.0)
        print(f"  Using OLS-derived weights (R²={diagnostics['r_squared']:.4f}, n={diagnostics['n_obs']})")
    else:
        weights = dict(DEFAULT_WEIGHTS)
        diagnostics = {"source": "manual defaults (insufficient data for OLS)"}
        print("  Using default manual weights (not enough data for OLS)")

    if regression_output:
        diagnostics["weights_used"] = weights
        regression_output.write_text(json.dumps(diagnostics, indent=2), encoding="utf-8")
        print(f"  Wrote regression diagnostics: {regression_output}")

    components = {}
    for metric, weight in weights.items():
        raw = df.get(metric, pd.Series([0.0] * len(df)))
        scaled = min_max_scale(pd.to_numeric(raw, errors="coerce").fillna(0))
        components[metric] = scaled * weight

    df["pci_raw"] = sum(components.values())
    df["pci_score"] = (min_max_scale(df["pci_raw"]) * 100).round(1)

    df["regulatory_premium_low_pct"] = (df["pci_score"] * 0.15).round(1)
    df["regulatory_premium_high_pct"] = (df["pci_score"] * 0.35).round(1)

    # Per-constraint PCI contributions (for what-if calculator in frontend)
    pci_raw_safe = df["pci_raw"].replace(0, np.nan)
    for metric, weight in weights.items():
        raw = df.get(metric, pd.Series([0.0] * len(df)))
        scaled = min_max_scale(pd.to_numeric(raw, errors="coerce").fillna(0))
        contribution = scaled * weight
        share = (contribution / pci_raw_safe).fillna(0)
        df[f"{metric}_pci_contrib"] = (share * df["pci_score"]).round(1)

    # Alias columns for frontend compatibility
    df["listed_buildings_density"] = df.get("listed_building_density", pd.Series([0.0] * len(df))).round(2)
    df["article4_present"] = df.get("article_4_presence", pd.Series([0.0] * len(df))).astype(int)
    df["flood_risk_pct"] = df.get("flood_risk_zone_pct", pd.Series([0.0] * len(df)))
    df["brownfield_pct"] = df.get("brownfield_land_pct", pd.Series([0.0] * len(df)))
    df["scheduled_monuments_density"] = df.get("scheduled_monument_density", pd.Series([0.0] * len(df))).round(2)
    df["tpo_density"] = df.get("tree_preservation_zone_density", pd.Series([0.0] * len(df))).round(2)

    for metric in weights:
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
    regression_out_path = PROCESSED / "regression_diagnostics.json"
    compute_pci(
        constraints_path,
        housing_path,
        output_path,
        msoa_boundaries_file=boundaries_path,
        msoa_geojson_output=geojson_out_path,
        regression_output=regression_out_path,
    )

from __future__ import annotations

import csv
import importlib.util
import json
from pathlib import Path

import numpy as np
import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
MODULE_PATH = ROOT / "04_compute_pci.py"
SPEC = importlib.util.spec_from_file_location("compute_pci_module", MODULE_PATH)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)

min_max_scale = MODULE.min_max_scale
compute_pci = MODULE.compute_pci
estimate_weights_ols = MODULE.estimate_weights_ols


def test_min_max_scale_constant_series_returns_zeroes() -> None:
    series = pd.Series([5, 5, 5], dtype=float)
    scaled = min_max_scale(series)
    assert scaled.tolist() == [0.0, 0.0, 0.0]


def test_min_max_scale_normal_range() -> None:
    series = pd.Series([0, 50, 100], dtype=float)
    scaled = min_max_scale(series)
    assert scaled.tolist() == [0.0, 0.5, 1.0]


def _make_test_csvs(tmp_path: Path) -> tuple[Path, Path]:
    constraints_path = tmp_path / "constraints.csv"
    housing_path = tmp_path / "housing.csv"

    constraints_path.write_text(
        "\n".join([
            (
                "msoa_code,msoa_name,msoa_area_km2,"
                "green_belt_pct,conservation_area_pct,"
                "listed_building_count,article_4_direction_count,"
                "flood_risk_zone_pct,brownfield_land_pct,"
                "aonb_pct,national_park_pct,sssi_pct,"
                "scheduled_monument_count,tree_preservation_zone_count,"
                "world_heritage_site_pct"
            ),
            "E001,Area 1,2,10,5,4,1,2,3,15,0,1,2,3,0",
            "E002,Area 2,1,20,10,1,0,8,12,0,50,0,0,0,5",
        ]),
        encoding="utf-8",
    )
    housing_path.write_text(
        "\n".join([
            "msoa_code,msoa_name,median_price",
            "E001,Area 1,300000",
            "E002,Area 2,250000",
        ]),
        encoding="utf-8",
    )
    return constraints_path, housing_path


def test_compute_pci_writes_expected_alias_columns(tmp_path: Path) -> None:
    constraints_path, housing_path = _make_test_csvs(tmp_path)
    out_path = tmp_path / "pci.csv"

    compute_pci(constraints_path, housing_path, out_path)

    with out_path.open("r", encoding="utf-8", newline="") as fh:
        rows = list(csv.DictReader(fh))

    assert len(rows) == 2
    first = rows[0]
    assert "listed_buildings_density" in first
    assert "article4_present" in first
    assert "flood_risk_pct" in first
    assert "brownfield_pct" in first
    assert "aonb_pct" in first
    assert "national_park_pct" in first
    assert "scheduled_monuments_density" in first
    assert "tpo_density" in first
    assert float(first["listed_buildings_density"]) == 2.0


def test_compute_pci_writes_pci_contributions(tmp_path: Path) -> None:
    constraints_path, housing_path = _make_test_csvs(tmp_path)
    out_path = tmp_path / "pci.csv"

    compute_pci(constraints_path, housing_path, out_path)

    with out_path.open("r", encoding="utf-8", newline="") as fh:
        rows = list(csv.DictReader(fh))

    first = rows[0]
    assert "green_belt_pct_pci_contrib" in first
    assert "aonb_pct_pci_contrib" in first
    contrib_sum = sum(
        float(first.get(f"{m}_pci_contrib", 0))
        for m in [
            "green_belt_pct", "conservation_area_pct", "listed_building_density",
            "article_4_presence", "flood_risk_zone_pct", "brownfield_land_pct",
            "aonb_pct", "national_park_pct", "sssi_pct",
            "scheduled_monument_density", "tree_preservation_zone_density",
            "world_heritage_site_pct",
        ]
    )
    pci_score = float(first["pci_score"])
    assert abs(contrib_sum - pci_score) < 1.0


def test_compute_pci_writes_regression_diagnostics(tmp_path: Path) -> None:
    constraints_path, housing_path = _make_test_csvs(tmp_path)
    out_path = tmp_path / "pci.csv"
    regression_path = tmp_path / "diagnostics.json"

    compute_pci(constraints_path, housing_path, out_path, regression_output=regression_path)

    assert regression_path.exists()
    diag = json.loads(regression_path.read_text(encoding="utf-8"))
    assert "source" in diag
    assert "weights_used" in diag


def test_estimate_weights_ols_needs_enough_data() -> None:
    df = pd.DataFrame({
        "median_price": [300000, 250000],
        "green_belt_pct": [10, 20],
    })
    result = estimate_weights_ols(df, ["green_belt_pct"], min_obs=5)
    assert result is None

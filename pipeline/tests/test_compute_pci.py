from __future__ import annotations

import csv
import importlib.util
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
MODULE_PATH = ROOT / "04_compute_pci.py"
SPEC = importlib.util.spec_from_file_location("compute_pci_module", MODULE_PATH)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)

min_max_scale = MODULE.min_max_scale
compute_pci = MODULE.compute_pci


def test_min_max_scale_constant_series_returns_zeroes() -> None:
    series = pd.Series([5, 5, 5], dtype=float)
    scaled = min_max_scale(series)
    assert scaled.tolist() == [0.0, 0.0, 0.0]


def test_compute_pci_writes_expected_alias_columns(tmp_path: Path) -> None:
    constraints_path = tmp_path / "constraints.csv"
    housing_path = tmp_path / "housing.csv"
    out_path = tmp_path / "pci.csv"

    constraints_path.write_text(
        "\n".join(
            [
                "msoa_code,msoa_name,msoa_area_km2,green_belt_pct,conservation_area_pct,listed_building_count,article_4_direction_count,flood_risk_zone_pct,brownfield_land_pct",
                "E001,Area 1,2,10,5,4,1,2,3",
                "E002,Area 2,1,20,10,1,0,8,12",
            ]
        ),
        encoding="utf-8",
    )
    housing_path.write_text(
        "\n".join(
            [
                "msoa_code,msoa_name,median_price",
                "E001,Area 1,300000",
                "E002,Area 2,250000",
            ]
        ),
        encoding="utf-8",
    )

    compute_pci(constraints_path, housing_path, out_path)

    with out_path.open("r", encoding="utf-8", newline="") as fh:
        rows = list(csv.DictReader(fh))

    assert len(rows) == 2
    first = rows[0]
    assert "listed_buildings_density" in first
    assert "article4_present" in first
    assert "flood_risk_pct" in first
    assert "brownfield_pct" in first
    assert float(first["listed_buildings_density"]) == 2.0

from __future__ import annotations

from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "data" / "raw"
PROCESSED = ROOT / "data" / "processed"
PROCESSED.mkdir(parents=True, exist_ok=True)


def process_ons_msoa_prices(input_file: Path, output_file: Path) -> None:
    df = pd.read_excel(input_file)

    # ONS sheets/column names can change; this normalizes expected fields.
    rename_map = {}
    for col in df.columns:
        lower = str(col).strip().lower()
        if "msoa" in lower and "code" in lower:
            rename_map[col] = "msoa_code"
        elif "msoa" in lower and ("name" in lower or "area" in lower):
            rename_map[col] = "msoa_name"
        elif "median" in lower and "price" in lower:
            rename_map[col] = "median_price"
        elif "property type" in lower:
            rename_map[col] = "property_type"
        elif "period" in lower or "year ending" in lower:
            rename_map[col] = "period"

    df = df.rename(columns=rename_map)
    required = [c for c in ["msoa_code", "msoa_name", "median_price"] if c in df.columns]
    if len(required) < 3:
        raise ValueError(
            "Could not detect required ONS columns; inspect source and update mapping."
        )

    cols = ["msoa_code", "msoa_name", "median_price"]
    if "property_type" in df.columns:
        cols.append("property_type")
    if "period" in df.columns:
        cols.append("period")

    out = df[cols].copy()
    out["median_price"] = pd.to_numeric(out["median_price"], errors="coerce")
    out = out.dropna(subset=["msoa_code", "median_price"])
    out.to_csv(output_file, index=False)
    print(f"Wrote housing dataset: {output_file}")


if __name__ == "__main__":
    input_path = RAW / "ons_msoa_prices.xlsx"
    output_path = PROCESSED / "msoa_house_prices.csv"
    process_ons_msoa_prices(input_path, output_path)

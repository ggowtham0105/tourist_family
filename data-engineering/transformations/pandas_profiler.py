"""Optional Pandas-based dataset profiling and CSV export for ETL auditing."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List


def profile_destinations_with_pandas(records: List[Dict[str, Any]], output_csv: Path | None = None) -> Dict[str, Any]:
    """Build deterministic dataset quality metrics using Pandas DataFrames."""
    import pandas as pd  # Lazy import to avoid startup overhead on light API calls

    df = pd.DataFrame(records)
    if df.empty:
        return {"total_records": 0, "states_covered": 0, "missing_coords": 0}

    summary = {
        "total_records": int(len(df)),
        "states_covered": int(df["state_code"].nunique()),
        "categories_covered": int(df["category_slug"].nunique()),
        "missing_coords": int(df["latitude"].isna().sum()),
        "by_budget_tier": df["budget_tier"].value_counts().to_dict(),
        "by_category": df["category_slug"].value_counts().to_dict(),
    }
    if output_csv is not None:
        output_csv.parent.mkdir(parents=True, exist_ok=True)
        export_cols = [c for c in ["state_code", "district_name", "name", "slug", "category_slug", "budget_tier", "latitude", "longitude", "popularity_score"] if c in df.columns]
        df[export_cols].to_csv(output_csv, index=False, encoding="utf-8")
    return summary


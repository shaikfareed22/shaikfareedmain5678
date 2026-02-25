"""Core bill comparison logic."""

from __future__ import annotations

from typing import Any, Dict, List

DISCLAIMER = (
    "⚠️ DISCLAIMER: This tool provides informational insights only. "
    "It is NOT legal, medical, or financial advice."
)


def _build_item_message(item: str, billed: float, expected: float, difference: float) -> str:
    if expected <= 0:
        return f"No benchmark found for {item}; please verify manually."
    if difference <= 0:
        return "Within expected range."
    return f"May be higher than usual (₹{difference:.2f} more)."


def analyze_bill(items: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Compare billed amounts with expected prices and build API response payload."""
    items_analysis: List[Dict[str, Any]] = []
    possible_savings = 0.0
    total_billed = 0.0

    for row in items:
        billed = float(row.get("amount", 0) or 0)
        expected = float(row.get("expected_price", 0) or 0)
        item = str(row.get("item", "Unknown Item"))

        # keep totals only for actual line items
        total_billed += billed

        difference = max(0.0, billed - expected) if expected > 0 else 0.0
        possible_savings += difference

        confidence = str(row.get("confidence", "LOW")).upper()
        if confidence not in {"LOW", "MEDIUM", "HIGH"}:
            confidence = "LOW"

        items_analysis.append(
            {
                "item": item,
                "billed": round(billed, 2),
                "expected": round(expected, 2),
                "difference": round(difference, 2),
                "confidence": confidence,
                "message": _build_item_message(item, billed, expected, difference),
            }
        )

    if possible_savings <= 0:
        verdict = "GREEN"
    elif possible_savings <= 500:
        verdict = "YELLOW"
    else:
        verdict = "RED"

    return {
        "verdict": verdict,
        "possible_savings": round(possible_savings, 2),
        "total_billed": round(total_billed, 2),
        "items_analysis": items_analysis,
        "disclaimer": DISCLAIMER,
    }

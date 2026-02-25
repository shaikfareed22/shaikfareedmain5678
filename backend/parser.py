"""Parser module for bill OCR lines."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Dict, List

SKIP_PREFIXES = (
    "hospital",
    "patient",
    "date",
    "services",
    "total",
)


def load_price_reference() -> List[Dict[str, Any]]:
    """Load benchmark prices from local JSON files."""
    base_dir = Path(__file__).resolve().parent
    candidates = [base_dir / "price_reference.json", base_dir / "nppa_data.json"]

    for source in candidates:
        if not source.exists():
            continue
        try:
            data = json.loads(source.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                records = data.get("price_reference", [])
            else:
                records = data

            normalized: List[Dict[str, Any]] = []
            for row in records:
                if not isinstance(row, dict):
                    continue
                name = str(row.get("item") or row.get("name") or "").strip()
                price = row.get("price") or row.get("expected_price")
                if not name or price is None:
                    continue
                normalized.append({"item": name, "price": float(price)})
            if normalized:
                return normalized
        except Exception:
            continue

    return []


def clean_text_line(line: str) -> str:
    line = " ".join(line.split())
    line = re.sub(r"[®™©]", "", line)
    return re.sub(r"\s+", " ", line).strip()


def extract_amount(text: str) -> float:
    text = re.sub(r"[₹$]", "", text)
    matches = re.findall(r"\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?", text)
    if not matches:
        return 0.0
    value = matches[-1].replace(",", "")
    try:
        return float(value)
    except ValueError:
        return 0.0


def _normalize_for_match(value: str) -> str:
    value = value.lower()
    value = re.sub(r"[^a-z0-9 ]+", " ", value)
    return " ".join(value.split())


def find_reference_price(item_name: str, reference_prices: List[Dict[str, Any]]) -> float:
    item_norm = _normalize_for_match(item_name)

    for ref in reference_prices:
        ref_norm = _normalize_for_match(str(ref.get("item", "")))
        if ref_norm and ref_norm in item_norm:
            return float(ref.get("price", 0.0))

    item_words = set(item_norm.split())
    best_price = 0.0
    best_overlap = 0
    for ref in reference_prices:
        ref_words = set(_normalize_for_match(str(ref.get("item", ""))).split())
        overlap = len(item_words & ref_words)
        if overlap > best_overlap:
            best_overlap = overlap
            best_price = float(ref.get("price", 0.0))

    return best_price if best_overlap > 0 else 0.0


def determine_confidence(billed_amount: float, expected_price: float) -> str:
    if expected_price <= 0:
        return "LOW"
    diff_pct = ((billed_amount - expected_price) / expected_price) * 100
    if diff_pct > 50:
        return "HIGH"
    if diff_pct > 20:
        return "MEDIUM"
    return "LOW"


def parse_bill(ocr_lines: List[str]) -> List[Dict[str, Any]]:
    if not ocr_lines:
        return []

    references = load_price_reference()
    parsed_items: List[Dict[str, Any]] = []

    for line in ocr_lines:
        cleaned = clean_text_line(line)
        if not cleaned or len(cleaned) < 3 or not re.search(r"\d", cleaned):
            continue

        lower = cleaned.lower()
        if lower.startswith(SKIP_PREFIXES):
            continue

        amount = extract_amount(cleaned)
        if amount <= 0:
            continue

        item_name = re.sub(r"\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?", "", cleaned)
        item_name = re.sub(r"[₹$:\-]", " ", item_name)
        item_name = " ".join(item_name.split())
        if len(item_name) < 2:
            continue

        expected_price = find_reference_price(item_name, references)
        confidence = determine_confidence(amount, expected_price)

        parsed_items.append(
            {
                "item": item_name,
                "amount": amount,
                "expected_price": expected_price,
                "confidence": confidence,
            }
        )

    return parsed_items

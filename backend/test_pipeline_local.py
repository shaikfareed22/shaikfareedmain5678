"""Local no-dependency smoke test for parser+analyzer pipeline."""

from parser import parse_bill
from analyzer import analyze_bill


def test_attached_bill_like_input() -> None:
    ocr_lines = [
        "HOSPITAL BILLING STATEMENT",
        "Patient John Doe",
        "Date: 2024-01-15",
        "Services:",
        "CT Scan- $2,500.00",
        "Doctor Visit- $500.00",
        "Lab Work - $150.00",
        "Total: $3,150.00",
    ]

    parsed = parse_bill(ocr_lines)
    assert len(parsed) == 3

    result = analyze_bill(parsed)
    assert result["total_billed"] == 3150.0
    assert result["possible_savings"] == 850.0
    assert result["verdict"] == "RED"
    assert len(result["items_analysis"]) == 3


if __name__ == "__main__":
    test_attached_bill_like_input()
    print("ok")

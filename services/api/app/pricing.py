"""What a framed piece costs. The ONE place prices are worked out; the phone only shows what this says.

Money is Decimal (not float) so a price can never be off by a stray fraction, and each line is rounded
to the nearest N100 (halves go up) before they are added, so the lines on screen always add up to the total.
Rates come from the database (price_settings, frame_styles, frame_colours), so the workshop's real figures
change a table row, not this code.
"""

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal


@dataclass(frozen=True)
class Rates:
    print_per_m2: Decimal
    mat_per_m2: Decimal
    glass_per_m2: Decimal
    depth3d_per_m2: Decimal
    mat_cm: Decimal
    rabbet_cm: Decimal  # how much smaller the frame opening is than the glass, in total (carried over from the first sample rules)
    ready_in_days: int | None


@dataclass(frozen=True)
class Style:
    key: str
    label: str
    width_cm: Decimal
    price_per_metre: Decimal


@dataclass(frozen=True)
class Colour:
    key: str
    label: str
    price_multiplier: Decimal


@dataclass(frozen=True)
class QuoteResult:
    print_cm: tuple[int, int]
    with_frame_cm: tuple[float, float]
    lines: list[tuple[str, int]]
    total: int
    ready_in_days: int | None


_M2 = Decimal(10000)  # square centimetres in a square metre


def _naira(amount: Decimal) -> int:
    """Round to the nearest N100, halves up."""
    return int((amount / 100).quantize(Decimal(1), rounding=ROUND_HALF_UP)) * 100


def quote(rates: Rates, style: Style, colour: Colour, size_cm: tuple[int, int], depth3d: bool) -> QuoteResult:
    pw, ph = Decimal(size_cm[0]), Decimal(size_cm[1])
    glass_w, glass_h = pw + 2 * rates.mat_cm, ph + 2 * rates.mat_cm  # the mat adds a border around the print
    outer_w = (glass_w - rates.rabbet_cm + 2 * style.width_cm) / 100  # metres, moulding included
    outer_h = (glass_h - rates.rabbet_cm + 2 * style.width_cm) / 100

    lines = [
        ("Print", _naira(pw * ph / _M2 * rates.print_per_m2)),
        ("Mat", _naira(glass_w * glass_h / _M2 * rates.mat_per_m2)),
        ("Frame", _naira(2 * (outer_w + outer_h) * style.price_per_metre * colour.price_multiplier)),
        ("Glass", _naira(glass_w * glass_h / _M2 * rates.glass_per_m2)),
    ]
    if depth3d:
        lines.append(("3D depth", _naira(pw * ph / _M2 * rates.depth3d_per_m2)))

    def cm1(metres: Decimal) -> float:
        return float((metres * 100).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))

    return QuoteResult(
        print_cm=(size_cm[0], size_cm[1]),
        with_frame_cm=(cm1(outer_w), cm1(outer_h)),
        lines=lines,
        total=sum(amount for _, amount in lines),
        ready_in_days=rates.ready_in_days,
    )

"""What a picture costs. The ONE place prices are worked out; the phone only shows what this says.

Dwayne sets every price in the Atelier. The one thing worked out is a size a buyer types themselves, from the price per
square foot he sets (custom_price below).

* A price belongs to a size (in inches) and to a list: pictures that already have their frame ("framed"), pictures the
  app frames ("unframed") and a print with no frame at all ("plain").
* For one picture the price of a size is the first that exists of: the picture's own price, its category's price,
  the starting price for that size. No price at all means that size is not for sale.
* An unframed picture adds the price of the frame style at that size and of the frame colour. A framed one never does.
* 3D view costs nothing: every artwork has it.

Money is whole naira (int), so a price can never be off by a stray fraction.
"""

from dataclasses import dataclass, field, replace
from decimal import ROUND_CEILING, Decimal

PLAIN = "plain"  # the third price list. The other two are True (framed picture) and False (picture the app frames).
Kind = bool | str


@dataclass(frozen=True)
class SizeOption:
    id: str
    ratio: tuple[int, int]
    width_in: float
    height_in: float
    is_default: bool = False
    published: bool = True
    position: int = 0

    @property
    def inches(self) -> tuple[float, float]:
        return (self.width_in, self.height_in)

    @property
    def label(self) -> str:
        return size_label(self.width_in, self.height_in)

    def turned(self, art: tuple[int, int]) -> "SizeOption":
        """The same size the way round that suits this art: lying down for a wide picture, standing for a tall one.
        Square art takes the size as listed."""
        short, long = sorted((self.width_in, self.height_in))
        if art[0] > art[1]:
            return replace(self, width_in=long, height_in=short)
        if art[0] < art[1]:
            return replace(self, width_in=short, height_in=long)
        return self


def size_label(width_in: float, height_in: float) -> str:
    return f"{_n(width_in)} × {_n(height_in)} in"


def custom_price(width_in: float, height_in: float, per_sqft: int, smallest: int | None) -> int:
    """A size the buyer typed: its square feet times the price per square foot, rounded UP to the next 100 naira,
    never below the smallest price."""
    hundreds = Decimal(str(width_in)) * Decimal(str(height_in)) * per_sqft / Decimal(14400)
    return max(int(hundreds.to_integral_value(rounding=ROUND_CEILING)) * 100, smallest or 0)


def _n(x: float) -> str:
    return str(int(x)) if float(x).is_integer() else str(x)


@dataclass(frozen=True)
class PriceList:
    """Every price row. Keys are (list, size_id) with None / a category id / an artwork id as the scope."""

    starting: dict[tuple[Kind, str], int] = field(default_factory=dict)
    by_category: dict[tuple[Kind, str, str], int] = field(default_factory=dict)
    by_artwork: dict[tuple[Kind, str, str], int] = field(default_factory=dict)
    style_extra: dict[tuple[str, str], int] = field(default_factory=dict)  # (style key, size id) -> naira
    colour_extra: dict[str, int] = field(default_factory=dict)  # colour key -> naira

    def base(self, framed: Kind, size_id: str, category_id: str, artwork_id: str) -> int | None:
        """The price of the picture at this size: its own, then its category's, then the starting price."""
        for found in (self.by_artwork.get((framed, size_id, artwork_id)), self.by_category.get((framed, size_id, category_id)),
                      self.starting.get((framed, size_id))):
            if found is not None:
                return found
        return None

    def source(self, framed: Kind, size_id: str, category_id: str, artwork_id: str) -> str | None:
        """Where `base` came from: "picture", "category", "starting" or None (not for sale)."""
        if (framed, size_id, artwork_id) in self.by_artwork:
            return "picture"
        if (framed, size_id, category_id) in self.by_category:
            return "category"
        if (framed, size_id) in self.starting:
            return "starting"
        return None

    def total(self, framed: Kind, size_id: str, category_id: str, artwork_id: str, style: str | None, colour: str | None) -> tuple[int, list[tuple[str, int]]] | None:
        """(total, lines) for one choice, or None when the size is not for sale. Frame extras apply to pictures the app frames only."""
        base = self.base(framed, size_id, category_id, artwork_id)
        if base is None:
            return None
        lines = [("Picture", base)]
        if framed is False:
            if style is not None:
                lines.append(("Frame style", self.style_extra.get((style, size_id), 0)))
            if colour is not None:
                lines.append(("Frame colour", self.colour_extra.get(colour, 0)))
        lines = [lines[0], *[(label, amount) for label, amount in lines[1:] if amount]]  # an extra of nothing is not a line
        return sum(a for _, a in lines), lines

    def cheapest(self, framed: Kind, size_id: str, category_id: str, artwork_id: str, styles: list[str], colours: list[str]) -> int | None:
        """The least this size can cost: its price plus the cheapest style and colour (only for a picture the app frames)."""
        base = self.base(framed, size_id, category_id, artwork_id)
        if base is None:
            return None
        if framed is not False:
            return base
        style = min((self.style_extra.get((s, size_id), 0) for s in styles), default=0)
        colour = min((self.colour_extra.get(c, 0) for c in colours), default=0)
        return base + style + colour


def sizes_for_sale(sizes: list[SizeOption], prices: PriceList, framed: Kind, category_id: str, artwork_id: str) -> list[SizeOption]:
    """The published sizes that have a price for this picture in this list, smallest first."""
    return [s for s in sorted(sizes, key=lambda s: (s.width_in, s.height_in)) if s.published and prices.base(framed, s.id, category_id, artwork_id) is not None]

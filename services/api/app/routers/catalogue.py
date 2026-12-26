"""Public store endpoints. Anyone may browse the shelf; buying (later) requires sign-in."""

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import Field, model_validator

from app import catalogue, cutout, events, feed, furniture, media, orders, paystack
from app.catalogue import Artwork, Camel, CheckoutQuote, Example, Frames, Quote, ShippingArea

router = APIRouter(prefix="/v1", tags=["catalogue"])

Limit = Query(50, ge=1, le=100)
Offset = Query(0, ge=0)


def _next(response: Response, next_offset: int | None) -> None:
    """Where the next page starts, in a header, so the phone keeps asking until there is none. Absent on the last page."""
    if next_offset is not None:
        response.headers["X-Next-Offset"] = str(next_offset)


class QuoteRequest(Camel):
    artwork_id: str
    size_index: int = Field(0, ge=0)
    colour: str = ""
    style: str = ""
    no_frame: bool = False
    width_in: float | None = Field(None, gt=0, le=1000)
    height_in: float | None = Field(None, gt=0, le=1000)


class CheckoutItem(Camel):
    """One line of a cart: a piece of art (with its size and frame) or a piece of furniture (with its colour). Never a price."""

    artwork_id: str = ""
    furniture_id: str = ""
    size_index: int = Field(0, ge=0)
    colour: str = Field("", max_length=40)
    style: str = Field("", max_length=40)
    qty: int = Field(ge=1, le=99)
    no_frame: bool = False
    width_in: float | None = Field(None, gt=0, le=1000)
    height_in: float | None = Field(None, gt=0, le=1000)

    @model_validator(mode="after")
    def _one_kind(self):
        if bool(self.artwork_id) == bool(self.furniture_id):
            raise ValueError("a line is either art or furniture")
        return self


class CheckoutRequest(Camel):
    items: list[CheckoutItem] = Field(min_length=1, max_length=50)
    state: str | None = Field(None, max_length=40)


def to_cart(items: list[CheckoutItem]) -> list[catalogue.CartItem]:
    return [catalogue.CartItem(i.artwork_id, i.size_index, i.style, i.colour, i.qty, i.furniture_id, i.no_frame, i.width_in, i.height_in) for i in items]


@router.get("/categories")
def categories() -> list[str]:
    return catalogue.list_categories()


@router.get("/artworks", response_model_exclude_none=True)
def artworks(response: Response, category: str | None = Query(None, max_length=60), limit: int = Limit, offset: int = Offset) -> list[Artwork]:
    items, next_offset = catalogue.page_artworks(category, limit, offset)
    _next(response, next_offset)
    return items


# Declared before /artworks/{id}, or "search" would be taken for an id.
@router.get("/artworks/search", response_model_exclude_none=True)
def search(response: Response, q: str = Query("", max_length=100), limit: int = Limit, offset: int = Offset) -> list[Artwork]:
    items, next_offset = catalogue.page_search(q, limit, offset)
    _next(response, next_offset)
    return items


@router.get("/artworks/{artwork_id}", response_model_exclude_none=True)
def artwork(artwork_id: str) -> Artwork:
    found = catalogue.get_artwork(artwork_id)
    if not found:
        raise HTTPException(status_code=404, detail="Artwork not found")
    found.pictures = media.pictures_for(found.id) or None  # the product page's extra pictures (not sent in lists)
    found.video_id = media.video_id_for(found.id)
    return found


@router.get("/artworks/{artwork_id}/cutout")
def artwork_cutout(artwork_id: str) -> Response:
    """A framed picture with its white surround and shadow made see-through, for the 3D view to turn. 404 when there is nothing to cut (not a framed picture,
    or a photo the cut does not suit): the app then uses the plain photo."""
    found = catalogue.get_artwork(artwork_id)
    if not found or not found.framed or not found.image_url:
        raise HTTPException(status_code=404, detail="No cut-out for this picture")
    made = cutout.cutout_for(found.image_url)
    if not made:
        raise HTTPException(status_code=404, detail="No cut-out for this picture")
    return Response(made, media_type="image/webp", headers={"Cache-Control": "public, max-age=3600"})


@router.get("/artworks/{artwork_id}/similar", response_model_exclude_none=True)
def similar(artwork_id: str) -> list[Artwork]:
    return catalogue.list_similar(artwork_id)


@router.get("/feed")
def home_feed(looks: int = 4) -> feed.Feed:
    """The app's Home: new albums, new art, furniture, events and a film. `looks`: how many Home looks the phone knows."""
    return feed.home(knows_all=looks >= 10)


@router.get("/albums")
def albums() -> list[feed.Album]:
    return feed.list_albums()


@router.get("/furniture")
def list_furniture() -> list[furniture.FurnitureOut]:
    return furniture.list_public()


@router.get("/furniture/{furniture_id}")
def one_furniture(furniture_id: str) -> furniture.FurnitureOut:
    found = furniture.get_public(furniture_id)
    if not found:
        raise HTTPException(status_code=404, detail="Not found")
    return found


@router.get("/frames")
def frames() -> Frames:
    return catalogue.list_frames()


@router.get("/shipping")
def shipping() -> list[ShippingArea]:
    return catalogue.list_shipping()


@router.get("/events")
def list_events() -> list[events.EventOut]:
    """What is happening, soonest first: events switched on in the Atelier. Empty until there is one."""
    return events.list_public()


@router.get("/events/{event_id}")
def get_event(event_id: str) -> events.EventOut:
    found = events.get_public(event_id)
    if not found:
        raise HTTPException(status_code=404, detail="Not found")
    return found


@router.get("/videos")
def list_videos() -> list[media.VideoOut]:
    """Films of our frames that are switched on, newest first. The app puts them in the same grid as the art."""
    return media.list_videos()


@router.get("/videos/{video_id}")
def get_video(video_id: str) -> media.VideoOut:
    found = media.get_video(video_id)
    if not found:
        raise HTTPException(status_code=404, detail="Not found")
    return found


@router.get("/examples")
def examples(limit: int = Limit, offset: int = Offset) -> list[Example]:
    """Mock-up pictures (art in a room), shown in the app under "In a room". Examples only: no price, nothing to buy."""
    return catalogue.list_examples(limit, offset)


@router.get("/examples/{example_id}")
def example(example_id: str) -> Example:
    found = catalogue.get_example(example_id)
    if not found:
        raise HTTPException(status_code=404, detail="Example not found")
    return found


@router.post("/quote")
def quote(body: QuoteRequest) -> Quote:
    """The price of one choice (size, frame style and colour). The phone shows this and never works it out itself."""
    result = catalogue.make_quote(body.artwork_id, body.size_index, body.style, body.colour, body.no_frame, body.width_in, body.height_in)
    if not result:
        raise HTTPException(status_code=404, detail="Artwork not found")
    return result


@router.post("/checkout/quote")
def checkout_quote(body: CheckoutRequest) -> CheckoutQuote:
    """What the whole order costs, delivery included. The pay screen shows these numbers and adds nothing up itself."""
    return catalogue.checkout_quote(to_cart(body.items), body.state, payments_on=paystack.configured() and orders.available())

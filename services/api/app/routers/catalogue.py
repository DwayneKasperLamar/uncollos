"""Public store endpoints. Anyone may browse the shelf; buying (later) requires sign-in."""

from fastapi import APIRouter, HTTPException, Query
from pydantic import Field

from app import catalogue
from app.catalogue import Artwork, Camel, Example, Quote

router = APIRouter(prefix="/v1", tags=["catalogue"])

Limit = Query(50, ge=1, le=100)
Offset = Query(0, ge=0)


class QuoteRequest(Camel):
    artwork_id: str
    size_index: int = Field(ge=0)
    colour: str
    style: str
    depth3d: bool = False


@router.get("/categories")
def categories() -> list[str]:
    return catalogue.list_categories()


@router.get("/artworks", response_model_exclude_none=True)
def artworks(category: str | None = Query(None, max_length=60), limit: int = Limit, offset: int = Offset) -> list[Artwork]:
    return catalogue.list_artworks(category, limit, offset)


# Declared before /artworks/{id}, or "search" would be taken for an id.
@router.get("/artworks/search", response_model_exclude_none=True)
def search(q: str = Query("", max_length=100), limit: int = Limit, offset: int = Offset) -> list[Artwork]:
    return catalogue.search_artworks(q, limit, offset)


@router.get("/artworks/{artwork_id}", response_model_exclude_none=True)
def artwork(artwork_id: str) -> Artwork:
    found = catalogue.get_artwork(artwork_id)
    if not found:
        raise HTTPException(status_code=404, detail="Artwork not found")
    return found


@router.get("/artworks/{artwork_id}/similar", response_model_exclude_none=True)
def similar(artwork_id: str) -> list[Artwork]:
    return catalogue.list_similar(artwork_id)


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
    """The price of one choice (size, frame, print). The phone shows this and never works it out itself."""
    result = catalogue.make_quote(body.artwork_id, body.size_index, body.style, body.colour, body.depth3d)
    if not result:
        raise HTTPException(status_code=404, detail="Artwork not found")
    return result

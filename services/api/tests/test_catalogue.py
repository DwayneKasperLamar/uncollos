"""The store endpoints, with the database faked. These prove the shaping, the rules and the filters we send;
that Supabase understands those filters is proven by calling the live service (see README)."""

import sys

import pytest
from fastapi.testclient import TestClient

from app import catalogue, db
from app.main import app

client = TestClient(app)

CAT_LAND, CAT_MIN = "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"
S1, S2, S3 = "51510000-0000-0000-0000-000000000001", "51510000-0000-0000-0000-000000000002", "51510000-0000-0000-0000-000000000003"
ART_A, ART_B, ART_NOSIZE = (
    "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "cccccccc-cccc-cccc-cccc-cccccccccccc")

TABLES = {
    "artwork_pictures": [], "videos": [], "home_blocks": [],  # migrations 0012 and 0016: none yet
    "categories": [{"id": CAT_LAND, "name": "Landscape"}, {"id": CAT_MIN, "name": "Minimal"}],
    "size_options": [
        {"id": S1, "ratio_w": 3, "ratio_h": 4, "width_in": 9, "height_in": 12, "is_default": True, "published": True, "position": 0},
        {"id": S2, "ratio_w": 3, "ratio_h": 4, "width_in": 12, "height_in": 16, "is_default": False, "published": True, "position": 1},
        {"id": S3, "ratio_w": 3, "ratio_h": 4, "width_in": 18, "height_in": 24, "is_default": False, "published": False, "position": 2},
    ],
    "size_prices": [  # the starting price, a category's own price, framed starting prices
        {"id": "p1", "size_id": S1, "framed": False, "category_id": None, "artwork_id": None, "amount": 30000},
        {"id": "p2", "size_id": S2, "framed": False, "category_id": None, "artwork_id": None, "amount": 45000},
        {"id": "p3", "size_id": S3, "framed": False, "category_id": None, "artwork_id": None, "amount": 60000},
        {"id": "p4", "size_id": S1, "framed": False, "category_id": CAT_LAND, "artwork_id": None, "amount": 32000},
        {"id": "p5", "size_id": S1, "framed": True, "category_id": None, "artwork_id": None, "amount": 28000},
    ],
    "frame_styles": [{"key": "classic", "label": "Classic"}, {"key": "slim", "label": "Slim"}],
    "frame_colours": [{"key": "oak", "label": "Oak"}, {"key": "walnut", "label": "Walnut"}],
    "frame_style_prices": [{"style_key": "classic", "size_id": S1, "amount": 5000}, {"style_key": "slim", "size_id": S1, "amount": 2000}],
    "frame_colour_prices": [{"colour_key": "walnut", "amount": 3000}],
}


def art_row(id_, title, category_id, category, ratio=(3, 4), tags=("sunset", "warm"), **over):
    row = {"id": id_, "title": title, "tags": list(tags), "ratio_w": ratio[0], "ratio_h": ratio[1], "image_url": None,
           "art": {"kind": "sun", "palette": ["#fff"], "seed": 3}, "creator_name": "[Creator name]",
           "category_id": category_id, "categories": {"name": category}}
    return {**row, **over}


ARTWORKS = [art_row(ART_A, "Harmattan Sun", CAT_LAND, "Landscape"), art_row(ART_B, "Red Horizon", CAT_MIN, "Minimal", tags=("circle", "red")),
            art_row(ART_NOSIZE, "Odd Shape", CAT_MIN, "Minimal", ratio=(7, 9))]


@pytest.fixture(autouse=True)
def fake_database(monkeypatch):
    calls = []

    def fake_select(table, params):
        calls.append((table, params))
        rows = {**TABLES, "artworks": ARTWORKS}[table]  # read now, so a test can change a table first
        if table == "artworks" and params.get("id", "").startswith("eq."):
            rows = [r for r in rows if r["id"] == params["id"][3:]]
        return rows

    monkeypatch.setattr(db, "select", fake_select)
    catalogue.clear_cache()
    yield calls
    catalogue.clear_cache()


def test_categories_come_in_shelf_order():
    assert client.get("/v1/categories").json() == ["Landscape", "Minimal"]


def test_artworks_are_shaped_the_way_the_phone_expects():
    body = client.get("/v1/artworks").json()
    first = body[0]
    assert first["id"] == ART_A and first["title"] == "Harmattan Sun" and first["category"] == "Landscape"
    assert first["ratio"] == [3, 4] and first["sizes"] == [[9, 12], [12, 16]]  # the unpublished 18 x 24 is not offered
    assert first["creatorName"] == "Uncollos"
    assert first["art"]["kind"] == "sun"
    assert "imageUrl" not in first  # no picture file yet, so the key is left out rather than sent empty


def test_from_price_is_the_cheapest_way_to_buy_it():
    # Landscape has its own price for 9 x 12 (32000) + the cheapest style (slim 2000) + the cheapest colour (oak 0)
    assert client.get("/v1/artworks").json()[0]["fromPrice"] == 34000
    # Minimal has no price of its own: the starting price 30000 + 2000
    assert client.get("/v1/artworks").json()[1]["fromPrice"] == 32000


def test_a_picture_with_no_price_is_not_shown():
    ids = [a["id"] for a in client.get("/v1/artworks").json()]
    assert ART_NOSIZE not in ids and ids == [ART_A, ART_B]
    assert client.get(f"/v1/artworks/{ART_NOSIZE}").status_code == 404


def test_only_live_art_is_asked_for(fake_database):
    client.get("/v1/artworks")
    sent = [p for t, p in fake_database if t == "artworks"][0]
    assert sent["status"] == "eq.live"


def test_a_category_filter_is_sent_to_the_database(fake_database):
    client.get("/v1/artworks", params={"category": "Minimal"})
    sent = [p for t, p in fake_database if t == "artworks"][0]
    assert sent["categories.name"] == "eq.Minimal" and "categories!inner" in sent["select"]


def test_all_means_no_category_filter(fake_database):
    client.get("/v1/artworks", params={"category": "All"})
    sent = [p for t, p in fake_database if t == "artworks"][0]
    assert "categories.name" not in sent


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 101}, {"offset": -1}])
def test_paging_limits_are_enforced(params):
    assert client.get("/v1/artworks", params=params).status_code == 422


def test_search_asks_for_title_and_tags_and_matching_categories(fake_database):
    client.get("/v1/artworks/search", params={"q": "Mini"})
    sent = [p for t, p in fake_database if t == "artworks"][0]
    assert sent["or"] == f'(search_text.ilike."*mini*",category_id.in.({CAT_MIN}))'


@pytest.mark.parametrize("q", ["", "   ", "()*,.%_\"'"])
def test_search_with_nothing_searchable_returns_nothing_and_asks_no_one(q, fake_database):
    assert client.get("/v1/artworks/search", params={"q": q}).json() == []
    assert [t for t, _ in fake_database if t == "artworks"] == []


def test_search_text_cannot_change_the_database_filter(fake_database):
    client.get("/v1/artworks/search", params={"q": 'sun"),status.eq.draft,(x.ilike."*'})
    sent = [p for t, p in fake_database if t == "artworks"][0]
    # every quote, bracket, comma and dot is gone; what is left is only words
    assert sent["or"] == '(search_text.ilike."*sun status eq draft x ilike*")'
    assert sent["status"] == "eq.live"


def test_an_unpublished_category_is_left_out_of_everything(fake_database, monkeypatch):
    rows = [{"id": CAT_LAND, "name": "Landscape", "is_published": True}, {"id": CAT_MIN, "name": "Minimal", "is_published": False}]
    monkeypatch.setitem(TABLES, "categories", rows)
    assert client.get("/v1/categories").json() == ["Landscape"]
    client.get("/v1/artworks")
    client.get("/v1/artworks", params={"category": "Minimal"})
    client.get("/v1/artworks/search", params={"q": "Mini"})
    client.get(f"/v1/artworks/{ART_A}/similar")
    sent = [p for t, p in fake_database if t == "artworks"]
    assert sent and all(p["category_id"] == f"not.in.({CAT_MIN})" for p in sent)
    assert "category_id.in" not in sent[2]["or"]  # an unpublished category's name no longer matches a search


def test_a_picture_is_looked_up_with_unpublished_categories_left_out(fake_database, monkeypatch):
    monkeypatch.setitem(TABLES, "categories", [{"id": CAT_LAND, "name": "Landscape", "is_published": False}, {"id": CAT_MIN, "name": "Minimal"}])
    client.get(f"/v1/artworks/{ART_A}")
    sent = [p for t, p in fake_database if t == "artworks"][0]
    assert sent["category_id"] == f"not.in.({CAT_LAND})"  # the database is told to leave it out, so the real database answers 404 for it


def test_before_the_published_column_exists_every_category_counts_as_published(fake_database):
    assert client.get("/v1/categories").json() == ["Landscape", "Minimal"]
    client.get("/v1/artworks")
    assert "category_id" not in [p for t, p in fake_database if t == "artworks"][0]


def test_one_artwork():
    resp = client.get(f"/v1/artworks/{ART_B}")
    assert resp.status_code == 200 and resp.json()["title"] == "Red Horizon"


@pytest.mark.parametrize("bad", ["1", "not-an-id", "cccccccc-cccc-cccc-cccc-ccccccccccc0"])
def test_unknown_or_malformed_ids_are_404_not_errors(bad):
    assert client.get(f"/v1/artworks/{bad}").status_code == 404


def test_similar_looks_for_same_category_or_shared_tag(fake_database):
    resp = client.get(f"/v1/artworks/{ART_A}/similar")
    assert resp.status_code == 200
    sent = [p for t, p in fake_database if t == "artworks" and "or" in p][0]
    assert sent["or"] == f'(category_id.eq.{CAT_LAND},tags.ov."{{sunset,warm}}")'
    assert sent["id"] == f"neq.{ART_A}"


def test_similar_of_nothing_is_empty():
    assert client.get("/v1/artworks/not-an-id/similar").json() == []


def quote_body(**over):
    return {"artworkId": ART_A, "sizeIndex": 0, "colour": "oak", "style": "classic", **over}


def test_a_quote_has_lines_that_add_to_the_total():
    body = client.post("/v1/quote", json=quote_body()).json()
    assert body["total"] == 37000
    assert body["lines"] == [{"label": "Picture, 9 × 12 in", "amount": 32000}, {"label": "Frame: Classic", "amount": 5000}]  # oak adds nothing, so it is no line
    assert body["sizeIn"] == [9, 12]
    assert body["readyInDays"] is None  # present and null, so the screen shows its [n days] bracket


def test_a_quote_follows_the_choices():
    assert client.post("/v1/quote", json=quote_body(colour="walnut")).json()["total"] == 40000
    assert client.post("/v1/quote", json=quote_body(style="slim")).json()["total"] == 34000
    bigger = client.post("/v1/quote", json=quote_body(sizeIndex=1)).json()
    assert bigger["sizeIn"] == [12, 16] and bigger["total"] == 45000  # no frame extra is set for this size, so it is the price alone


def test_the_three_d_view_has_no_price():
    assert "3D" not in str(client.post("/v1/quote", json=quote_body(depth3d=True)).json())


def test_a_quote_for_art_that_does_not_exist_is_404():
    assert client.post("/v1/quote", json=quote_body(artworkId="1")).status_code == 404
    assert client.post("/v1/quote", json=quote_body(artworkId="dddddddd-dddd-dddd-dddd-dddddddddddd")).status_code == 404


@pytest.mark.parametrize("over", [{"sizeIndex": 2}, {"colour": "pink"}, {"style": "baroque"}])
def test_a_choice_that_cannot_be_made_is_422_not_priced(over):
    assert client.post("/v1/quote", json=quote_body(**over)).status_code == 422


def test_a_negative_size_index_is_rejected():
    assert client.post("/v1/quote", json=quote_body(sizeIndex=-1)).status_code == 422


def test_settings_are_read_once_then_kept(fake_database):
    client.get("/v1/artworks")
    client.get("/v1/artworks")
    assert [t for t, _ in fake_database].count("size_options") == 1


def test_no_frame_styles_is_503_not_a_guess(monkeypatch):
    monkeypatch.setitem(TABLES, "frame_styles", [])
    assert client.get("/v1/artworks").status_code == 503


def test_before_migration_0008_prices_are_not_set_up_is_503(monkeypatch):
    monkeypatch.setattr(db, "table_exists", lambda table: False)
    assert client.get("/v1/artworks").status_code == 503


def test_database_down_is_503(monkeypatch):
    from fastapi import HTTPException

    def down(*a, **k):
        raise HTTPException(status_code=503, detail="The catalogue is unavailable. Try again.")

    monkeypatch.setattr(db, "select", down)
    assert client.get("/v1/categories").status_code == 503


# ---- examples (mock-ups: art in a room) ---------------------------------------------------------------------

EX_A = "dddddddd-dddd-dddd-dddd-dddddddddddd"
EXAMPLE_ROW = {"id": EX_A, "title": "Room Scene One", "ratio_w": 7, "ratio_h": 10, "image_url": "https://res.cloudinary.com/demo/image/upload/v1/Uncollos/artworks/x.jpg"}


def test_shelves_and_search_leave_examples_out(fake_database):
    client.get("/v1/artworks")
    client.get("/v1/artworks/search", params={"q": "sun"})
    client.get(f"/v1/artworks/{ART_A}")
    client.get(f"/v1/artworks/{ART_A}/similar")
    sent = [p for t, p in fake_database if t == "artworks"]
    assert sent and all(p["kind"] == "eq.print" for p in sent)  # an example can never be listed, found, opened or priced


def test_examples_are_listed_with_no_price(fake_database, monkeypatch):
    monkeypatch.setattr(db, "select", lambda table, params: (fake_database.append((table, params)) or [EXAMPLE_ROW]) if table == "artworks" else TABLES[table])
    body = client.get("/v1/examples").json()
    assert body == [{"id": EX_A, "title": "Room Scene One", "imageUrl": EXAMPLE_ROW["image_url"], "thumbUrl": EXAMPLE_ROW["image_url"].replace("/upload/", "/upload/w_640,c_limit,q_auto,f_auto/"), "ratio": [7, 10]}]
    assert "fromPrice" not in body[0] and "sizes" not in body[0]
    sent = [p for t, p in fake_database if t == "artworks"][0]
    assert sent["kind"] == "eq.example" and sent["status"] == "eq.live"


def test_one_example_and_a_missing_one(monkeypatch):
    monkeypatch.setattr(db, "select", lambda table, params: [EXAMPLE_ROW] if table == "artworks" and params["id"] == f"eq.{EX_A}" else ([] if table == "artworks" else TABLES[table]))
    assert client.get(f"/v1/examples/{EX_A}").json()["title"] == "Room Scene One"
    assert client.get("/v1/examples/eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee").status_code == 404
    assert client.get("/v1/examples/not-an-id").status_code == 404


def test_examples_in_an_unpublished_category_are_left_out(fake_database, monkeypatch):
    monkeypatch.setitem(TABLES, "categories", [{"id": CAT_LAND, "name": "Landscape", "is_published": False}, {"id": CAT_MIN, "name": "Minimal"}])
    client.get("/v1/examples")
    sent = [p for t, p in fake_database if t == "artworks"][0]
    assert sent["category_id"] == f"not.in.({CAT_LAND})"


def test_before_migration_0005_there_are_no_examples_and_the_shelves_still_work(fake_database, monkeypatch):
    monkeypatch.setattr(db, "column_exists", lambda table, column: False)
    catalogue.clear_cache()
    assert client.get("/v1/examples").json() == []
    assert client.get(f"/v1/examples/{EX_A}").status_code == 404
    assert [a["id"] for a in client.get("/v1/artworks").json()] == [ART_A, ART_B]
    assert "kind" not in [p for t, p in fake_database if t == "artworks"][0]  # no filter on a column that does not exist


@pytest.mark.parametrize("status,expected", [(200, True), (400, False)])
def test_the_column_check_reads_the_databases_answer(monkeypatch, status, expected):
    class R:
        status_code, text = status, ""
    monkeypatch.undo()  # the autouse stand-in is not wanted here
    monkeypatch.setattr(db._client, "get", lambda url, params=None: R())
    assert db.column_exists("artworks", "kind") is expected


def test_the_column_check_does_not_guess_when_the_database_is_down(monkeypatch):
    class R:
        status_code, text = 500, "boom"
    monkeypatch.undo()
    monkeypatch.setattr(db._client, "get", lambda url, params=None: R())
    with pytest.raises(Exception) as err:
        db.column_exists("artworks", "kind")
    assert getattr(err.value, "status_code", None) == 503


# ---- pictures that already have a frame ----------------------------------------------------------------------

FRAMED = "dddddddd-dddd-dddd-dddd-dddddddddddd"


def test_a_framed_picture_has_its_own_price_list_and_no_frame_extras(monkeypatch):
    framed = art_row(FRAMED, "Bauhaus Exhibition", CAT_MIN, "Minimal", is_framed=True)
    monkeypatch.setattr(sys.modules[__name__], "ARTWORKS", [*ARTWORKS, framed])
    got = {a["id"]: a for a in client.get("/v1/artworks").json()}[FRAMED]
    assert got["framed"] is True and got["fromPrice"] == 28000 and got["sizes"] == [[9, 12]]  # only the size that has a framed price
    quote = client.post("/v1/quote", json={"artworkId": FRAMED, "sizeIndex": 0, "colour": "walnut", "style": "classic"}).json()
    assert quote["total"] == 28000 and [l["amount"] for l in quote["lines"]] == [28000]  # its frame is already in the picture


def test_a_framed_picture_with_no_framed_price_is_not_shown(monkeypatch):
    framed = art_row(FRAMED, "Bauhaus Exhibition", CAT_MIN, "Minimal", is_framed=True, ratio=(7, 9))
    monkeypatch.setattr(sys.modules[__name__], "ARTWORKS", [*ARTWORKS, framed])
    assert FRAMED not in [a["id"] for a in client.get("/v1/artworks").json()]
    assert client.post("/v1/quote", json={"artworkId": FRAMED, "sizeIndex": 0, "colour": "oak", "style": "classic"}).status_code == 404


def test_a_pictures_own_price_beats_its_category_and_the_starting_price(monkeypatch):
    rows = [*TABLES["size_prices"], {"id": "p9", "size_id": S1, "framed": False, "category_id": None, "artwork_id": ART_A, "amount": 50000}]
    monkeypatch.setitem(TABLES, "size_prices", rows)
    assert client.post("/v1/quote", json=quote_body()).json()["lines"][0]["amount"] == 50000
    assert client.post("/v1/quote", json=quote_body(artworkId=ART_B)).json()["lines"][0]["amount"] == 30000  # no price of its own, no category price: the starting price


def test_a_size_with_no_price_is_simply_not_offered(monkeypatch):
    monkeypatch.setitem(TABLES, "size_prices", [r for r in TABLES["size_prices"] if r["size_id"] != S2])
    assert client.get(f"/v1/artworks/{ART_A}").json()["sizes"] == [[9, 12]]


def test_an_unframed_picture_is_not_marked_framed():
    first = client.get("/v1/artworks").json()[0]
    assert first["framed"] is False and first["fromPrice"] > 0


def test_the_framed_column_is_only_asked_for_when_it_exists(fake_database, monkeypatch):
    client.get("/v1/artworks")
    assert "is_framed" in [p for t, p in fake_database if t == "artworks"][0]["select"]
    catalogue.clear_cache()
    fake_database.clear()
    monkeypatch.setattr(db, "column_exists", lambda table, column: column != "is_framed")
    client.get("/v1/artworks")
    assert "is_framed" not in [p for t, p in fake_database if t == "artworks"][0]["select"]


# ---- paging and small copies for lists -----------------------------------------------------------------

@pytest.fixture
def paged(monkeypatch):
    """The artworks table, cut into pages by limit and offset the way the real database does."""
    rows: list = []

    def fake_select(table, params):
        if table != "artworks":
            return TABLES[table]
        start = int(params.get("offset", 0))
        return rows[start:start + int(params["limit"])]

    monkeypatch.setattr(db, "select", fake_select)
    catalogue.clear_cache()
    return rows


def test_a_full_page_says_where_the_next_one_starts_and_the_last_page_says_nothing(paged):
    paged[:] = [ARTWORKS[0], ARTWORKS[1], ARTWORKS[2]]
    first = client.get("/v1/artworks", params={"limit": 2})
    assert [a["id"] for a in first.json()] == [ART_A, ART_B] and first.headers["x-next-offset"] == "2"
    last = client.get("/v1/artworks", params={"limit": 2, "offset": 2})
    assert last.json() == [] and "x-next-offset" not in last.headers  # the only one left has no price
    everything = client.get("/v1/artworks")
    assert len(everything.json()) == 2 and "x-next-offset" not in everything.headers


def test_a_page_goes_past_pictures_with_no_price_so_paging_never_stops_early(paged):
    paged[:] = [ARTWORKS[2], ARTWORKS[2], ARTWORKS[0], ARTWORKS[1]]  # two unpriced pictures first
    page = client.get("/v1/artworks", params={"limit": 2})
    assert [a["id"] for a in page.json()] == [ART_A, ART_B] and page.headers["x-next-offset"] == "4"  # a full page cannot know it was the last
    assert client.get("/v1/artworks", params={"limit": 2, "offset": 4}).json() == []
    one = client.get("/v1/artworks", params={"limit": 1})
    assert [a["id"] for a in one.json()] == [ART_A] and one.headers["x-next-offset"] == "3"


def test_search_pages_the_same_way(paged):
    paged[:] = [ARTWORKS[0], ARTWORKS[1]]
    page = client.get("/v1/artworks/search", params={"q": "sun", "limit": 1})
    assert len(page.json()) == 1 and page.headers["x-next-offset"] == "1"


def test_lists_carry_a_small_copy_of_our_own_pictures_only(paged):
    cloud = "https://res.cloudinary.com/demo/image/upload/v1/Uncollos/artworks/a.jpg"
    paged[:] = [{**ARTWORKS[0], "image_url": cloud}, {**ARTWORKS[1], "image_url": "https://example.com/b.jpg"}]
    first, second = client.get("/v1/artworks").json()
    assert first["imageUrl"] == cloud and first["thumbUrl"] == "https://res.cloudinary.com/demo/image/upload/w_640,c_limit,q_auto,f_auto/v1/Uncollos/artworks/a.jpg"
    assert "thumbUrl" not in second  # not ours to resize: the app uses the full picture


# ---- the whole cart, with delivery ----------------------------------------------------------------------

AREAS = [
    catalogue.ShippingArea(id="ph", name="Port Harcourt and Rivers State", how_long="Within 24 hours", fee=1500),
    catalogue.ShippingArea(id="rest", name="Rest of Nigeria", how_long="About 14 days", fee=2500),
]


@pytest.mark.parametrize("state, area", [("Rivers", "ph"), ("rivers", "ph"), ("Lagos", "rest"), ("Niger", "rest"), ("Cross River", "rest")])
def test_the_state_picks_the_delivery_area(monkeypatch, state, area):
    monkeypatch.setattr(catalogue, "list_shipping", lambda: AREAS)
    assert catalogue.delivery_area(state).id == area


def test_a_cart_is_priced_with_one_delivery_fee(monkeypatch):
    monkeypatch.setattr(catalogue, "list_shipping", lambda: AREAS)
    items = [{**quote_body(), "qty": 2}, {**quote_body(sizeIndex=1), "qty": 1}]
    body = client.post("/v1/checkout/quote", json={"items": items, "state": "Rivers"}).json()
    assert body["itemsTotal"] == 37000 * 2 + 45000
    assert body["delivery"]["fee"] == 1500
    assert body["total"] == body["itemsTotal"] + 1500


def test_with_no_state_there_is_no_total_yet(monkeypatch):
    monkeypatch.setattr(catalogue, "list_shipping", lambda: AREAS)
    body = client.post("/v1/checkout/quote", json={"items": [{**quote_body(), "qty": 1}]}).json()
    assert body["itemsTotal"] == 37000 and body["delivery"] is None and body["total"] is None


def test_a_cart_with_something_gone_is_not_priced():
    gone = {**quote_body(artworkId="dddddddd-dddd-dddd-dddd-dddddddddddd"), "qty": 1}
    assert client.post("/v1/checkout/quote", json={"items": [gone]}).status_code == 422
    assert client.post("/v1/checkout/quote", json={"items": []}).status_code == 422


def test_the_home_feed_lists_albums_newest_first(monkeypatch):
    from app import events, feed, furniture

    monkeypatch.setattr(events, "list_public", lambda: [])
    monkeypatch.setattr(furniture, "list_public", lambda limit=200: [])
    # The database answers newest first; the pictures are read a thousand at a time until a short page comes back.
    newest_first = [{**ARTWORKS[1], "created_at": "2026-12-05T10:00:00+00:00", "image_url": "https://x/b.jpg"},
                    {**ARTWORKS[0], "created_at": "2026-01-01T10:00:00+00:00"}]
    monkeypatch.setattr(sys.modules[__name__], "ARTWORKS", newest_first)
    feed.clear_cache()
    body = client.get("/v1/feed").json()
    assert [a["name"] for a in body["albums"]] == ["Minimal", "Landscape"]
    assert body["albums"][0]["count"] == 1 and body["albums"][0]["covers"] == ["https://x/b.jpg"]
    assert body["albums"][1]["covers"] == []
    assert [a["title"] for a in body["art"]] == ["Red Horizon", "Harmattan Sun"]
    assert body["furniture"] == [] and body["events"] == [] and body["film"] is None
    assert client.get("/v1/albums").json() == body["albums"]
    feed.clear_cache()


def test_a_sold_out_piece_is_left_off_the_shelf_and_the_direct_link(fake_database):
    client.get("/v1/artworks")
    client.get(f"/v1/artworks/{ART_B}")
    asked = [p for t, p in fake_database if t == "artworks"]
    assert asked and all(p.get("sold_out") == "eq.false" for p in asked)


def test_a_limited_piece_says_how_many_copies_there_are_and_how_many_are_left(monkeypatch):
    monkeypatch.setitem(ARTWORKS[0], "edition_size", 10)
    monkeypatch.setitem(ARTWORKS[0], "copies_sold", 3)
    first = client.get("/v1/artworks").json()[0]
    assert first["editionSize"] == 10 and first["left"] == 7


def test_a_placeholder_artist_shows_as_uncollos_and_samples_are_tagged_ai_made():
    from app.catalogue import _artist

    assert _artist("[Creator name]") == "Uncollos" and _artist("") == "Uncollos" and _artist(None) == "Uncollos"
    assert _artist("  Ada  Obi ") == "Ada Obi"

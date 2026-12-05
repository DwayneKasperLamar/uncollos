"""The store endpoints, with the database faked. These prove the shaping, the rules and the filters we send;
that Supabase understands those filters is proven by calling the live service (see README)."""

import sys

import pytest
from fastapi.testclient import TestClient

from app import catalogue, db
from app.main import app

client = TestClient(app)

CAT_LAND, CAT_MIN = "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"
ART_A, ART_B, ART_NOSIZE = (
    "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "cccccccc-cccc-cccc-cccc-cccccccccccc")

TABLES = {
    "categories": [{"id": CAT_LAND, "name": "Landscape"}, {"id": CAT_MIN, "name": "Minimal"}],
    "print_sizes": [
        {"ratio_w": 3, "ratio_h": 4, "position": 0, "width_cm": 30, "height_cm": 40},
        {"ratio_w": 3, "ratio_h": 4, "position": 1, "width_cm": 45, "height_cm": 60},
    ],
    "frame_styles": [
        {"key": "classic", "label": "Classic", "width_cm": 4, "price_per_metre": 18000},
        {"key": "slim", "label": "Slim", "width_cm": 2, "price_per_metre": 12000},
    ],
    "frame_colours": [
        {"key": "oak", "label": "Oak", "hex": "#B98A52", "price_multiplier": 1},
        {"key": "walnut", "label": "Walnut", "hex": "#5A3B27", "price_multiplier": 1.25},
    ],
    "price_settings": [{"id": True, "print_per_m2": 30000, "mat_per_m2": 12000, "glass_per_m2": 15000,
                        "depth3d_per_m2": 20000, "mat_cm": 4, "rabbet_cm": 1, "ready_in_days": None}],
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
    assert first["ratio"] == [3, 4] and first["sizes"] == [[30, 40], [45, 60]]
    assert first["creatorName"] == "[Creator name]"
    assert first["art"]["kind"] == "sun"
    assert "imageUrl" not in first  # no picture file yet, so the key is left out rather than sent empty


def test_from_price_is_the_cheapest_way_to_buy_it():
    # smallest size 30 x 40, slim frame, oak: 3600 + 2200 + 22100 + 2700 (worked out in test_pricing)
    assert client.get("/v1/artworks").json()[0]["fromPrice"] == 30600


def test_a_piece_with_no_size_to_print_in_is_not_shown():
    ids = [a["id"] for a in client.get("/v1/artworks").json()]
    assert ART_NOSIZE not in ids and ids == [ART_A, ART_B]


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
    return {"artworkId": ART_A, "sizeIndex": 0, "colour": "oak", "style": "classic", "depth3d": False, **over}


def test_a_quote_has_lines_that_add_to_the_total():
    body = client.post("/v1/quote", json=quote_body()).json()
    assert body["total"] == 44500
    assert body["lines"] == [{"label": "Print", "amount": 3600}, {"label": "Mat", "amount": 2200},
                             {"label": "Frame", "amount": 36000}, {"label": "Glass", "amount": 2700}]
    assert body["printCm"] == [30, 40] and body["withFrameCm"] == [45.0, 55.0]
    assert body["readyInDays"] is None  # present and null, so the screen shows its [n days] bracket


def test_a_quote_follows_the_choices():
    assert client.post("/v1/quote", json=quote_body(depth3d=True)).json()["total"] == 46900
    assert client.post("/v1/quote", json=quote_body(colour="walnut")).json()["total"] == 53500
    assert client.post("/v1/quote", json=quote_body(sizeIndex=1)).json()["printCm"] == [45, 60]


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
    assert [t for t, _ in fake_database].count("price_settings") == 1


def test_prices_not_set_up_is_503_not_a_guess(monkeypatch):
    monkeypatch.setitem(TABLES, "price_settings", [])
    try:
        assert client.get("/v1/artworks").status_code == 503
    finally:
        monkeypatch.undo()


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
    assert body == [{"id": EX_A, "title": "Room Scene One", "imageUrl": EXAMPLE_ROW["image_url"], "ratio": [7, 10]}]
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

def test_a_framed_picture_is_shown_as_it_is_with_no_price_and_cannot_be_quoted(monkeypatch):
    framed = art_row("dddddddd-dddd-dddd-dddd-dddddddddddd", "Bauhaus Exhibition", CAT_MIN, "Minimal", is_framed=True, ratio=(7, 9))  # odd shape: still shown
    monkeypatch.setattr(sys.modules[__name__], "ARTWORKS", [*ARTWORKS, framed])
    got = {a["id"]: a for a in client.get("/v1/artworks").json()}["dddddddd-dddd-dddd-dddd-dddddddddddd"]
    assert got["framed"] is True and "fromPrice" not in got and got["sizes"] == []
    bad = client.post("/v1/quote", json={"artworkId": "dddddddd-dddd-dddd-dddd-dddddddddddd", "sizeIndex": 0, "colour": "oak", "style": "classic"})
    assert bad.status_code == 422 and "already framed" in bad.json()["detail"]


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

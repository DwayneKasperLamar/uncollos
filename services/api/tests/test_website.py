"""What uncollos.site is given: only the albums staff list, no prices, small pictures, and only staff can change it."""

import pytest

from app import catalogue, db, website
from tests.test_home_blocks import STAFF, client, shop  # noqa: F401 - shop is a fixture


@pytest.fixture
def site(shop, monkeypatch):  # noqa: F811
    shop["app_settings"] = []

    def upsert(table, row, on_conflict):
        shop[table][:] = [r for r in shop[table] if r[on_conflict] != row[on_conflict]] + [row]
        return row

    real = db.select

    def select(table, params):
        if table == "app_settings":
            return [r for r in shop[table] if f"eq.{r['key']}" == params["key"]]
        return real(table, params)

    monkeypatch.setattr(catalogue, "list_frames", lambda: catalogue.Frames(colours=[], styles=[]))
    monkeypatch.setattr(catalogue, "list_shipping", lambda: [catalogue.ShippingArea(id="a", name="Lagos", how_long="2 to 3 days", fee=4500)])
    monkeypatch.setattr(db, "upsert", upsert)
    monkeypatch.setattr(db, "select", select)
    website.clear_cache()
    yield shop
    website.clear_cache()


def album_name(tables) -> str:
    category = tables["artworks"][0]["category_id"]
    return next(c["name"] for c in tables["categories"] if c["id"] == category)


def put(**changes):
    body = client.get("/v1/atelier/website", headers=STAFF).json()["settings"]
    return client.put("/v1/atelier/website", json={**body, **changes}, headers=STAFF)


def test_only_staff_change_the_website(site):
    assert client.get("/v1/atelier/website").status_code == 404
    assert client.put("/v1/atelier/website", json={}).status_code == 404


def test_the_public_page_has_no_prices_and_any_origin_may_read_it(site):
    assert put(albums=[album_name(site)]).status_code == 200
    res = client.get("/v1/site", headers={"Origin": "https://uncollos.site"})
    assert res.status_code == 200
    assert res.headers["access-control-allow-origin"] == "*"
    assert "price" not in res.text.lower().replace("the price you see", "")
    body = res.json()
    assert body["albums"] and body["albums"][0]["pieces"][0]["image"].startswith("https://res.cloudinary.com/")
    assert "w_640" in body["albums"][0]["pieces"][0]["image"]
    assert body["areas"] == [{"name": "Lagos", "howLong": "2 to 3 days"}]


def test_only_listed_albums_and_unhidden_pieces_are_shown(site):
    assert put(albums=["No such album"]).status_code == 200
    body = client.get("/v1/site").json()
    assert body["albums"] == [] and body["shelf"] == [] and body["hero"] is None

    name = album_name(site)
    first = site["artworks"][0]["id"]
    put(albums=[name], hiddenArt=[first], heroArt=first, shelfArt=[first])
    body = client.get("/v1/site").json()
    shown = [p["id"] for a in body["albums"] for p in a["pieces"]] + [p["id"] for p in body["shelf"]]
    assert first not in shown
    assert not body["hero"] or body["hero"]["id"] != first


def test_saved_words_are_tidied(site):
    res = put(stripWords=["  Hello   there ", "", "Again"], heroArt="not-an-id")
    assert res.json()["settings"]["stripWords"] == ["Hello there", "Again"]
    assert res.json()["settings"]["heroArt"] == ""
    assert client.get("/v1/site").json()["words"]["stripWords"] == ["Hello there", "Again"]

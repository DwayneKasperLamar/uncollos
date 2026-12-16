"""Creators: an artist applies, staff accept, the artist adds a piece with proof and sets prices, staff list it (or show it only), and the
public artist page shows it. Plus the Terms acceptance record."""

import io
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import audit, catalogue, cloudinary_store, creators, db, notices
from app.deps import auth
from app.main import app
from app.pricelist import SizeOption
from tests.test_orders import matches

client = TestClient(app)
now = lambda: datetime.now(timezone.utc).isoformat()  # noqa: E731
STAFF = {"Authorization": "Bearer staff"}
ARTIST = {"Authorization": "Bearer artist"}
OTHER = {"Authorization": "Bearer other"}
S1, S2 = "51111111-1111-1111-1111-111111111111", "52222222-2222-2222-2222-222222222222"
APPLY = {"artistName": "Ada Okafor", "bio": "I paint the harbour.", "link": "https://example.test/ada", "legalName": "Adaeze Okafor", "acceptTerms": True}


def jpeg():
    buf = io.BytesIO()
    Image.new("RGB", (1800, 2400), (200, 110, 60)).save(buf, "JPEG")
    return buf.getvalue()


@pytest.fixture(autouse=True)
def world(monkeypatch):
    tables = {"creators": [], "creator_proofs": [], "artworks": [], "categories": [], "size_prices": [], "terms_acceptances": [], "admin_audit": []}

    def select(table, params):
        rows = [dict(r) for r in tables[table] if matches(r, params)]
        order = params.get("order", "")
        if order.endswith(".desc"):
            rows.sort(key=lambda r: r.get(order[:-5], 0), reverse=True)
        return rows[: int(params.get("limit", 1000))]

    def insert(table, row, explain=False):
        new = {"id": str(uuid.uuid4()), "created_at": now(), "status": "waiting" if table == "creators" else None, "bio": "", "link": "", "decision_note": "", **row}
        tables[table].append(new)
        return dict(new)

    def update(table, params, patch):
        hit = [r for r in tables[table] if matches(r, params)]
        for r in hit:
            r.update(patch)
        return [dict(r) for r in hit]

    def delete(table, params):
        tables[table][:] = [r for r in tables[table] if not matches(r, params)]

    users = {"staff": {"id": "s1", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"},
             "artist": {"id": "u-artist", "email": "ada@example.test"}, "other": {"id": "u-other", "email": "other@example.test"}}
    told = []
    removed = []
    cats = tables["categories"]
    sizes = (SizeOption(id=S1, ratio=(3, 4), width_in=12, height_in=16, is_default=True), SizeOption(id=S2, ratio=(3, 4), width_in=18, height_in=24))
    monkeypatch.setattr(auth, "_get_user", lambda token: users[token])
    monkeypatch.setattr(db, "select", select)
    monkeypatch.setattr(db, "insert", insert)
    monkeypatch.setattr(db, "update", update)
    monkeypatch.setattr(db, "delete", delete)
    monkeypatch.setattr(db, "table_exists", lambda name: True)
    monkeypatch.setattr(db, "column_exists", lambda table, column: True)
    monkeypatch.setattr(audit, "available", lambda: True)
    monkeypatch.setattr(catalogue, "clear_cache", lambda: None)
    monkeypatch.setattr(catalogue, "config", lambda: SimpleNamespace(categories=[{"id": c["id"], "name": c["name"], "is_published": c.get("is_published", True)} for c in cats], all_sizes=sizes))
    monkeypatch.setattr(catalogue, "print_shapes", lambda cfg: [(3, 4)])
    monkeypatch.setattr(cloudinary_store, "upload", lambda kind, name, data, ctype, private=False: {"url": f"https://res.cloudinary.com/demo/image/upload/v1/{kind}/{name}.jpg", "public_id": f"Uncollos/{kind}/{name}"})
    monkeypatch.setattr(cloudinary_store, "destroy", lambda public_id, private=False: removed.append(public_id))
    monkeypatch.setattr(cloudinary_store, "private_link", lambda public_id, ext, seconds=600: f"https://signed.test/{public_id}.{ext}")
    monkeypatch.setattr(notices, "tell", lambda user_id, kind, title, body="", order_id=None: told.append((user_id, title, body)))
    tables["_told"], tables["_removed"] = told, removed
    return tables


def accepted_creator(world):
    assert client.post("/v1/creators", json=APPLY, headers=ARTIST).status_code == 201
    cid = world["creators"][0]["id"]
    assert client.post(f"/v1/atelier/creators/{cid}/decision", json={"decision": "accept"}, headers=STAFF).status_code == 200
    return cid


def add_piece(wants="sell", proofs=1, owner="true", headers=ARTIST):
    files = [("art", ("harbour.jpg", jpeg(), "image/jpeg"))] + [("proofs", (f"proof{i}.pdf", b"%PDF-1.4 test", "application/pdf")) for i in range(proofs)]
    return client.post("/v1/me/creator/pieces", data={"title": "Quiet Harbour", "wants": wants, "owner": owner}, files=files, headers=headers)


def test_an_artist_applies_waits_and_cannot_apply_twice(world):
    got = client.post("/v1/creators", json=APPLY, headers=ARTIST).json()
    assert got["creator"]["status"] == "waiting" and got["creator"]["legalName"] == "Adaeze Okafor" and got["pieces"] == []
    assert client.post("/v1/creators", json=APPLY, headers=ARTIST).status_code == 409
    assert client.get("/v1/me/creator", headers=OTHER).json()["creator"] is None


def test_the_terms_must_be_accepted_and_names_given(world):
    assert client.post("/v1/creators", json={**APPLY, "acceptTerms": False}, headers=ARTIST).status_code == 422
    assert client.post("/v1/creators", json={**APPLY, "artistName": " "}, headers=ARTIST).status_code == 422
    assert client.post("/v1/creators", json={**APPLY, "legalName": "A"}, headers=ARTIST).status_code == 422


def test_nobody_adds_a_piece_before_being_accepted(world):
    client.post("/v1/creators", json=APPLY, headers=ARTIST)
    assert add_piece().status_code == 403
    assert add_piece(headers=OTHER).status_code == 403


def test_a_piece_needs_proof_and_the_owner_promise(world):
    accepted_creator(world)
    assert add_piece(proofs=0).status_code == 422
    assert add_piece(owner="false").status_code == 422
    assert add_piece(wants="maybe").status_code == 422
    assert world["artworks"] == []


def test_an_accepted_artist_adds_a_piece_that_waits_in_review_and_is_not_in_the_shop(world):
    cid = accepted_creator(world)
    res = add_piece()
    assert res.status_code == 201, res.text
    piece = res.json()
    assert piece["stage"] == "review" and piece["wants"] == "sell" and piece["priced"] is False
    row = world["artworks"][0]
    assert row["status"] == "draft" and row["creator_id"] == cid and row["creator_name"] == "Ada Okafor" and row["kind"] == "print"
    assert world["categories"][0]["name"] == "Artists" and world["categories"][0]["is_published"] is False
    assert len(world["creator_proofs"]) == 1 and world["creator_proofs"][0]["public_id"].startswith("Uncollos/proofs/")
    assert client.get(f"/v1/creators/{cid}").json()["pieces"] == []  # not live yet


def test_a_failed_save_tidies_the_files(world, monkeypatch):
    accepted_creator(world)
    original = db.insert

    def boom(table, row, explain=False):
        if table == "artworks":
            raise db.HTTPException(status_code=500, detail="no")
        return original(table, row, explain)

    monkeypatch.setattr(db, "insert", boom)
    assert add_piece().status_code == 500
    assert len(world["_removed"]) == 3  # the shown copy, the original and the proof


def test_the_artist_sets_prices_per_size_and_they_become_the_pictures_own_prices(world):
    accepted_creator(world)
    pid = add_piece().json()["id"]
    got = client.get(f"/v1/me/creator/pieces/{pid}/prices", headers=ARTIST).json()
    assert [(s["label"], s["amount"]) for s in got] == [("12 × 16 in", None), ("18 × 24 in", None)]
    res = client.put(f"/v1/me/creator/pieces/{pid}/prices", json={"prices": [{"sizeId": S1, "amount": 45000}, {"sizeId": S2, "amount": None}]}, headers=ARTIST)
    assert res.status_code == 200 and res.json()[0]["amount"] == 45000
    rows = [r for r in world["size_prices"] if r["artwork_id"] == pid]
    assert {(r["plain"], r["framed"], r["amount"]) for r in rows} == {(False, False, 45000), (True, False, 45000)}
    client.put(f"/v1/me/creator/pieces/{pid}/prices", json={"prices": [{"sizeId": S1, "amount": 50000}]}, headers=ARTIST)
    assert {r["amount"] for r in world["size_prices"]} == {50000}  # changed, not doubled
    client.put(f"/v1/me/creator/pieces/{pid}/prices", json={"prices": [{"sizeId": S1, "amount": None}]}, headers=ARTIST)
    assert world["size_prices"] == []


def test_prices_are_checked(world):
    accepted_creator(world)
    pid = add_piece().json()["id"]
    put = lambda cell: client.put(f"/v1/me/creator/pieces/{pid}/prices", json={"prices": [cell]}, headers=ARTIST).status_code  # noqa: E731
    assert put({"sizeId": S1, "amount": 0}) == 422
    assert put({"sizeId": S1, "amount": 10**9}) == 422
    assert put({"sizeId": str(uuid.uuid4()), "amount": 500}) == 422


def test_nobody_touches_someone_elses_piece(world):
    accepted_creator(world)
    pid = add_piece().json()["id"]
    # a second artist, accepted
    client.post("/v1/creators", json={**APPLY, "artistName": "Other Artist"}, headers=OTHER)
    oid = [c for c in world["creators"] if c["user_id"] == "u-other"][0]["id"]
    client.post(f"/v1/atelier/creators/{oid}/decision", json={"decision": "accept"}, headers=STAFF)
    assert client.get(f"/v1/me/creator/pieces/{pid}/prices", headers=OTHER).status_code == 404
    assert client.put(f"/v1/me/creator/pieces/{pid}/prices", json={"prices": [{"sizeId": S1, "amount": 100}]}, headers=OTHER).status_code == 404
    assert client.post(f"/v1/me/creator/pieces/{pid}/withdraw", headers=OTHER).status_code == 404


def test_a_show_only_piece_has_no_price(world):
    accepted_creator(world)
    pid = add_piece(wants="show").json()["id"]
    assert world["artworks"][0]["kind"] == "showcase"
    assert client.put(f"/v1/me/creator/pieces/{pid}/prices", json={"prices": [{"sizeId": S1, "amount": 100}]}, headers=ARTIST).status_code == 409


def test_staff_list_a_piece_and_the_artist_is_told_and_it_shows_on_the_artist_page(world):
    cid = accepted_creator(world)
    pid = add_piece().json()["id"]
    detail = client.get(f"/v1/atelier/creators/{cid}", headers=STAFF).json()
    assert detail["creator"]["legalName"] == "Adaeze Okafor" and detail["pieces"][0]["proofs"][0]["fileName"] == "proof0.pdf"
    link = client.get(f"/v1/atelier/creators/proofs/{detail['pieces'][0]['proofs'][0]['id']}/link", headers=STAFF).json()["url"]
    assert link.startswith("https://signed.test/Uncollos/proofs/")
    res = client.post(f"/v1/atelier/creators/{cid}/pieces/{pid}/decision", json={"decision": "list", "note": "Agreed by phone: royalty to be written up."}, headers=STAFF)
    assert res.status_code == 200 and res.json()["stage"] == "listed"
    row = world["artworks"][0]
    assert row["status"] == "live" and row["kind"] == "print" and world["categories"][0]["is_published"] is True
    assert world["_told"][-1][0] == "u-artist" and "for sale" in world["_told"][-1][2]
    page = client.get(f"/v1/creators/{cid}").json()
    assert page["artistName"] == "Ada Okafor" and page["pieces"][0]["forSale"] is True and "legalName" not in page
    assert client.get("/v1/me/creator", headers=ARTIST).json()["pieces"][0]["note"].startswith("Agreed by phone")


def test_a_show_only_piece_goes_on_the_page_without_a_sale(world):
    cid = accepted_creator(world)
    pid = add_piece(wants="show").json()["id"]
    assert client.post(f"/v1/atelier/creators/{cid}/pieces/{pid}/decision", json={"decision": "showcase", "note": "Credit only, as agreed."}, headers=STAFF).status_code == 200
    assert world["artworks"][0]["kind"] == "showcase"
    assert client.get(f"/v1/creators/{cid}").json()["pieces"][0]["forSale"] is False


def test_ask_for_more_and_decline_need_a_note_and_hide_the_piece(world):
    cid = accepted_creator(world)
    pid = add_piece().json()["id"]
    url = f"/v1/atelier/creators/{cid}/pieces/{pid}/decision"
    assert client.post(url, json={"decision": "more"}, headers=STAFF).status_code == 422
    assert client.post(url, json={"decision": "more", "note": "Send the original file."}, headers=STAFF).json()["stage"] == "more"
    assert client.post(url, json={"decision": "decline", "note": "We could not confirm it."}, headers=STAFF).json()["stage"] == "declined"
    assert world["artworks"][0]["status"] == "draft"
    assert client.get(f"/v1/creators/{cid}").json()["pieces"] == []


def test_the_artist_can_withdraw_a_live_piece(world):
    cid = accepted_creator(world)
    pid = add_piece().json()["id"]
    client.post(f"/v1/atelier/creators/{cid}/pieces/{pid}/decision", json={"decision": "list"}, headers=STAFF)
    assert client.post(f"/v1/me/creator/pieces/{pid}/withdraw", headers=ARTIST).json()["stage"] == "withdrawn"
    assert client.get(f"/v1/creators/{cid}").json()["pieces"] == []


def test_a_creator_who_is_not_accepted_has_no_public_page(world):
    client.post("/v1/creators", json=APPLY, headers=ARTIST)
    assert client.get(f"/v1/creators/{world['creators'][0]['id']}").status_code == 404
    assert client.get("/v1/creators/not-an-id").status_code == 404


def test_only_staff_decide(world):
    client.post("/v1/creators", json=APPLY, headers=ARTIST)
    cid = world["creators"][0]["id"]
    assert client.get("/v1/atelier/creators", headers=ARTIST).status_code == 404
    assert client.post(f"/v1/atelier/creators/{cid}/decision", json={"decision": "accept"}, headers=ARTIST).status_code == 404
    rows = client.get("/v1/atelier/creators", headers=STAFF).json()["creators"]
    assert rows[0]["artistName"] == "Ada Okafor" and rows[0]["status"] == "waiting"


def test_a_declined_artist_may_apply_again(world):
    client.post("/v1/creators", json=APPLY, headers=ARTIST)
    cid = world["creators"][0]["id"]
    assert client.post(f"/v1/atelier/creators/{cid}/decision", json={"decision": "decline"}, headers=STAFF).status_code == 422  # a note is needed
    client.post(f"/v1/atelier/creators/{cid}/decision", json={"decision": "decline", "note": "Please add a link to your work."}, headers=STAFF)
    assert client.get("/v1/me/creator", headers=ARTIST).json()["creator"]["decisionNote"].startswith("Please add")
    assert client.post("/v1/creators", json=APPLY, headers=ARTIST).json()["creator"]["status"] == "waiting"


def test_accepting_the_terms_is_recorded_once_per_version(world):
    assert client.get("/v1/terms").json()["version"] == creators.TERMS_VERSION
    assert client.post("/v1/me/terms", json={"version": 1}, headers=ARTIST).status_code == 201
    assert client.post("/v1/me/terms", json={"version": 1}, headers=ARTIST).status_code == 201
    assert len(world["terms_acceptances"]) == 1 and world["terms_acceptances"][0]["user_id"] == "u-artist"
    assert client.post("/v1/me/terms", json={"version": 99}, headers=ARTIST).status_code == 422
    assert client.post("/v1/me/terms", json={"version": 1}).status_code in (401, 403)

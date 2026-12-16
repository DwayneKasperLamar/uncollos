"""Claims: a person says a piece in the shop is theirs and sends proof; staff decide; a super admin records what was agreed. Plus
"Report this piece". No amount or percentage ever reaches the app."""

import uuid
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app import audit, catalogue, claims, cloudinary_store, db, mailer, notices
from app.deps import auth
from app.main import app
from tests.test_orders import matches as base_matches

client = TestClient(app)
now = lambda: datetime.now(timezone.utc).isoformat()  # noqa: E731
STAFF = {"Authorization": "Bearer staff"}
BOSS = {"Authorization": "Bearer boss"}
ADA = {"Authorization": "Bearer ada"}
BOB = {"Authorization": "Bearer bob"}
PIECE = "61111111-1111-1111-1111-111111111111"
PIECE2 = "62222222-2222-2222-2222-222222222222"
CREATOR = "63333333-3333-3333-3333-333333333333"


def matches(row, params):
    for key, want in params.items():
        if want.startswith("neq.") and str(row.get(key)) == want[4:]:
            return False
    return base_matches(row, {k: v for k, v in params.items() if not v.startswith("neq.")})


@pytest.fixture(autouse=True)
def world(monkeypatch):
    tables = {
        "artworks": [{"id": PIECE, "title": "Harbour", "image_url": None, "status": "live", "kind": "print", "creator_id": None, "creator_name": "Unknown", "owner_verified": False},
                     {"id": PIECE2, "title": "Dunes", "image_url": None, "status": "live", "kind": "print", "creator_id": None, "creator_name": "Unknown", "owner_verified": False}],
        "claims": [], "claim_proofs": [], "piece_reports": [], "creators": [], "admin_audit": [],
    }

    def select(table, params):
        rows = [dict(r) for r in tables[table] if matches(r, params)]
        return rows[: int(params.get("limit", 1000))]

    def insert(table, row, explain=False):
        defaults = {"claims": {"note": "", "outcome": None, "agreed_terms": ""}, "piece_reports": {"status": "open"}}.get(table, {})
        new = {"id": str(uuid.uuid4()), "created_at": now(), **defaults, **row}
        tables[table].append(new)
        return dict(new)

    def update(table, params, patch):
        hit = [r for r in tables[table] if matches(r, params)]
        for r in hit:
            r.update(patch)
        return [dict(r) for r in hit]

    users = {"staff": {"id": "s1", "email": "admin@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"},
             "boss": {"id": "s2", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"},
             "ada": {"id": "u-ada", "email": "ada@example.test"}, "bob": {"id": "u-bob", "email": "bob@example.test"}}
    told, mails, destroyed, alerts = [], [], [], []
    monkeypatch.setattr(auth, "_get_user", lambda token: users[token])
    monkeypatch.setattr(auth.team, "role_of", lambda email: {"boss@uncollos.test": "super_admin", "admin@uncollos.test": "admin"}.get((email or "").lower()), raising=False)
    monkeypatch.setattr(db, "select", select)
    monkeypatch.setattr(db, "insert", insert)
    monkeypatch.setattr(db, "update", update)
    monkeypatch.setattr(db, "table_exists", lambda name: True)
    monkeypatch.setattr(db, "column_exists", lambda table, column: True)
    monkeypatch.setattr(audit, "available", lambda: True)
    monkeypatch.setattr(catalogue, "clear_cache", lambda: None)
    monkeypatch.setattr(cloudinary_store, "upload", lambda kind, name, data, ctype, private=False: {"url": f"https://x.test/{name}", "public_id": f"Uncollos/{kind}/{name}"})
    monkeypatch.setattr(cloudinary_store, "destroy", lambda public_id, private=False: destroyed.append(public_id))
    monkeypatch.setattr(cloudinary_store, "private_link", lambda public_id, ext, seconds=600: f"https://signed.test/{public_id}.{ext}")
    monkeypatch.setattr(notices, "tell", lambda user_id, kind, title, body="", order_id=None: told.append((user_id, title, body)))
    monkeypatch.setattr(notices, "push_staff", lambda title, body, data: alerts.append(title) or 0)
    monkeypatch.setattr(mailer, "send", lambda to, subject, text: mails.append((to, subject)) or True)
    tables["_told"], tables["_mails"], tables["_destroyed"], tables["_alerts"] = told, mails, destroyed, alerts
    return tables


def claim(piece=PIECE, headers=ADA, proofs=1, owner="true", statement="I painted this in 2019 and posted it on my page.", legal="Ada Okafor"):
    files = [("proofs", (f"cert{i}.pdf", b"%PDF-1.4 test", "application/pdf")) for i in range(proofs)]
    return client.post(f"/v1/artworks/{piece}/claim", data={"legalName": legal, "creditName": "Ada O.", "statement": statement, "owner": owner}, files=files or None, headers=headers)


def test_a_claim_needs_proof_a_name_a_statement_and_the_owner_promise(world):
    assert claim(proofs=0).status_code == 422
    assert claim(owner="false").status_code == 422
    assert claim(legal="A").status_code == 422
    assert claim(statement="mine").status_code == 422
    assert world["claims"] == []


def test_a_claim_is_saved_for_review_with_private_proof_and_the_team_is_told(world):
    res = claim()
    assert res.status_code == 201, res.text
    got = res.json()
    assert got["status"] == "review" and got["pieceTitle"] == "Harbour" and got["outcome"] is None
    assert world["claim_proofs"][0]["public_id"].startswith("Uncollos/proofs/")
    assert world["_alerts"] and world["_mails"][0][0] == "content@uncollos.site"
    assert [c["id"] for c in client.get("/v1/me/claims", headers=ADA).json()] == [got["id"]]
    assert client.get("/v1/me/claims", headers=BOB).json() == []


def test_the_same_person_cannot_claim_a_piece_twice_and_the_screen_says_so(world):
    claim()
    assert claim().status_code == 409
    can = client.get(f"/v1/artworks/{PIECE}/claim", headers=ADA).json()
    assert can["canClaim"] is False and can["mine"]["status"] == "review"
    assert client.get(f"/v1/artworks/{PIECE}/claim", headers=BOB).json()["canClaim"] is True


def test_a_creators_own_piece_a_hidden_piece_and_a_verified_piece_cannot_be_claimed(world):
    world["artworks"][0]["creator_id"] = CREATOR
    assert claim().status_code == 409
    world["artworks"][0]["creator_id"] = None
    world["artworks"][0]["owner_verified"] = True
    assert claim().status_code == 409
    world["artworks"][0]["owner_verified"], world["artworks"][0]["status"] = False, "draft"
    assert claim().status_code == 404
    assert claim(piece="not-an-id").status_code == 404


def test_one_person_cannot_hold_more_than_ten_claims(world):
    for i in range(10):
        world["artworks"].append({"id": str(uuid.uuid4()), "title": f"P{i}", "status": "live", "creator_id": None, "owner_verified": False})
        assert claim(piece=world["artworks"][-1]["id"]).status_code == 201
    assert claim().status_code == 429


def test_two_claims_on_one_piece_are_both_marked_disputed_and_each_claimant_is_told(world):
    first = claim().json()
    second = claim(headers=BOB, legal="Bob Eze").json()
    assert second["status"] == "disputed"
    assert {c["status"] for c in world["claims"]} == {"disputed"}
    assert any(u == "u-ada" and "Someone else" in body for u, _t, body in world["_told"])
    # staff cannot accept one while the other is open
    res = client.post(f"/v1/atelier/claims/{first['id']}/decision", json={"decision": "accept"}, headers=STAFF)
    assert res.status_code == 409
    assert client.post(f"/v1/atelier/claims/{second['id']}/decision", json={"decision": "decline", "note": "The date on your document is later than the picture."}, headers=STAFF).status_code == 200
    assert client.post(f"/v1/atelier/claims/{first['id']}/decision", json={"decision": "accept"}, headers=STAFF).status_code == 200
    assert world["artworks"][0]["owner_verified"] is True


def test_staff_open_the_proof_through_a_short_link_and_it_is_logged(world):
    got = claim().json()
    detail = client.get(f"/v1/atelier/claims/{got['id']}", headers=STAFF).json()
    assert detail["legalName"] == "Ada Okafor" and detail["email"] == "ada@example.test" and len(detail["proofs"]) == 1
    link = client.get(f"/v1/atelier/claims/proofs/{detail['proofs'][0]['id']}/link", headers=STAFF).json()["url"]
    assert link.startswith("https://signed.test/Uncollos/proofs/")
    assert any("Opened a claimant" in a["action"] for a in world["admin_audit"])
    assert client.get(f"/v1/atelier/claims/{got['id']}", headers=ADA).status_code == 404


def test_accepting_marks_the_piece_owner_verified_and_tells_the_claimant(world):
    got = claim().json()
    res = client.post(f"/v1/atelier/claims/{got['id']}/decision", json={"decision": "accept"}, headers=STAFF)
    assert res.status_code == 200 and res.json()["status"] == "accepted" and res.json()["ownerVerified"] is True
    assert ("u-ada", "Your claim was accepted") in [(u, t) for u, t, _b in world["_told"]]
    assert client.get(f"/v1/atelier/claims/{got['id']}", headers=STAFF).json()["status"] == "accepted"
    assert client.get(f"/v1/artworks/{PIECE}/claim", headers=BOB).json()["canClaim"] is False


def test_asking_for_more_and_declining_need_a_note_and_decline_clears_the_mark(world):
    got = claim().json()
    assert client.post(f"/v1/atelier/claims/{got['id']}/decision", json={"decision": "more"}, headers=STAFF).status_code == 422
    assert client.post(f"/v1/atelier/claims/{got['id']}/decision", json={"decision": "more", "note": "Send the original file's date."}, headers=STAFF).json()["status"] == "more"
    client.post(f"/v1/atelier/claims/{got['id']}/decision", json={"decision": "accept"}, headers=STAFF)
    assert world["artworks"][0]["owner_verified"] is True
    assert client.post(f"/v1/atelier/claims/{got['id']}/decision", json={"decision": "decline"}, headers=STAFF).status_code == 422
    done = client.post(f"/v1/atelier/claims/{got['id']}/decision", json={"decision": "decline", "note": "We could not match the documents."}, headers=STAFF)
    assert done.status_code == 200 and world["artworks"][0]["owner_verified"] is False
    assert client.post(f"/v1/atelier/claims/{got['id']}/decision", json={"decision": "accept"}, headers=STAFF).status_code == 409  # already settled
    assert claim().status_code == 201  # a declined claim may be made again, with better proof


def test_only_a_super_admin_records_what_was_agreed_and_only_after_acceptance(world):
    got = claim().json()
    body = {"outcome": "credit", "terms": "Credit under her chosen name on the piece page.", "note": "Your name now shows."}
    assert client.post(f"/v1/atelier/claims/{got['id']}/agree", json=body, headers=BOSS).status_code == 409  # not accepted yet
    client.post(f"/v1/atelier/claims/{got['id']}/decision", json={"decision": "accept"}, headers=STAFF)
    assert client.post(f"/v1/atelier/claims/{got['id']}/agree", json=body, headers=STAFF).status_code == 403
    assert client.post(f"/v1/atelier/claims/{got['id']}/agree", json={**body, "terms": "ok"}, headers=BOSS).status_code == 422
    res = client.post(f"/v1/atelier/claims/{got['id']}/agree", json=body, headers=BOSS)
    assert res.status_code == 200 and res.json()["status"] == "agreed"
    assert world["artworks"][0]["creator_name"] == "Ada O."


def test_the_app_never_sees_the_agreed_words_or_any_amount(world):
    got = claim().json()
    client.post(f"/v1/atelier/claims/{got['id']}/decision", json={"decision": "accept"}, headers=STAFF)
    client.post(f"/v1/atelier/claims/{got['id']}/agree", json={"outcome": "royalty", "terms": "A share of each sale, agreed by phone on the 3rd.", "note": "Thank you."}, headers=BOSS)
    mine = client.get("/v1/me/claims", headers=ADA).json()[0]
    assert mine["status"] == "agreed" and mine["outcome"] == "royalty" and "royalty" in mine["outcomeWords"]
    assert "agreedTerms" not in mine and "A share" not in str(mine)
    assert world["claims"][0]["agreed_terms"].startswith("A share")  # kept for staff


def test_withdraw_takes_the_piece_out_and_show_needs_an_accepted_creator(world):
    a = claim().json()
    client.post(f"/v1/atelier/claims/{a['id']}/decision", json={"decision": "accept"}, headers=STAFF)
    terms = "Shown with her name and not sold, as agreed in writing."
    assert client.post(f"/v1/atelier/claims/{a['id']}/agree", json={"outcome": "show", "terms": terms}, headers=BOSS).status_code == 409
    world["creators"].append({"id": CREATOR, "user_id": "u-ada", "artist_name": "Ada Okafor", "status": "accepted"})
    assert client.post(f"/v1/atelier/claims/{a['id']}/agree", json={"outcome": "show", "terms": terms}, headers=BOSS).status_code == 200
    row = world["artworks"][0]
    assert row["kind"] == "showcase" and row["creator_id"] == CREATOR and row["creator_stage"] == "showcase"
    b = claim(piece=PIECE2).json()
    client.post(f"/v1/atelier/claims/{b['id']}/decision", json={"decision": "accept"}, headers=STAFF)
    client.post(f"/v1/atelier/claims/{b['id']}/agree", json={"outcome": "withdraw", "terms": "Taken down at her request, in writing."}, headers=BOSS)
    assert world["artworks"][1]["status"] == "draft"


def test_staff_can_hide_the_piece_while_a_claim_is_looked_at(world):
    got = claim().json()
    assert client.post(f"/v1/atelier/claims/{got['id']}/hide", headers=STAFF).status_code == 200
    assert world["artworks"][0]["status"] == "draft"


def test_anyone_signed_in_can_report_a_piece_once_and_staff_hide_or_dismiss(world):
    assert client.post(f"/v1/artworks/{PIECE}/report", json={"reason": "bad"}, headers=BOB).status_code == 422
    assert client.post(f"/v1/artworks/{PIECE}/report", json={"reason": "rights", "details": "This is my painting."}, headers=BOB).status_code == 201
    assert client.post(f"/v1/artworks/{PIECE}/report", json={"reason": "rights"}, headers=BOB).status_code == 201  # again: no second row
    assert len(world["piece_reports"]) == 1 and world["_alerts"]
    listed = client.get("/v1/atelier/claims", headers=STAFF).json()
    assert listed["ready"] is True and listed["reports"][0]["reason"] == "rights" and listed["reports"][0]["pieceTitle"] == "Harbour"
    rid = listed["reports"][0]["id"]
    assert client.post(f"/v1/atelier/reports/{rid}", json={"action": "hide"}, headers=STAFF).status_code == 200
    assert world["artworks"][0]["status"] == "draft" and world["piece_reports"][0]["status"] == "done"
    assert client.post(f"/v1/artworks/{PIECE2}/report", json={"reason": "nudity"}, headers={}).status_code in (401, 403)


def test_before_the_migration_runs_claims_answer_plainly(world, monkeypatch):
    monkeypatch.setattr(db, "table_exists", lambda name: False)
    assert client.get("/v1/me/claims", headers=ADA).json() == []
    assert client.get(f"/v1/artworks/{PIECE}/claim", headers=ADA).json()["canClaim"] is False
    assert claim().status_code == 409
    assert client.get("/v1/atelier/claims", headers=STAFF).json()["ready"] is False


def test_the_claim_texts_state_no_amounts():
    for text in list(claims.OUTCOME_WORDS.values()) + list(claims.STATUS_WORDS.values()):
        assert "%" not in text and "₦" not in text and not any(ch.isdigit() for ch in text)

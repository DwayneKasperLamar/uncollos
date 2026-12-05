"""Naming artworks with AI: the fal.ai call (faked), cleaning of what it says, the Atelier endpoints and settings."""

import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app import ai_naming, db
from app.config import settings
from app.deps import auth
from app.main import app

client = TestClient(app)
STAFF = {"Authorization": "Bearer staff-token"}
ART = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
JPEG = b"\xff\xd8\xff\xe0fake-jpeg-bytes"
IMG = "https://res.cloudinary.com/demo/image/upload/v1/Uncollos/artworks/x.jpg"


def answer(title="Calm Harbour", tags=("harbour", "dusk", "boats"), **extra):
    return {"output": json.dumps({"title": title, "tags": list(tags)}), "usage": {"prompt_tokens": 850, "completion_tokens": 50, "total_tokens": 900, "cost": 0.0005}, **extra}


class Fal:
    """Stands in for fal.ai's vision endpoint."""

    def __init__(self):
        self.calls = []
        self.reply = (200, answer())

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.calls.append((str(request.url), dict(request.headers), json.loads(request.content)))
        return httpx.Response(self.reply[0], json=self.reply[1]) if isinstance(self.reply[1], dict) else httpx.Response(self.reply[0], text=self.reply[1])


@pytest.fixture
def fw(monkeypatch):
    f = Fal()
    monkeypatch.setattr(ai_naming, "_client", httpx.Client(transport=httpx.MockTransport(f.handler)))
    monkeypatch.setattr(settings, "fal_key", "fal-test-key")
    monkeypatch.setattr(settings, "fal_model", "google/gemini-2.5-flash")
    return f


@pytest.fixture
def world(monkeypatch, fw):
    """A staff sign-in, one artwork row, an app_settings table; everything saved is recorded."""
    users = {"staff-token": {"id": "u1", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"}}
    monkeypatch.setattr(auth, "_get_user", lambda t: users[t] if t in users else (_ for _ in ()).throw(auth.HTTPException(status_code=401, detail="Sign in required")))
    w = type("W", (), {})()
    w.row = {"id": ART, "title": "IMG_8841", "tags": ["warm"], "ratio_w": 3, "ratio_h": 4, "image_url": IMG, "creator_name": "[Creator name]", "status": "draft",
             "kind": "print", "sort_order": 0, "width_px": 1800, "height_px": 2400, "created_at": "2026-12-05T10:00:00Z", "category_id": "c1",
             "categories": {"name": "Seascapes"}, "title_by": "upload", "staff_code": 412}
    w.settings_row, w.updated, w.upserts = None, [], []

    def select(table, params):
        if table == "app_settings":
            return [{"value": w.settings_row}] if w.settings_row is not None else []
        if table == "artworks":
            return [w.row] if params.get("id", f"eq.{ART}") == f"eq.{ART}" else []
        return []

    def update(table, params, patch):
        w.updated.append(patch)
        w.row = {**w.row, **patch}
        return [w.row]

    def upsert(table, row, on_conflict):
        w.upserts.append((table, row, on_conflict))
        w.settings_row = row["value"]
        return row

    monkeypatch.setattr(db, "select", select)
    monkeypatch.setattr(db, "update", update)
    monkeypatch.setattr(db, "upsert", upsert)
    return w


# ---- does a title still look like a file name? ---------------------------------------------------------

@pytest.mark.parametrize("title", ["IMG_8841", "Img 8841", "DSC00457", "a3f9c2e1b7", "A3f9c2e1b7", "20241205 1432", "Screenshot 2026-12-01", "PXL_20260101_123456789", "Untitled 3", "1234", "D4e1d690 0351 11f0 9a43 0242ac120002", "F84e4a00 0351 11f0", "d57e3da0 0351 11f0 8c11"])
def test_file_codes_need_a_name(title):
    assert ai_naming.looks_like_code(title)


@pytest.mark.parametrize("title", ["Calm Harbour", "Red Squares", "Two Moons", "Harbour Lights", "Golden Hour", "Bauhaus Album", "Dead Sea", "Bad Dad 1"])
def test_real_names_do_not(title):
    assert not ai_naming.looks_like_code(title)


# ---- cleaning what the AI says -------------------------------------------------------------------------

def test_banned_words_are_removed_from_titles():
    assert ai_naming.clean_title("Calm Harbour Photo") == "Calm Harbour"
    assert "photo" not in ai_naming.clean_title("Sunset Photograph").lower()
    assert ai_naming.clean_title('"Quiet Sea"') == "Quiet Sea"
    assert len(ai_naming.clean_title("x" * 200)) <= 80


def test_tags_are_plain_lower_case_and_capped():
    tags = ai_naming.clean_tags(["Harbour", "harbour", "DUSK!", "photo", "a", "b", "c", "d", "e", "f"])
    assert tags[0] == "harbour" and "dusk" in tags and "photo" not in tags and len(tags) <= 6


def test_answer_with_extra_words_around_the_json_still_parses():
    assert ai_naming.parse_answer('Sure! ```json\n{"title": "Red Fox", "tags": ["fox"]}\n```') == ("Red Fox", ["fox"])


@pytest.mark.parametrize("text", ["no json here", "{not json}", "[1, 2]", '{"title": "", "tags": []}', '{"title": "photo", "tags": []}'])
def test_unusable_answers_are_plain_errors(text):
    with pytest.raises(ai_naming.AiError) as e:
        ai_naming.parse_answer(text)
    assert e.value.status_code == 502


def test_a_cloudinary_picture_is_asked_for_small():
    assert "/upload/w_640,c_limit" in ai_naming.thumb_url(IMG)
    assert ai_naming.thumb_url("https://elsewhere.test/a.jpg") == "https://elsewhere.test/a.jpg"


def test_model_names_lose_stray_spaces_and_nothing_else():
    assert ai_naming.normalise_model(" google/gemini-2.5-flash ") == "google/gemini-2.5-flash"
    assert ai_naming.normalise_model("qwen / x") == "qwen/x"


# ---- the call ------------------------------------------------------------------------------------------

def test_the_request_is_what_fal_expects(fw):
    got = ai_naming.name_picture(IMG, "Seascapes", ai_naming.AiSettings(model="google/gemini-2.5-flash"))
    url, headers, body = fw.calls[0]
    assert url == "https://fal.run/openrouter/router/vision" and headers["authorization"] == "Key fal-test-key"
    assert body["model"] == "google/gemini-2.5-flash" and "response_format" not in body
    assert body["image_urls"] == [ai_naming.thumb_url(IMG)] and "/upload/w_640" in body["image_urls"][0]  # the small copy, not the 1600 px one
    assert "Seascapes" in body["prompt"] and "Never use the words photo" in body["system_prompt"] and "JSON" in body["system_prompt"]
    assert (got.title, got.tags, got.tokens, got.cost) == ("Calm Harbour", ["harbour", "dusk", "boats"], 900, 0.0005)


def test_an_answer_with_no_output_is_a_plain_error(fw):
    fw.reply = (200, {"nothing": "here"})
    with pytest.raises(ai_naming.AiError) as e:
        ai_naming.name_picture(IMG, "", ai_naming.AiSettings(model="m"))
    assert e.value.status_code == 502 and "expected shape" in e.value.detail


def test_no_key_says_so(fw, monkeypatch):
    monkeypatch.setattr(settings, "fal_key", "")
    with pytest.raises(ai_naming.AiError) as e:
        ai_naming.name_picture(IMG, "", ai_naming.AiSettings(model="m"))
    assert e.value.status_code == 503 and "FAL_KEY" in e.value.detail and not fw.calls


def test_no_model_says_so(fw):
    with pytest.raises(ai_naming.AiError) as e:
        ai_naming.name_picture(IMG, "", ai_naming.AiSettings(model=""))
    assert e.value.status_code == 503 and "model" in e.value.detail.lower()


@pytest.mark.parametrize("status,expect", [(401, "refused the key"), (403, "refused the key"), (404, "does not know the model"), (429, "busy"), (500, "could not name")])
def test_fal_failures_become_plain_messages(fw, status, expect):
    fw.reply = (status, {"detail": "x"})
    with pytest.raises(ai_naming.AiError) as e:
        ai_naming.name_picture(IMG, "", ai_naming.AiSettings(model="m"))
    assert expect in e.value.detail and "fal-test-key" not in e.value.detail


# ---- the Atelier endpoints -----------------------------------------------------------------------------

def test_a_long_name_is_cut_to_three_words_and_never_ends_on_a_linking_word():
    assert ai_naming.clean_title("Yellow Circle With Squares") == "Yellow Circle"
    assert ai_naming.clean_title("Red Sofa Under Print") == "Red Sofa Under"
    assert ai_naming.clean_title("Golden Hour") == "Golden Hour"
    assert "Never use more than 3 words" not in ai_naming.DEFAULT_RULES and "2 words" in ai_naming.LENGTH_RULE and "never more" in ai_naming.LENGTH_RULE


def test_naming_saves_title_tags_and_who(world):
    r = client.post(f"/v1/atelier/artworks/{ART}/ai-name", headers=STAFF)
    assert r.status_code == 200
    out = r.json()
    assert out["named"] is True and out["artwork"]["title"] == "Seascapes - Calm Harbour" and out["artwork"]["titleBy"] == "ai"
    assert out["artwork"]["code"] == "UN-000412" and out["artwork"]["needsName"] is False
    assert world.updated[0]["tags"][:3] == ["harbour", "dusk", "boats"] and "warm" in world.updated[0]["tags"]


def test_a_title_a_person_typed_is_never_overwritten(world, fw):
    world.row["title_by"] = "staff"
    out = client.post(f"/v1/atelier/artworks/{ART}/ai-name", headers=STAFF).json()
    assert out["named"] is False and not world.updated and not fw.calls
    forced = client.post(f"/v1/atelier/artworks/{ART}/ai-name", headers=STAFF, json={"force": True}).json()
    assert forced["named"] is True and world.updated


def test_a_failed_name_changes_nothing(world, fw):
    fw.reply = (500, {})
    assert client.post(f"/v1/atelier/artworks/{ART}/ai-name", headers=STAFF).status_code == 502
    assert not world.updated


def test_the_test_button_saves_nothing(world):
    got = client.post("/v1/atelier/ai/test", headers=STAFF).json()  # a test never saves
    assert got["title"] == "Calm Harbour" and not world.updated


def test_a_staff_edit_of_the_title_marks_it_typed(monkeypatch, world):
    seen = {}
    monkeypatch.setattr(db, "update", lambda t, p, patch: (seen.update(patch), [{**world.row, **patch}])[1])
    r = client.patch(f"/v1/atelier/artworks/{ART}", headers=STAFF, json={"title": "My Own Name"})
    assert r.status_code == 200 and seen["title_by"] == "staff" and r.json()["titleBy"] == "staff"


@pytest.mark.parametrize("method,path", [("post", f"/v1/atelier/artworks/{ART}/ai-name"), ("get", "/v1/atelier/ai"), ("patch", "/v1/atelier/ai"), ("post", "/v1/atelier/ai/test")])
def test_strangers_get_not_found(world, method, path):
    assert getattr(client, method)(path).status_code == 404


def test_unknown_artwork_is_not_found(world):
    assert client.post("/v1/atelier/artworks/not-an-id/ai-name", headers=STAFF).status_code == 404


# ---- settings ------------------------------------------------------------------------------------------

def test_settings_start_from_the_defaults_and_never_show_the_key(world):
    out = client.get("/v1/atelier/ai", headers=STAFF).json()
    assert out["keyFound"] is True and out["model"] == "google/gemini-2.5-flash" and out["perBatch"] == 8 and out["auto"] is True and out["rules"] == out["defaultRules"]
    assert "fal-test-key" not in json.dumps(out)


def test_settings_save_and_are_used(world, fw):
    r = client.patch("/v1/atelier/ai", headers=STAFF, json={"model": "other/model-x", "per_batch": 4, "auto": True, "rules": "Name it in French."})
    assert r.status_code == 200
    out = r.json()
    assert out["model"] == "other/model-x" and out["perBatch"] == 4 and out["auto"] is True and out["rules"] == "Name it in French."
    assert world.upserts[0][2] == "key"
    client.post(f"/v1/atelier/artworks/{ART}/ai-name", headers=STAFF)
    assert fw.calls[-1][2]["model"] == "other/model-x" and "Name it in French." in fw.calls[-1][2]["system_prompt"]


def test_a_partial_change_keeps_the_rest(world):
    client.patch("/v1/atelier/ai", headers=STAFF, json={"auto": True})
    out = client.patch("/v1/atelier/ai", headers=STAFF, json={"per_batch": 2}).json()
    assert out["auto"] is True and out["perBatch"] == 2 and out["model"] == "google/gemini-2.5-flash"


@pytest.mark.parametrize("body", [{}, {"per_batch": 0}, {"per_batch": 17}, {"rules": "x" * 1600}])
def test_bad_settings_are_refused(world, body):
    assert client.patch("/v1/atelier/ai", headers=STAFF, json=body).status_code == 422


def test_saving_before_the_migration_is_run_says_what_to_do(world, monkeypatch):
    monkeypatch.setattr(db, "table_exists", lambda t: False)
    r = client.patch("/v1/atelier/ai", headers=STAFF, json={"auto": True})
    assert r.status_code == 409 and "0006" in r.json()["detail"]
    got = client.get("/v1/atelier/ai", headers=STAFF).json()
    assert got["canSave"] is False and got["model"] == "google/gemini-2.5-flash"  # still works from Railway Variables


# ---- naming a group while a folder uploads, with the rest of the folder for context -----------------------

SMALL = "data:image/jpeg;base64,/9j/4AAQSkZJRg=="


def batch_answer(*items, **extra):
    return {"output": json.dumps({"items": [{"n": n, "title": t, "tags": tags} for n, t, tags in items]}), "usage": {"total_tokens": 1500, "cost": 0.001}, **extra}


def test_batch_answers_are_read_leniently_and_bad_entries_dropped():
    text = 'Here you go: {"items": [{"n": 1, "title": "Red Sofa Photo", "tags": ["sofa"]}, {"n": 1, "title": "Dupe"}, {"n": 9, "title": "Too far"}, {"n": 2, "title": ""}, "junk", {"n": true, "title": "Bool"}]}'
    assert ai_naming.parse_batch(text, 3) == {1: ("Red Sofa", ["sofa"])}


@pytest.mark.parametrize("text", ["nothing", "{not json}", '{"items": "no"}', "[1]"])
def test_batch_answers_that_are_not_a_list_are_plain_errors(text):
    with pytest.raises(ai_naming.AiError) as e:
        ai_naming.parse_batch(text, 2)
    assert e.value.status_code == 502


def test_a_batch_sends_the_pictures_then_the_context_and_tells_the_ai_about_the_folder(world, fw):
    fw.reply = (200, batch_answer((1, "Red Sofa", ["sofa"]), (2, "Teal Poster", ["poster", "teal"])))
    r = client.post("/v1/atelier/ai/name-batch", headers=STAFF, json={"folder": "Bauhaus Album", "pictures": [{"key": "a", "image": SMALL}, {"key": "b", "image": SMALL + "AA"}, {"key": "c", "image": SMALL + "BB"}],
                                                                       "context": [SMALL + "CC"], "already": ["Earlier Title"]})
    assert r.status_code == 200, r.text
    body = fw.calls[-1][2]
    assert body["image_urls"] == [SMALL, SMALL + "AA", SMALL + "BB", SMALL + "CC"] and "response_format" not in body
    prompt = body["system_prompt"]
    assert 'called "Bauhaus Album"' in prompt and "first 3 pictures" in prompt and "1 pictures after them" in prompt and "Earlier Title" in prompt and "Never use the words photo" in prompt
    out = r.json()
    assert [(x["key"], x["title"]) for x in out["results"]] == [("a", "Bauhaus - Red Sofa"), ("b", "Bauhaus - Teal Poster")]
    assert out["missing"] == ["c"] and out["tokens"] == 1500 and out["cost"] == 0.001


def test_a_batch_refuses_anything_that_is_not_a_small_jpeg(world):
    for bad in ["https://evil.test/x.jpg", "data:image/png;base64,AAAA", "data:image/jpeg;base64,AA AA"]:
        r = client.post("/v1/atelier/ai/name-batch", headers=STAFF, json={"pictures": [{"key": "a", "image": bad}]})
        assert r.status_code == 422, bad
    too_many = [{"key": str(i), "image": SMALL} for i in range(13)]
    assert client.post("/v1/atelier/ai/name-batch", headers=STAFF, json={"pictures": too_many}).status_code == 422


def test_a_batch_without_the_key_says_so_and_is_staff_only(world, fw, monkeypatch):
    assert client.post("/v1/atelier/ai/name-batch", json={"pictures": [{"key": "a", "image": SMALL}]}).status_code == 404
    monkeypatch.setattr(settings, "fal_key", "")
    r = client.post("/v1/atelier/ai/name-batch", headers=STAFF, json={"pictures": [{"key": "a", "image": SMALL}]})
    assert r.status_code == 503 and "FAL_KEY" in r.json()["detail"] and not fw.calls


def test_the_settings_carry_the_model_list_for_the_dropdown(world):
    out = client.get("/v1/atelier/ai", headers=STAFF).json()
    assert out["models"][0] == {"id": "google/gemini-2.5-flash", "label": "Gemini 2.5 Flash", "note": "fal's own example"} and len(out["models"]) >= 5

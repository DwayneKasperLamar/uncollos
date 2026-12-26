"""The Atelier (staff) endpoints, with Supabase (sign-in, database) and Cloudinary (photo storage) faked."""

import io

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import catalogue, cloudinary_store, db
from app.deps import auth
from app.main import app
from tests.test_catalogue import TABLES

client = TestClient(app)
STAFF = {"Authorization": "Bearer staff-token"}
CAT_A, CAT_B = "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"
ART = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"


def jpeg(size=(1800, 2400)):
    buf = io.BytesIO()
    Image.new("RGB", size, (200, 110, 60)).save(buf, "JPEG")
    return buf.getvalue()


class Fake:
    def __init__(self):
        self.uploads, self.removed, self.inserted, self.updated = [], [], [], []
        self.fail_insert = False
        self.category_rows = [{"id": CAT_A, "name": "Landscape", "sort_order": 0}, {"id": CAT_B, "name": "Minimal", "sort_order": 1}]


@pytest.fixture
def fake(monkeypatch):
    f = Fake()
    users = {"staff-token": {"id": "u1", "email": "Boss@Uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"}}
    monkeypatch.setattr(auth, "_get_user", lambda t: users[t] if t in users else (_ for _ in ()).throw(auth.HTTPException(status_code=401, detail="Sign in required")))

    def select(table, params):
        if table == "categories":
            if "id" in params:
                return [r for r in f.category_rows if r["id"] == params["id"][3:]]
            return f.category_rows
        if table == "artworks":
            return []
        return {**TABLES}[table]

    def insert(table, row, explain=False):
        if f.fail_insert:
            raise auth.HTTPException(status_code=503, detail="Could not save. Try again.")
        f.inserted.append((table, row))
        return {**row, "id": row.get("id", "new-id"), "sort_order": row.get("sort_order", 0), "created_at": "2026-12-05T10:00:00Z", "tags": row.get("tags", []),
                "image_url": row.get("image_url"), "creator_name": row.get("creator_name", ""), "status": row.get("status", "draft"),
                "ratio_w": row.get("ratio_w", 1), "ratio_h": row.get("ratio_h", 1), "category_id": row.get("category_id", CAT_A), "title": row.get("title", "")}

    def update(table, params, patch):
        f.updated.append((table, params, patch))
        if params["id"] != f"eq.{ART}":
            return []
        return [{"id": ART, "title": patch.get("title", "Old"), "tags": patch.get("tags", []), "ratio_w": 3, "ratio_h": 4, "image_url": "https://x/y.jpg", "creator_name": "[Creator name]",
                 "status": patch.get("status", "draft"), "kind": patch.get("kind", "print"), "sort_order": 0, "width_px": 1800, "height_px": 2400, "created_at": "2026-12-05T10:00:00Z",
                 "category_id": patch.get("category_id", CAT_A), "categories": {"name": "Landscape"}}]

    monkeypatch.setattr(db, "select", select)
    monkeypatch.setattr(db, "insert", insert)
    monkeypatch.setattr(db, "update", update)

    def store_upload(kind, name, data, ctype, private=False):
        f.uploads.append((kind, name, ctype, len(data), private))
        return {"url": f"https://res.cloudinary.com/demo/image/upload/v1/Uncollos/{kind}/{name}.jpg", "public_id": f"Uncollos/{kind}/{name}"}

    monkeypatch.setattr(cloudinary_store, "upload", store_upload)
    monkeypatch.setattr(cloudinary_store, "destroy", lambda public_id, private=False: f.removed.append((public_id, private)))
    catalogue.clear_cache()
    yield f
    catalogue.clear_cache()


def upload(data=None, **over):
    form = {"title": "Harmattan Sun", "category_id": CAT_A, "tags": "Sunset, warm", "creator_name": "", "publish": "false", **over}
    return client.post("/v1/atelier/artworks", headers=STAFF, data=form, files={"file": ("sun.jpg", data if data is not None else jpeg(), "image/jpeg")})


# ---- who gets in ---------------------------------------------------------------------------------------

@pytest.mark.parametrize("path", ["/v1/atelier/artworks", "/v1/atelier/categories"])
def test_no_token_is_not_found(fake, path):
    assert client.get(path).status_code == 404


def test_a_token_supabase_refuses_is_not_found(fake):
    assert client.get("/v1/atelier/artworks", headers={"Authorization": "Bearer nonsense"}).status_code == 404


def test_a_signed_in_stranger_is_not_found(fake, monkeypatch):
    monkeypatch.setattr(auth, "_get_user", lambda t: {"id": "u9", "email": "buyer@example.com", "email_confirmed_at": "2026-12-01T00:00:00Z"})
    assert client.get("/v1/atelier/artworks", headers=STAFF).status_code == 404


def test_a_staff_email_that_is_not_confirmed_is_not_found(fake, monkeypatch):
    monkeypatch.setattr(auth, "_get_user", lambda t: {"id": "u1", "email": "boss@uncollos.test", "email_confirmed_at": None})
    assert client.get("/v1/atelier/artworks", headers=STAFF).status_code == 404


def test_staff_email_matching_ignores_capital_letters_and_spaces_in_the_list(fake, monkeypatch):
    monkeypatch.setattr(auth, "_get_user", lambda t: {"id": "u2", "email": "second@uncollos.test", "email_confirmed_at": "x"})
    assert client.get("/v1/atelier/categories", headers=STAFF).status_code == 200


def test_supabase_being_down_is_503_not_not_found(fake, monkeypatch):
    def boom(*a, **k):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(auth.httpx, "get", boom)
    monkeypatch.undo()  # _get_user is the real one again for this test, only httpx is broken
    monkeypatch.setattr(auth.httpx, "get", boom)
    assert client.get("/v1/atelier/categories", headers=STAFF).status_code == 503


def test_the_atelier_endpoints_are_not_in_the_public_api_map():
    assert not any(p.startswith("/v1/atelier") for p in app.openapi()["paths"])


# ---- uploading ------------------------------------------------------------------------------------------

def test_an_upload_is_stored_twice_then_saved_as_a_draft(fake):
    resp = upload()
    assert resp.status_code == 201, resp.text
    body = resp.json()
    # the shown copy is public, the original is private; both are named by the picture's id
    assert [(kind, c, private) for kind, _, c, _, private in fake.uploads] == [("artworks", "image/jpeg", False), ("originals", "image/jpeg", True)]
    (table, row), = fake.inserted
    assert table == "artworks" and row["status"] == "draft" and (row["ratio_w"], row["ratio_h"]) == (3, 4)
    assert row["tags"] == ["sunset", "warm"] and row["creator_name"] == "Uncollos" and (row["width_px"], row["height_px"]) == (1800, 2400)
    assert row["image_url"] == f"https://res.cloudinary.com/demo/image/upload/v1/Uncollos/artworks/{row['id']}.jpg"
    assert row["original_path"] == f"Uncollos/originals/{row['id']}"
    assert all(name == row["id"] for _, name, _, _, _ in fake.uploads)
    assert body["ratio"] == [3, 4] and body["status"] == "draft" and body["category"] == "Landscape"
    # 1800 x 2400 px is 30.5 x 40.6 cm at 150 dpi: both sizes (9 x 12 and 12 x 16 in) are sharp
    assert (body["sizesSharp"], body["sizesTotal"], body["maxSharpCm"]) == (2, 2, [30.5, 40.6])


def test_publish_makes_it_live(fake):
    assert upload(publish="true").json()["status"] == "live"


def test_upload_tidies_up_the_files_if_saving_the_row_fails(fake):
    fake.fail_insert = True
    assert upload().status_code == 503
    ids = [name for _, name, _, _, _ in fake.uploads]
    assert fake.removed == [(f"Uncollos/artworks/{ids[0]}", False), (f"Uncollos/originals/{ids[0]}", True)]


def test_a_shape_we_cannot_print_is_saved_with_a_warning_that_stays(fake):
    resp = upload(jpeg((2794, 4000)), publish="true")  # the first real folder: 15 of 35 were refused for this
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["ratio"] == [7, 10] and body["sizesTotal"] == 0 and "No print size fits this shape" in body["warnings"][0]
    assert len(fake.uploads) == 2 and fake.inserted[0][1]["ratio_w"] == 7 and fake.inserted[0][1]["status"] == "live"


def test_a_small_picture_is_saved_with_a_warning(fake):
    resp = upload(jpeg((600, 800)))  # 3:4, but far too few pixels for even the smallest print
    assert resp.status_code == 201, resp.text
    assert resp.json()["sizesSharp"] == 0 and "Too small to print sharply" in resp.json()["warnings"][0]
    assert len(fake.uploads) == 2


def test_the_library_repeats_the_warning_later(fake, monkeypatch):
    row = {"id": ART, "title": "Odd", "tags": [], "ratio_w": 7, "ratio_h": 10, "image_url": "https://x/y.jpg", "creator_name": "[Creator name]", "status": "live", "sort_order": 0,
           "width_px": 2794, "height_px": 4000, "created_at": "2026-12-05T10:00:00Z", "category_id": CAT_A, "categories": {"name": "Landscape"}}
    ok = {**row, "id": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "ratio_w": 3, "ratio_h": 4, "width_px": 3000, "height_px": 4000}
    sample = {**row, "id": "cccccccc-cccc-cccc-cccc-cccccccccccc", "width_px": None, "height_px": None}
    monkeypatch.setattr(db, "select", lambda table, params: [row, ok, sample] if table == "artworks" else {**TABLES}[table])
    got = {a["id"]: a for a in client.get("/v1/atelier/artworks", headers=STAFF).json()}
    assert "No print size fits this shape" in got[ART]["warnings"][0]
    assert got["bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"]["warnings"] == []
    assert got["cccccccc-cccc-cccc-cccc-cccccccccccc"]["warnings"] == [] and got["cccccccc-cccc-cccc-cccc-cccccccccccc"]["sizesTotal"] is None  # a sample drawing has no photo to judge


@pytest.mark.parametrize("data,words", [(b"nope", "not a picture")])
def test_a_bad_picture_is_refused_and_nothing_is_stored(fake, data, words):
    resp = upload(data)
    assert resp.status_code == 422 and words in resp.json()["detail"]
    assert fake.uploads == [] and fake.inserted == []


@pytest.mark.parametrize("over,words", [({"title": "   "}, "Title"), ({"category_id": "nope"}, "category"),
                                        ({"category_id": "33333333-3333-3333-3333-333333333333"}, "does not exist")])
def test_bad_details_are_refused_before_anything_is_stored(fake, over, words):
    resp = upload(**over)
    assert resp.status_code == 422 and words.lower() in resp.json()["detail"].lower()
    assert fake.uploads == []


def test_tags_are_cleaned_to_plain_words(fake):
    upload(tags='Sun"),status.eq.draft, (x) ,sun,, ' + ",".join(f"t{i}" for i in range(20)))
    tags = fake.inserted[0][1]["tags"]
    assert "sun" in tags and len(tags) <= 12 and all(t.replace(" ", "").isalnum() for t in tags)


def test_uploading_without_signing_in_is_not_found(fake):
    resp = client.post("/v1/atelier/artworks", data={"title": "x", "category_id": CAT_A}, files={"file": ("a.jpg", jpeg(), "image/jpeg")})
    assert resp.status_code == 404 and fake.uploads == []


# ---- categories and editing ---------------------------------------------------------------------------------

def test_a_new_category_goes_to_the_end_and_the_app_hears_of_it(fake, monkeypatch):
    cleared = []
    monkeypatch.setattr(catalogue, "clear_cache", lambda: cleared.append(1))
    resp = client.post("/v1/atelier/categories", headers=STAFF, json={"name": "  Portraits "})
    assert resp.status_code == 201 and resp.json()["name"] == "Portraits"
    assert fake.inserted[0] == ("categories", {"name": "Portraits", "sort_order": 2}) and cleared


def test_a_category_that_exists_in_other_capitals_is_a_conflict(fake):
    assert client.post("/v1/atelier/categories", headers=STAFF, json={"name": "minimal"}).status_code == 409


def test_publish_and_hide(fake):
    assert client.patch(f"/v1/atelier/artworks/{ART}", headers=STAFF, json={"status": "live"}).json()["status"] == "live"
    assert fake.updated[-1][2] == {"status": "live"}


def test_edit_details(fake):
    resp = client.patch(f"/v1/atelier/artworks/{ART}", headers=STAFF, json={"title": " New  name ", "tags": ["Bold", "bold", "Red!"], "category_id": CAT_B})
    assert resp.status_code == 200
    assert fake.updated[-1][2] == {"title": "New name", "title_by": "staff", "tags": ["bold", "red"], "category_id": CAT_B}


@pytest.mark.parametrize("pid,body,code", [(ART, {}, 422), (ART, {"status": "gone"}, 422), ("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", {"status": "live"}, 404), ("1", {"status": "live"}, 404)])
def test_bad_edits(fake, pid, body, code):
    assert client.patch(f"/v1/atelier/artworks/{pid}", headers=STAFF, json=body).status_code == code


def test_the_library_can_be_read_a_page_at_a_time(fake, monkeypatch):
    seen = []
    monkeypatch.setattr(db, "select", lambda table, params: seen.append((table, params)) or [])
    assert client.get("/v1/atelier/artworks", headers=STAFF, params={"limit": 50, "offset": 100}).json() == []
    assert seen[0][1]["limit"] == "50" and seen[0][1]["offset"] == "100"
    assert client.get("/v1/atelier/artworks", headers=STAFF, params={"limit": 500}).status_code == 422


def test_rename_a_category(fake, monkeypatch):
    # the fake's update() only knows artworks, so give categories their own for this test
    monkeypatch.setattr(db, "update", lambda table, params, patch: [{"id": CAT_A, "name": patch["name"], "sort_order": 0}])
    resp = client.patch(f"/v1/atelier/categories/{CAT_A}", headers=STAFF, json={"name": "  Big  Skies "})
    assert resp.status_code == 200 and resp.json()["name"] == "Big Skies"


@pytest.mark.parametrize("cid,name,code", [(CAT_A, "minimal", 409), (CAT_A, "landscape", None), (CAT_A, "  ", 422), ("33333333-3333-3333-3333-333333333333", "X", 404)])
def test_rename_rules(fake, monkeypatch, cid, name, code):
    monkeypatch.setattr(db, "update", lambda table, params, patch: [{"id": cid, "name": patch["name"], "sort_order": 0}])
    resp = client.patch(f"/v1/atelier/categories/{cid}", headers=STAFF, json={"name": name})
    assert resp.status_code == (code or 200)  # changing only the capital letters of its own name is allowed


def test_a_category_can_be_unpublished_and_published_again(fake, monkeypatch):
    seen = []
    cleared = []
    monkeypatch.setattr(catalogue, "clear_cache", lambda: cleared.append(1))
    monkeypatch.setattr(db, "update", lambda table, params, patch: seen.append(patch) or [{"id": CAT_A, "name": "Landscape", "sort_order": 0, **patch}])
    off = client.patch(f"/v1/atelier/categories/{CAT_A}", headers=STAFF, json={"is_published": False})
    assert off.status_code == 200 and off.json()["isPublished"] is False and seen[-1] == {"is_published": False} and cleared
    on = client.patch(f"/v1/atelier/categories/{CAT_A}", headers=STAFF, json={"is_published": True})
    assert on.json()["isPublished"] is True and seen[-1] == {"is_published": True}


def test_changing_nothing_about_a_category_is_refused(fake):
    assert client.patch(f"/v1/atelier/categories/{CAT_A}", headers=STAFF, json={}).status_code == 422


def test_a_new_category_can_start_unpublished(fake):
    resp = client.post("/v1/atelier/categories", headers=STAFF, json={"name": "Portraits", "is_published": False})
    assert resp.status_code == 201 and fake.inserted[0][1]["is_published"] is False and resp.json()["isPublished"] is False


def test_the_category_list_says_which_are_published(fake):
    fake.category_rows[1]["is_published"] = False
    got = client.get("/v1/atelier/categories", headers=STAFF).json()
    assert [c["isPublished"] for c in got] == [True, False]


def test_rename_needs_staff(fake):
    assert client.patch(f"/v1/atelier/categories/{CAT_A}", json={"name": "X"}).status_code == 404


# ---- the page ---------------------------------------------------------------------------------------------------

def test_the_atelier_page_is_served_with_the_public_keys_and_safe_headers():
    resp = client.get("/atelier")
    assert resp.status_code == 200
    assert 'data-supabase-url="http://supabase.test"' in resp.text and 'data-supabase-key="test-anon-key"' in resp.text
    assert "test-service-key" not in resp.text  # the secret key must never reach a browser
    csp = resp.headers["content-security-policy"]
    assert "script-src 'self'" in csp and "frame-ancestors 'none'" in csp and "connect-src 'self' http://supabase.test https://api.cloudinary.com" in csp
    assert "img-src 'self' https://res.cloudinary.com https://*.fal.media https://fal.media http://supabase.test data: blob:" in csp  # pictures only from our own stores and the AI studio's, not any website
    assert resp.headers["cache-control"] == "no-store"
    assert client.get("/atelier/atelier.js").status_code == 200


# ---- example pictures ---------------------------------------------------------------------------------------

def test_an_upload_can_be_marked_as_an_example(fake):
    resp = upload(jpeg((2794, 4000)), kind="example", publish="true")
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["kind"] == "example" and body["warnings"] == [] and body["sizesTotal"] is None  # not meant to be printed: no print advice
    assert fake.inserted[0][1]["kind"] == "example"


def test_a_print_upload_does_not_send_the_kind_column(fake):
    assert upload().status_code == 201
    assert "kind" not in fake.inserted[0][1]  # so uploading prints works before migration 0005 is run


def test_a_bad_kind_is_refused(fake):
    assert upload(kind="poster").status_code == 422 and fake.uploads == []


def test_a_picture_can_be_marked_as_an_example_and_back(fake):
    assert client.patch(f"/v1/atelier/artworks/{ART}", headers=STAFF, json={"kind": "example"}).json()["kind"] == "example"
    assert fake.updated[-1][2] == {"kind": "example"}
    assert client.patch(f"/v1/atelier/artworks/{ART}", headers=STAFF, json={"kind": "print"}).status_code == 200
    assert client.patch(f"/v1/atelier/artworks/{ART}", headers=STAFF, json={"kind": "poster"}).status_code == 422


def test_the_library_shows_the_kind_and_no_print_warning_for_an_example(fake, monkeypatch):
    base = {"id": ART, "title": "Room", "tags": [], "ratio_w": 7, "ratio_h": 10, "image_url": "https://x/y.jpg", "creator_name": "[Creator name]", "status": "live", "sort_order": 0,
            "width_px": 2794, "height_px": 4000, "created_at": "2026-12-05T10:00:00Z", "category_id": CAT_A, "categories": {"name": "Landscape"}}
    rows = [{**base, "kind": "example"}, {**base, "id": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"}]  # the second has no kind column at all (before 0005)
    monkeypatch.setattr(db, "select", lambda table, params: rows if table == "artworks" else {**TABLES}[table])
    got = {a["id"]: a for a in client.get("/v1/atelier/artworks", headers=STAFF).json()}
    assert got[ART]["kind"] == "example" and got[ART]["warnings"] == []
    assert got["bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"]["kind"] == "print" and got["bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"]["warnings"]


# ---- pictures that already have a frame, and names chosen while uploading -----------------------------------

def test_an_upload_can_be_marked_as_already_framed(fake):
    resp = upload(framed="true")
    assert resp.status_code == 201, resp.text
    assert fake.inserted[0][1]["is_framed"] is True


def test_an_upload_still_saves_when_the_photo_size_columns_are_missing(fake, monkeypatch):
    monkeypatch.setattr(db, "column_exists", lambda table, column: column not in ("width_px", "height_px", "original_path"))
    assert upload().status_code == 201
    row = fake.inserted[0][1]
    assert "width_px" not in row and "height_px" not in row and "original_path" not in row and row["image_url"]


def test_album_title_puts_the_album_first_and_always_fits():
    from app.routers.atelier import album_title
    assert album_title("Bauhaus Album", "Yellow Circle") == "Bauhaus - Yellow Circle"
    assert album_title("Abstract", "Red Sofa") == "Abstract - Red Sofa"
    assert album_title("Bauhaus Album", "Bauhaus Red Sofa") == "Bauhaus Red Sofa"  # already starts with it
    assert album_title("", "Red Sofa") == "Red Sofa"
    long = album_title("A" * 90, "B" * 90)
    assert len(long) <= 80 and long.startswith("A" * 30)


def test_an_unframed_upload_does_not_send_the_framed_column(fake):
    assert upload().status_code == 201
    assert "is_framed" not in fake.inserted[0][1]  # so uploading works before migration 0007 is run


def test_marking_framed_before_migration_0007_says_what_to_do_and_saves_nothing(fake, monkeypatch):
    monkeypatch.setattr(db, "column_exists", lambda table, column: column != "is_framed")
    resp = upload(framed="true")
    assert resp.status_code == 409 and "0007" in resp.json()["detail"] and fake.uploads == []


def test_a_picture_can_be_marked_framed_and_back(fake):
    assert client.patch(f"/v1/atelier/artworks/{ART}", headers=STAFF, json={"framed": True}).status_code == 200
    assert fake.updated[-1][2] == {"is_framed": True}
    assert client.patch(f"/v1/atelier/artworks/{ART}", headers=STAFF, json={"framed": False}).status_code == 200
    assert fake.updated[-1][2] == {"is_framed": False}


def test_the_library_shows_framed_and_a_row_with_no_column_counts_as_unframed(fake, monkeypatch):
    base = {"id": ART, "title": "Poster", "tags": [], "ratio_w": 3, "ratio_h": 4, "image_url": "https://x/y.jpg", "creator_name": "[Creator name]", "status": "live", "sort_order": 0,
            "width_px": 1800, "height_px": 2400, "created_at": "2026-12-05T10:00:00Z", "category_id": CAT_A, "categories": {"name": "Landscape"}}
    rows = [{**base, "is_framed": True}, {**base, "id": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"}]
    monkeypatch.setattr(db, "select", lambda table, params: rows if table == "artworks" else {**TABLES}[table])
    got = {a["id"]: a for a in client.get("/v1/atelier/artworks", headers=STAFF).json()}
    assert got[ART]["framed"] is True and got["bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"]["framed"] is False


def test_a_title_chosen_by_ai_while_uploading_is_saved_as_ai_named(fake):
    assert upload(title_by="ai").status_code == 201
    assert fake.inserted[0][1]["title_by"] == "ai"
    assert upload(title_by="robot").status_code == 422


def test_a_framed_picture_gets_no_print_warning(fake, monkeypatch):
    base = {"id": ART, "title": "Poster", "tags": [], "ratio_w": 7, "ratio_h": 9, "image_url": "https://x/y.jpg", "creator_name": "[Creator name]", "status": "live", "sort_order": 0,
            "width_px": 700, "height_px": 900, "created_at": "2026-12-05T10:00:00Z", "category_id": CAT_A, "categories": {"name": "Landscape"}}
    rows = [{**base, "is_framed": True}, {**base, "id": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"}]
    monkeypatch.setattr(db, "select", lambda table, params: rows if table == "artworks" else {**TABLES}[table])
    got = {a["id"]: a for a in client.get("/v1/atelier/artworks", headers=STAFF).json()}
    assert got[ART]["warnings"] == [] and got[ART]["sizesTotal"] is None  # sold as it is
    assert got["bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"]["warnings"]  # an unframed picture of an odd shape and small size still warns


# ---- deleting --------------------------------------------------------------------------------------------

def _deleting(monkeypatch, inside):
    gone = []
    base = db.select
    monkeypatch.setattr(db, "select", lambda table, params: inside if table == "artworks" and "category_id" in params else (inside[:1] if table == "artworks" and params.get("id") == f"eq.{ART}" else ([] if table == "artwork_pictures" else base(table, params))))
    monkeypatch.setattr(db, "delete", lambda table, params: gone.append((table, params)))
    monkeypatch.setattr(db, "column_exists", lambda table, column: True)
    monkeypatch.setattr("app.media.pictures_available", lambda: False)
    return gone


def test_an_empty_folder_can_be_deleted(fake, monkeypatch):
    gone = _deleting(monkeypatch, [])
    r = client.delete(f"/v1/atelier/categories/{CAT_B}", headers=STAFF)
    assert r.status_code == 200 and r.json()["pictures"] == 0
    assert gone == [("categories", {"id": f"eq.{CAT_B}"})]


def test_a_folder_with_pictures_is_refused_until_told_to_take_them_too(fake, monkeypatch):
    gone = _deleting(monkeypatch, [{"id": ART, "original_path": "Uncollos/originals/x"}])
    r = client.delete(f"/v1/atelier/categories/{CAT_B}", headers=STAFF)
    assert r.status_code == 409 and "1 picture" in r.json()["detail"] and gone == []
    r = client.delete(f"/v1/atelier/categories/{CAT_B}?with_pictures=true", headers=STAFF)
    assert r.status_code == 200 and r.json()["pictures"] == 1
    assert [t for t, _ in gone] == ["artworks", "categories"]  # the pictures' rows go before the folder
    assert (f"Uncollos/artworks/{ART}", False) in fake.removed and ("Uncollos/originals/x", True) in fake.removed


def test_deleting_a_picture_removes_its_row_and_its_files(fake, monkeypatch):
    gone = _deleting(monkeypatch, [{"id": ART, "original_path": "Uncollos/originals/x"}])
    r = client.delete(f"/v1/atelier/artworks/{ART}", headers=STAFF)
    assert r.status_code == 200 and gone == [("artworks", {"id": f"eq.{ART}"})]
    assert (f"Uncollos/artworks/{ART}", False) in fake.removed and ("Uncollos/originals/x", True) in fake.removed


def test_deleting_something_that_is_not_there_is_not_found(fake, monkeypatch):
    _deleting(monkeypatch, [])
    assert client.delete(f"/v1/atelier/categories/{CAT_B}x", headers=STAFF).status_code == 404
    assert client.delete("/v1/atelier/artworks/not-an-id", headers=STAFF).status_code == 404
    assert client.delete(f"/v1/atelier/artworks/{ART}", headers=STAFF).status_code == 404


def test_deleting_needs_staff(fake):
    assert client.delete(f"/v1/atelier/artworks/{ART}").status_code == 404

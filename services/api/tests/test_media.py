"""Extra pictures of a piece, and films: what the app reads, and the staff endpoints behind the Atelier."""

import io
import uuid

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import catalogue, cloudinary_store, db, media
from app.catalogue import Artwork
from app.deps import auth
from app.main import app

client = TestClient(app)
STAFF = {"Authorization": "Bearer staff-token"}
ART1, ART2 = "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"
FOLDER = "Uncollos/videos"
CLOUD = "https://res.cloudinary.com/demo/video/upload/v1/Uncollos/videos/{}.mov"


def vid_id(n):
    return f"{FOLDER}/{uuid.UUID(int=n)}"


def png(w=40, h=60):
    buf = io.BytesIO()
    Image.new("RGB", (w, h), "#336699").save(buf, "PNG")
    return buf.getvalue()


def _match(row, params):
    for k, v in params.items():
        if v.startswith("eq.") and str(row.get(k)).lower() != v[3:].lower():
            return False
        if v.startswith("in.(") and str(row.get(k)) not in v[4:-1].split(","):
            return False
    return True


@pytest.fixture
def mem(monkeypatch):
    tables = {"artworks": [{"id": ART1, "title": "Grid Frame"}, {"id": ART2, "title": "Red Circle"}], "artwork_pictures": [], "videos": []}
    missing, gone = set(), []

    def select(table, params):
        rows = [r for r in tables[table] if _match(r, params)]
        order = params.get("order", "")
        if order.startswith("position"):
            rows = sorted(rows, key=lambda r: r.get("position", 0))
        if order.startswith("created_at.desc"):
            rows = list(reversed(rows))
        return rows[: int(params["limit"])] if "limit" in params else rows

    def insert(table, row, explain=False):
        new = {"id": str(uuid.uuid4()), "created_at": f"2026-12-06T0{len(tables[table])}:00:00Z", **row}
        tables[table].append(new)
        return new

    def update(table, params, patch):
        hit = [r for r in tables[table] if _match(r, params)]
        for r in hit:
            r.update(patch)
        return hit

    def delete(table, params):
        tables[table][:] = [r for r in tables[table] if not _match(r, params)]

    monkeypatch.setattr(auth, "_get_user", lambda t: {"id": "u1", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"})
    for name, fn in (("select", select), ("insert", insert), ("update", update), ("delete", delete)):
        monkeypatch.setattr(db, name, fn)
    monkeypatch.setattr(db, "table_exists", lambda t: t not in missing)
    monkeypatch.setattr(cloudinary_store, "upload", lambda kind, name, data, ctype, private=False: {"url": f"https://res.cloudinary.com/demo/image/upload/{kind}/{name}.jpg", "public_id": f"Uncollos/{kind}/{name}"})
    monkeypatch.setattr(cloudinary_store, "destroy", lambda public_id, private=False: gone.append(public_id))
    monkeypatch.setattr(cloudinary_store, "destroy_video", lambda public_id: gone.append(public_id))
    # Only ART1 is "in the app" (live and priced).
    monkeypatch.setattr(catalogue, "get_artwork", lambda i: Artwork(id=i, title="t", category="c", tags=[], ratio=(4, 5), creator_name="x", from_price=35000, sizes=[(16, 20)]) if i == ART1 else None)
    tables["_missing"], tables["_gone"] = missing, gone
    yield tables


def film(n=1, **over):
    return {"id": str(uuid.UUID(int=100 + n)), "title": f"Film {n}", "about": "", "artwork_id": None, "video_url": CLOUD.format(n), "public_id": vid_id(n), "duration_seconds": 24,
            "width_px": 1080, "height_px": 1920, "bytes": 30 * 1024 * 1024, "published": True, "created_at": f"2026-12-06T0{n}:00:00Z", **over}


# ---- what the app reads -------------------------------------------------------------------------------

def test_the_app_gets_switched_on_films_newest_first_with_a_first_frame_and_a_light_copy(mem):
    mem["videos"] += [film(1), film(2), film(3, published=False)]
    body = client.get("/v1/videos").json()
    assert [v["title"] for v in body] == ["Film 2", "Film 1"]
    v = body[0]
    assert v["kind"] == "video" and v["ratio"] == [9, 16] and v["durationSeconds"] == 24
    assert "so_0" in v["posterUrl"] and v["posterUrl"].endswith(".jpg")
    assert "f_mp4" in v["videoUrl"] and v["videoUrl"].endswith(".mp4")


def test_a_film_too_big_to_convert_is_played_as_uploaded(mem):
    mem["videos"].append(film(1, bytes=150 * 1024 * 1024))
    assert client.get("/v1/videos").json()[0]["videoUrl"] == CLOUD.format(1)


def test_a_film_names_its_piece_only_while_that_piece_is_in_the_app(mem):
    mem["videos"] += [film(1, artwork_id=ART1), film(2, artwork_id=ART2)]
    by = {v["title"]: v.get("artworkId") for v in client.get("/v1/videos").json()}
    assert by == {"Film 1": ART1, "Film 2": None}


def test_one_film_by_id_and_an_off_film_is_not_found(mem):
    mem["videos"] += [film(1), film(2, published=False)]
    assert client.get(f"/v1/videos/{film(1)['id']}").json()["title"] == "Film 1"
    assert client.get(f"/v1/videos/{film(2)['id']}").status_code == 404
    assert client.get("/v1/videos/not-an-id").status_code == 404


def test_before_migration_0012_there_are_no_films_and_no_extra_pictures(mem):
    mem["_missing"].update({"videos", "artwork_pictures"})
    assert client.get("/v1/videos").json() == []
    body = client.get(f"/v1/artworks/{ART1}").json()
    assert "pictures" not in body and "videoId" not in body


def test_the_one_piece_answer_carries_its_extra_pictures_and_film_but_lists_do_not(mem):
    mem["artwork_pictures"] += [{"id": "p1", "artwork_id": ART1, "label": "Side", "image_url": "https://res.cloudinary.com/demo/image/upload/a.jpg", "width_px": 300, "height_px": 900, "position": 0}]
    mem["videos"].append(film(1, artwork_id=ART1))
    body = client.get(f"/v1/artworks/{ART1}").json()
    assert body["pictures"][0]["label"] == "Side" and body["pictures"][0]["ratio"] == [1, 3]
    assert body["videoId"] == film(1)["id"]


# ---- staff: extra pictures ----------------------------------------------------------------------------

def add(label="Side", art=ART1):
    return client.post(f"/v1/atelier/artworks/{art}/pictures", headers=STAFF, files={"file": ("x.png", png(), "image/png")}, data={"label": label})


def test_only_staff_reach_these_pages(mem):
    assert client.get("/v1/atelier/videos").status_code in (401, 403, 404)
    assert client.get(f"/v1/atelier/artworks/{ART1}/pictures").status_code in (401, 403, 404)


def test_staff_add_pictures_up_to_five_then_it_says_so(mem):
    for _ in range(5):
        assert add().status_code == 201
    r = add()
    assert r.status_code == 422 and "5 more" in r.json()["detail"]


def test_a_bad_file_is_refused_and_nothing_is_saved(mem):
    r = client.post(f"/v1/atelier/artworks/{ART1}/pictures", headers=STAFF, files={"file": ("x.txt", b"hello", "text/plain")}, data={"label": "Side"})
    assert r.status_code == 422 and mem["artwork_pictures"] == []


def test_pictures_can_be_renamed_moved_and_removed(mem):
    add("Side"); add("Corner"); rows = add("Back").json()
    first, last = rows[0]["id"], rows[2]["id"]
    moved = client.patch(f"/v1/atelier/pictures/{last}", headers=STAFF, json={"move": "up"}).json()
    assert [r["label"] for r in moved] == ["Side", "Back", "Corner"]
    assert client.patch(f"/v1/atelier/pictures/{first}", headers=STAFF, json={"move": "up"}).json()[0]["label"] == "Side"  # already first: nothing changes
    assert client.patch(f"/v1/atelier/pictures/{first}", headers=STAFF, json={"label": "Detail"}).json()[0]["label"] == "Detail"
    left = client.delete(f"/v1/atelier/pictures/{last}", headers=STAFF).json()
    assert [r["label"] for r in left] == ["Detail", "Corner"] and [r["position"] for r in left] == [0, 1]
    assert any("Uncollos/artworks/" in g for g in mem["_gone"])  # the file is tidied away too


def test_a_picture_for_a_piece_that_does_not_exist_is_not_found(mem):
    assert add(art="99999999-9999-9999-9999-999999999999").status_code == 404


def test_before_migration_0012_staff_are_told_what_is_missing(mem):
    mem["_missing"].add("artwork_pictures")
    assert client.get(f"/v1/atelier/artworks/{ART1}/pictures", headers=STAFF).json() == []
    r = add()
    assert r.status_code == 409 and "0012" in r.json()["detail"]


# ---- staff: films ------------------------------------------------------------------------------------

@pytest.fixture
def cloud(monkeypatch):
    info = {"duration": 24.0, "width": 1080, "height": 1920, "bytes": 30 * 1024 * 1024, "url": CLOUD.format(1)}
    monkeypatch.setattr(cloudinary_store, "video_info", lambda public_id: info)
    return info


def new_film(**over):
    return client.post("/v1/atelier/videos", headers=STAFF, json={"title": "Making the Black frame", "publicId": vid_id(1), **over})


def test_the_ticket_only_allows_our_own_video_folder(mem, monkeypatch):
    monkeypatch.setattr(cloudinary_store, "configured", lambda: True)
    monkeypatch.setattr(cloudinary_store.settings, "cloudinary_cloud_name", "demo")
    monkeypatch.setattr(cloudinary_store.settings, "cloudinary_api_key", "key")
    monkeypatch.setattr(cloudinary_store.settings, "cloudinary_api_secret", "secret")
    t = client.post("/v1/atelier/videos/upload-ticket", headers=STAFF).json()
    assert t["folder"] == "Uncollos/videos" and t["publicId"] == f"Uncollos/videos/{t['public_id']}" and "/video/upload" in t["uploadUrl"]
    assert t["signature"] == cloudinary_store.signature({"folder": t["folder"], "public_id": t["public_id"], "timestamp": t["timestamp"]}, "secret")
    assert "secret" not in str(t)


def test_a_film_is_checked_then_kept_and_starts_switched_off(mem, cloud):
    r = new_film(artworkId=ART1)
    assert r.status_code == 201
    v = r.json()[0]
    assert v["published"] is False and v["durationSeconds"] == 24 and v["megabytes"] == 30.0 and v["artworkTitle"] == "Grid Frame"


def test_a_film_over_two_minutes_is_refused_and_removed_from_the_store(mem, cloud):
    cloud["duration"] = 150
    r = new_film()
    assert r.status_code == 422 and "2 minutes" in r.json()["detail"]
    assert mem["videos"] == [] and vid_id(1) in mem["_gone"]


def test_a_film_over_200_mb_is_refused(mem, cloud):
    cloud["bytes"] = 201 * 1024 * 1024
    assert new_film().status_code == 422 and mem["videos"] == []


def test_a_film_that_is_not_ours_is_refused(mem, cloud):
    assert new_film(publicId="SomeoneElse/videos/" + str(uuid.UUID(int=1))).status_code == 422
    assert new_film(publicId="Uncollos/artworks/" + str(uuid.UUID(int=1))).status_code == 422


def test_a_film_can_be_renamed_attached_detached_switched_on_and_deleted(mem, cloud):
    vid = new_film().json()[0]["id"]
    assert client.patch(f"/v1/atelier/videos/{vid}", headers=STAFF, json={"artworkId": ART1, "published": True, "title": "New"}).json()[0]["artworkId"] == ART1
    assert client.get("/v1/videos").json()[0]["title"] == "New"
    assert client.patch(f"/v1/atelier/videos/{vid}", headers=STAFF, json={"artworkId": None}).json()[0]["artworkId"] is None
    assert client.patch(f"/v1/atelier/videos/{vid}", headers=STAFF, json={}).status_code == 422
    assert client.delete(f"/v1/atelier/videos/{vid}", headers=STAFF).json() == []
    assert vid_id(1) in mem["_gone"]


def test_before_migration_0012_the_videos_page_names_the_migration(mem):
    mem["_missing"].add("videos")
    r = client.get("/v1/atelier/videos", headers=STAFF)
    assert r.status_code == 409 and "0012" in r.json()["detail"]


def test_shapes_are_simple_whole_numbers():
    assert media.shape(1080, 1920) == (9, 16) and media.shape(1920, 1080) == (16, 9) and media.shape(None, None) == (1, 1)

"""The ten Home looks and their clock-and-calendar schedule, slides with dates and an animation, the website's template, and
emails sent to a list of addresses (drawing 2026-12-26)."""

from datetime import datetime, timezone

import pytest

from app import blocks, db, email_starters, home_look, mailer, marketing, website
from tests.test_chats_look_marketing import kept  # noqa: F401 - a fixture
from tests.test_home_blocks import STAFF, add, app_home, client, shop, switch  # noqa: F401 - shop is a fixture


def lagos(month, day, hour, year=2026):
    """That moment in Lagos (UTC+1), as the server's clock would give it."""
    return datetime(year, month, day, hour, tzinfo=home_look.LAGOS).astimezone(timezone.utc)


def test_the_clock_and_the_calendar_choose_the_look(kept):  # noqa: F811
    home_look.save(home_look.HomeLook(mode="schedule", template="classic"))
    # A Tuesday in March: the hour decides.
    assert home_look.for_app(lagos(3, 10, 3)).template == "night"
    assert home_look.for_app(lagos(3, 10, 9)).template == "gallery"
    assert home_look.for_app(lagos(3, 10, 13)).template == "cards"
    assert home_look.for_app(lagos(3, 10, 17)).template == "mosaic"
    assert home_look.for_app(lagos(3, 10, 21)).template == "night"
    # 7 am in Lagos is 6 am on the server's clock: Lagos time is what counts.
    assert home_look.for_app(datetime(2026, 3, 10, 6, 30, tzinfo=timezone.utc)).template == "gallery"
    # A Saturday: the weekend's look by day, the hour's at night.
    assert home_look.for_app(lagos(3, 14, 11)).template == "magazine"
    assert home_look.for_app(lagos(3, 14, 22)).template == "night"
    # A season wins over everything, and brings its words and colour.
    december = home_look.for_app(lagos(12, 26, 11))
    assert (december.template, december.words, december.tone) == ("festive", "Detty December picks", "red")
    assert home_look.for_app(lagos(10, 1, 9)).tone == "green"
    assert home_look.for_app(lagos(2, 14, 23)).words == "Love on the walls"
    assert home_look.for_app(lagos(2, 16, 9)).template == "gallery"  # the Monday after


def test_rules_switch_off_and_a_season_can_run_over_new_year(kept):  # noqa: F811
    look = home_look.HomeLook(mode="schedule", template="bento", weekend="")
    look.hours = [h.model_copy(update={"on": False}) for h in look.hours]
    look.seasons = [home_look.SeasonRule(name="New year drop", starts="12-28", ends="01-03", template="ribbon")]
    home_look.save(look)
    assert home_look.for_app(lagos(3, 14, 11)).template == "bento"  # no weekend, no hours: "otherwise"
    assert home_look.for_app(lagos(12, 30, 11)).template == "ribbon"
    assert home_look.for_app(lagos(1, 2, 11, 2027)).template == "ribbon"
    assert home_look.for_app(lagos(1, 4, 11, 2027)).template == "bento"
    with pytest.raises(Exception):
        home_look.save(home_look.HomeLook(mode="schedule", seasons=[home_look.SeasonRule(starts="December", ends="12-31")]))
    with pytest.raises(Exception):
        home_look.save(home_look.HomeLook(mode="schedule", hours=[home_look.HourRule(starts=12, ends=9)]))


def test_phones_from_before_the_ten_looks_get_the_nearest_of_their_four(shop, kept):  # noqa: F811
    home_look.save(home_look.HomeLook(mode="fixed", template="night"))
    assert home_look.for_app(knows_all=False).template == "spotlight"
    home_look.save(home_look.HomeLook(mode="each_open", turns=["gallery", "bento", "cards"]))
    assert home_look.for_app(knows_all=False).each_open == ["mosaic", "cards"]
    assert home_look.for_app().each_open == ["gallery", "bento", "cards"]


def test_the_feed_sends_the_new_looks_only_to_phones_that_know_them(shop, monkeypatch):  # noqa: F811
    monkeypatch.setattr(home_look, "load", lambda: home_look.HomeLook(mode="fixed", template="festive"))
    assert client.get("/v1/feed").json()["look"]["template"] == "cards"
    assert client.get("/v1/feed?looks=10").json()["look"]["template"] == "festive"


def test_a_slide_shows_only_between_its_dates_and_carries_its_animation(shop, monkeypatch):  # noqa: F811
    slide = add("banner", heading="Detty December", animation="toss", showsFrom="2026-12-01", showsUntil="2026-12-31")
    switch(slide)
    monkeypatch.setattr(blocks, "today", lambda: "2026-11-30")
    assert app_home()["blocks"] == []
    waiting = client.get("/v1/atelier/home", headers=STAFF).json()["blocks"][0]
    assert waiting["problem"] == "Waiting: it shows from 2026-12-01."
    monkeypatch.setattr(blocks, "today", lambda: "2026-12-26")
    shown = app_home()["blocks"]
    assert len(shown) == 1 and shown[0]["animation"] == "toss"
    monkeypatch.setattr(blocks, "today", lambda: "2027-01-01")
    assert app_home()["blocks"] == []


def test_slide_dates_must_be_real_and_in_order(shop):  # noqa: F811
    slide = add("banner", heading="Hello")
    put = lambda **s: client.put(f"/v1/atelier/home/{slide['id']}", json={"settings": {"heading": "Hello", **s}}, headers=STAFF)  # noqa: E731
    assert put(showsFrom="2026-02-30").status_code == 422
    assert put(showsFrom="1 Dec").status_code == 422
    assert put(showsFrom="2026-12-31", showsUntil="2026-12-01").status_code == 422
    assert put(showsFrom="2026-12-01", showsUntil="2026-12-31", animation="reveal").status_code == 200
    assert put(animation="spin").status_code == 422


def test_a_new_slide_starts_as_a_photo_banner(shop):  # noqa: F811
    res = client.post("/v1/atelier/home", json={"kind": "banner", "slide": True}, headers=STAFF)
    made = [b for b in res.json()["blocks"] if b["kind"] == "banner"][-1]
    assert made["settings"]["background"] == "photo" and made["settings"]["animation"] == "mixed"


def test_the_website_keeps_its_template(kept):  # noqa: F811
    assert website.saved().template == "classic"
    assert website.save(website.WebsiteSettings(template="desktop")).template == "desktop"
    with pytest.raises(Exception):
        website.WebsiteSettings(template="nonsense")


# ---------------- emails to a list ----------------
def test_addresses_are_read_with_their_names():
    got = marketing.recipients("Ada Events <ADA@example.com>\nbola@shop.ng, Bola Home\n\nnot an address\nchi@x.co; ada@example.com")
    assert [(r.address, r.name) for r in got] == [("ada@example.com", "Ada Events"), ("bola@shop.ng", "Bola Home"), ("chi@x.co", "")]


def test_every_starter_is_whole_and_fills_in_the_name():
    keys = [s.key for s in email_starters.STARTERS]
    assert len(keys) == len(set(keys)) >= 14
    assert {"events", "shops", "furniture"} <= set(keys)
    for s in email_starters.STARTERS:
        assert s.subject and s.body and s.layout in ("letter", "announce", "newart", "offer", "event")
        assert not s.button_url or s.button_url.startswith("https://")
    assert email_starters.fill("Hello {name},", "Ada") == "Hello Ada," and email_starters.fill("Hello {name},", "") == "Hello there,"


@pytest.fixture
def mail(monkeypatch):
    row = {"id": "e1", "subject": "Sell tickets to {name}'s next event", "body": "Hello {name},\n\nWe list events.", "layout": "letter",
           "image_url": "", "button_text": "", "button_url": ""}
    sends, sent = [], []
    monkeypatch.setattr(marketing, "_one_email", lambda email_id: row)
    monkeypatch.setattr(mailer, "configured", lambda: True)
    monkeypatch.setattr(mailer, "send", lambda to, subject, text, html="": sent.append((to, subject, text)) or to != "bounce@x.co")
    monkeypatch.setattr(db, "table_exists", lambda table: True)
    monkeypatch.setattr(db, "select", lambda table, params: [s for s in sends if s["email_id"] == params["email_id"][3:] and s["ok"]])
    monkeypatch.setattr(db, "insert", lambda table, r: sends.append(r) or r)
    monkeypatch.setattr(marketing.time, "sleep", lambda s: None)
    return row, sends, sent


def test_an_email_goes_to_each_person_once_with_their_name(mail):
    row, sends, sent = mail
    done = marketing.send_to_list("e1", "Ada Events <ada@example.com>\nbounce@x.co", "boss@uncollos.test")
    assert done.sent == ["ada@example.com"] and done.failed == ["bounce@x.co"]
    assert sent[0] == ("ada@example.com", "Sell tickets to Ada Events's next event", "Hello Ada Events,\n\nWe list events.")
    assert sent[1][2].startswith("Hello there,")
    again = marketing.send_to_list("e1", "ada@example.com\nbounce@x.co", "boss@uncollos.test")
    assert again.already == ["ada@example.com"] and again.failed == ["bounce@x.co"]  # a bounce is tried again
    assert marketing.send_to_list("e1", "ada@example.com", "boss@uncollos.test", again=True).sent == ["ada@example.com"]


def test_an_email_with_brackets_left_in_or_too_many_people_is_not_sent(mail):
    row, sends, sent = mail
    row["body"] = "Hello {name}, we keep [what we charge]."
    with pytest.raises(Exception) as caught:
        marketing.send_to_list("e1", "ada@example.com", "boss")
    assert "[what we charge]" in caught.value.detail
    row["body"] = "Hello."
    with pytest.raises(Exception):
        marketing.send_to_list("e1", "\n".join(f"p{i}@x.co" for i in range(51)), "boss")
    with pytest.raises(Exception):
        marketing.send_to_list("e1", "nobody here", "boss")
    assert sent == []


def test_only_the_owner_sends_and_sees_the_starters(shop):  # noqa: F811
    assert client.get("/v1/atelier/marketing/emails/starters").status_code == 404
    got = client.get("/v1/atelier/marketing/emails/starters", headers=STAFF).json()
    assert got[0]["key"] == "events" and "buttonUrl" in got[0]
    assert client.post("/v1/atelier/marketing/emails/x/send", json={"to": "a@b.co"}).status_code == 404

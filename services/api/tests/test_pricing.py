"""The price rules, checked against figures worked out by hand (not by the code under test)."""

from decimal import Decimal as D

from app import pricing

RATES = pricing.Rates(D(30000), D(12000), D(15000), D(20000), D(4), D(1), None)
CLASSIC = pricing.Style("classic", "Classic", D(4), D(18000))
SLIM = pricing.Style("slim", "Slim", D(2), D(12000))
OAK = pricing.Colour("oak", "Oak", D(1))
WALNUT = pricing.Colour("walnut", "Walnut", D("1.25"))


def test_a_30_by_40_in_classic_oak():
    q = pricing.quote(RATES, CLASSIC, OAK, (30, 40), depth3d=False)
    # print 0.12 m2 x 30000 = 3600 | mat and glass use the 38 x 48 opening, 0.1824 m2:
    # mat 2188.8 -> 2200, glass 2736 -> 2700 | frame 2 x (0.45 + 0.55) m x 18000 = 36000
    assert q.lines == [("Print", 3600), ("Mat", 2200), ("Frame", 36000), ("Glass", 2700)]
    assert q.total == 44500
    assert q.print_cm == (30, 40)
    assert q.with_frame_cm == (45.0, 55.0)
    assert q.ready_in_days is None


def test_3d_depth_adds_its_own_line():
    q = pricing.quote(RATES, CLASSIC, OAK, (30, 40), depth3d=True)
    assert q.lines[-1] == ("3D depth", 2400)  # 0.12 m2 x 20000
    assert q.total == 46900


def test_walnut_costs_a_quarter_more_on_the_frame_only():
    q = pricing.quote(RATES, CLASSIC, WALNUT, (30, 40), depth3d=False)
    assert dict(q.lines)["Frame"] == 45000
    assert q.total == 53500


def test_slim_frame_is_cheaper_and_smaller():
    q = pricing.quote(RATES, SLIM, OAK, (30, 40), depth3d=False)
    assert dict(q.lines)["Frame"] == 22100  # 2 x (0.41 + 0.51) x 12000 = 22080
    assert q.with_frame_cm == (41.0, 51.0)
    assert q.total == 30600


def test_halves_round_up_not_to_even():
    # 10 x 10 cm is 0.01 m2; at 25000 a m2 that is exactly 250, which is half way between 200 and 300.
    rates = pricing.Rates(D(25000), D(0), D(0), D(0), D(0), D(0), None)
    q = pricing.quote(rates, pricing.Style("s", "S", D(1), D(0)), OAK, (10, 10), depth3d=False)
    assert dict(q.lines)["Print"] == 300


def test_the_lines_always_add_up_to_the_total():
    for size in [(30, 45), (60, 90), (70, 70), (80, 100)]:
        for depth in (False, True):
            q = pricing.quote(RATES, CLASSIC, WALNUT, size, depth)
            assert q.total == sum(a for _, a in q.lines)
            assert all(a % 100 == 0 for _, a in q.lines)


def test_the_workshops_delivery_time_passes_through_when_known():
    rates = pricing.Rates(D(1), D(1), D(1), D(1), D(4), D(1), 7)
    assert pricing.quote(rates, CLASSIC, OAK, (30, 40), False).ready_in_days == 7

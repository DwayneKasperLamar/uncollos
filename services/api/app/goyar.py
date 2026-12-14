"""Talking to Goyar, the delivery company. Goyar is its own product with its own server; we only use its customer door:

    we  -> Goyar   what would it cost, send a rider, cancel, "these returned parcels are back"
    Goyar -> we    what happened (offered, assigned, picked up, delivered ...), which we read and then tick off

Nothing is shared but our delivery's reference (the order number with a try number). Without GOYAR_API_URL and GOYAR_API_KEY
this is all switched off and orders are moved by hand, as before."""

import logging
import secrets
import threading
import time
from datetime import datetime, timezone

import httpx
from fastapi import HTTPException

from app import catalogue, db, notices
from app.catalogue import Camel
from app.config import settings

log = logging.getLogger("uncollos.goyar")

# nothing is in Goyar's hands in these; "retry" means the last try did not get an answer, so the same reference is sent again
IDLE = ("none", "retry", "cancelled", "returned")
FINISHED = ("delivered", "returned", "cancelled")
POLL_SECONDS = 20


class Pickup(Camel):
    place_name: str
    area: str
    contact: str = ""
    lat: float
    lng: float


class Delivery(Camel):
    """One order's delivery as staff see it."""

    configured: bool = False
    can_ask: bool = False
    why_not: str = ""
    status: str = "none"
    fee: int | None = None  # what Goyar charges us
    agreed: bool = False  # outside Port Harcourt: the fee is our own, which Goyar accepts
    eta_minutes: int | None = None
    pickup_code: str | None = None
    rider: dict | None = None
    note: str = ""
    lat: float | None = None
    lng: float | None = None


class BuyerDelivery(Camel):
    """The same delivery as the buyer sees it: only while a rider is bringing it."""

    status: str = "none"
    rider_first_name: str | None = None
    vehicle: str | None = None
    plate: str | None = None
    delivery_code: str | None = None


def configured() -> bool:
    return bool(settings.goyar_api_url and settings.goyar_api_key)


def ready() -> bool:
    return db.table_exists("order_deliveries")


def _call(method: str, path: str, body: dict | None = None) -> dict | list:
    if not configured():
        raise HTTPException(status_code=503, detail="Goyar is not connected yet.")
    try:
        resp = httpx.request(method, f"{settings.goyar_api_url.rstrip('/')}/goyar/customer{path}", json=body, timeout=15,
                             headers={"X-Api-Key": settings.goyar_api_key})
    except httpx.HTTPError as exc:
        log.warning("could not reach Goyar: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Goyar did not answer. Try again.")
    if resp.status_code == 401:
        log.error("Goyar refused our key: check GOYAR_API_KEY")
        raise HTTPException(status_code=503, detail="Goyar did not accept our key.")
    try:
        data = resp.json()
    except ValueError:
        data = None
    if resp.status_code >= 300 or data is None:
        detail = data.get("detail") if isinstance(data, dict) else None
        status = 409 if 400 <= resp.status_code < 500 else 503
        raise HTTPException(status_code=status, detail=f"Goyar: {detail}" if isinstance(detail, str) else "Goyar could not do that.")
    return data


def pickup_place() -> Pickup | None:
    if not db.table_exists("delivery_settings"):
        return None
    rows = db.select("delivery_settings", {"select": "*", "limit": "1"})
    return Pickup(**{k: rows[0][k] for k in Pickup.model_fields}) if rows else None


def set_pickup_place(p: Pickup) -> Pickup:
    if not db.table_exists("delivery_settings"):
        raise HTTPException(status_code=503, detail="Delivery is being set up. Try again shortly.")
    if not (-90 <= p.lat <= 90 and -180 <= p.lng <= 180):
        raise HTTPException(status_code=422, detail="That map point does not look right.")
    name, area = " ".join(p.place_name.split())[:80], " ".join(p.area.split())[:60]
    if len(name) < 2 or len(area) < 2:
        raise HTTPException(status_code=422, detail="Give the place a name and an area.")
    db.upsert("delivery_settings", {"id": True, "place_name": name, "area": area, "contact": " ".join(p.contact.split())[:60], "lat": p.lat, "lng": p.lng,
                                    "updated_at": datetime.now(timezone.utc).isoformat()}, "id")
    return pickup_place()


def _row(order_id: str) -> dict | None:
    rows = db.select("order_deliveries", {"select": "*", "order_id": f"eq.{order_id}", "limit": "1"})
    return rows[0] if rows else None


def _keep(order_id: str, patch: dict) -> None:
    db.update("order_deliveries", {"order_id": f"eq.{order_id}"}, {**patch, "updated_at": datetime.now(timezone.utc).isoformat()})


def _ensure(order_id: str) -> dict:
    row = _row(order_id)
    if row:
        return row
    try:
        db.insert("order_deliveries", {"order_id": order_id, "status": "none", "attempt": 0})
    except HTTPException as exc:
        if exc.status_code != 409:  # someone made it a moment ago
            raise
    return _row(order_id)


def pin(order_id: str, lat: float, lng: float) -> None:
    """Remembers where on the map an order goes. A courtesy at checkout: it never stops an order."""
    try:
        if ready():
            _ensure(order_id)
            _keep(order_id, {"lat": lat, "lng": lng})
    except Exception:  # noqa: BLE001
        log.warning("could not keep an order's map pin")


def _why_not(order: dict, place: Pickup | None, lat: float | None) -> str:
    if not configured():
        return "Goyar is not connected yet."
    if not place:
        return "Set where Goyar collects from first."
    if order["status"] != "ready":
        return "Mark the order Ready first."
    if lat is None:
        return "This address has no map pin."
    return ""


def _quote(place: Pickup, lat: float, lng: float) -> dict:
    return _call("POST", "/quote", {"pickup": {"lat": place.lat, "lng": place.lng}, "drop": {"lat": lat, "lng": lng}})


def outside(order: dict) -> bool:
    """Outside Port Harcourt (Rivers State). There the price is ours and Goyar accepts it; Goyar's staff find the rider."""
    return (order.get("state") or "").strip().lower() != "rivers"


def _agreed_fee(order: dict) -> int:
    """What we charge for delivery to that state today; what the buyer paid if the list has nothing for it."""
    area = catalogue.delivery_area(order.get("state") or "")
    return int(area.fee if area else order.get("delivery_fee") or 0)


def look(order: dict) -> Delivery:
    """Where this order stands with Goyar, and what a rider would cost if one can be asked for."""
    if not ready():
        return Delivery(configured=configured(), why_not="Delivery is being set up. Try again shortly.")
    row = _row(order["id"]) or {}
    status = row.get("status") or "none"
    out = Delivery(configured=configured(), status=status, fee=row.get("fee"), rider=row.get("rider"), note=row.get("note") or "",
                   agreed=outside(order), lat=row.get("lat"), lng=row.get("lng"), pickup_code=row.get("pickup_code") if status not in IDLE else None)
    if status not in IDLE:
        return out
    place = pickup_place()
    out.why_not = _why_not(order, place, out.lat)
    out.can_ask = not out.why_not
    if out.can_ask and out.agreed:
        out.fee = _agreed_fee(order)
    elif out.can_ask:
        try:
            quote = _quote(place, out.lat, out.lng)
            out.fee, out.eta_minutes = quote["fee_naira"], quote["eta_minutes"]
        except HTTPException as exc:
            out.can_ask, out.why_not = False, exc.detail
    return out


def ask(order: dict, items: list, lat: float | None = None, lng: float | None = None) -> Delivery:
    """Asks Goyar for a rider. Only one request can be open for an order, even if two people press at once."""
    if not ready():
        raise HTTPException(status_code=503, detail="Delivery is being set up. Try again shortly.")
    row = _ensure(order["id"])
    if lat is not None and lng is not None:
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            raise HTTPException(status_code=422, detail="That map point does not look right.")
        _keep(order["id"], {"lat": lat, "lng": lng})
        row = _row(order["id"])
    if row["status"] not in IDLE:
        raise HTTPException(status_code=409, detail="Goyar already has this order.")
    place = pickup_place()
    why = _why_not(order, place, row.get("lat"))
    if why:
        raise HTTPException(status_code=409, detail=why)
    far = outside(order)
    fee = _agreed_fee(order) if far else _quote(place, row["lat"], row["lng"])["fee_naira"]

    again = row["status"] == "retry" and row.get("ref")
    attempt = row["attempt"] if again else row["attempt"] + 1
    ref = row["ref"] if again else f"{order['number']}-{attempt}"
    if again:
        pickup_code, delivery_code = row["pickup_code"], row["delivery_code"]
    else:
        pickup_code = delivery_code = f"{secrets.randbelow(10000):04d}"
        while delivery_code == pickup_code:
            delivery_code = f"{secrets.randbelow(10000):04d}"
    # claim it first, so a second press finds it taken and cannot overwrite the codes Goyar is about to learn
    claimed = db.update("order_deliveries", {"order_id": f"eq.{order['id']}", "status": f"eq.{row['status']}", "attempt": f"eq.{row['attempt']}"},
                        {"status": "requested", "attempt": attempt, "ref": ref, "pickup_code": pickup_code, "delivery_code": delivery_code,
                         "fee": fee, "rider": None, "note": "", "updated_at": datetime.now(timezone.utc).isoformat()})
    if not claimed:
        raise HTTPException(status_code=409, detail="Someone else just asked for this rider. Reload.")
    count = max(1, min(50, sum(i.qty for i in items)))
    try:
        _call("POST", "/deliveries", {
            "order_ref": ref,
            "pickup": {"name": place.place_name, "contact": place.contact or None, "area": place.area, "lat": place.lat, "lng": place.lng},
            "drop": {"area": order["city"][:60], "lat": row["lat"], "lng": row["lng"], "buyer_first_name": (order["name"].split() or ["Buyer"])[0][:40],
                     "buyer_name": order["name"][:80], "address": f"{order['street']}, {order['city']}, {order['state']}"[:200], "phone": order["phone"][:20]},
            "parcel_size": "large", "parcel_count": count, "parcel_summary": ", ".join(i.title for i in items)[:200] or None,
            "fee_naira": fee, "pickup_code": pickup_code, "delivery_code": delivery_code, **({"agreed_price": True} if far else {}),
        })
    except HTTPException:
        _keep(order["id"], {"status": "retry"})
        raise
    return look(order)


def cancel(order: dict) -> Delivery:
    row = _row(order["id"]) if ready() else None
    if not row or row["status"] in IDLE or not row.get("ref"):
        raise HTTPException(status_code=409, detail="There is no rider to cancel.")
    _call("POST", f"/deliveries/{row['ref']}/cancel", {"reason": "cancelled by Uncollos"})
    _keep(order["id"], {"status": "cancelled", "rider": None})
    return look(order)


def parcels_back(order: dict, code: str) -> dict:
    """The rider brought a failed delivery back and shows a code; Goyar checks it."""
    row = _row(order["id"]) if ready() else None
    if not row or row["status"] != "failed":
        raise HTTPException(status_code=409, detail="No parcels are coming back for this order.")
    answer = _call("POST", f"/deliveries/{row['ref']}/return-code", {"code": code})
    if answer.get("ok"):
        sync()
    return {"ok": bool(answer.get("ok")), "triesLeft": answer.get("tries_left"), "locked": bool(answer.get("locked"))}


def for_buyer(order: dict) -> BuyerDelivery:
    row = _row(order["id"]) if ready() else None
    if not row or row["status"] not in ("assigned", "picked_up", "at_drop"):
        return BuyerDelivery()
    rider = row.get("rider") or {}
    vehicle = " ".join(x for x in (rider.get("vehicle_colour"), rider.get("vehicle_type")) if x) or None
    return BuyerDelivery(status=row["status"], rider_first_name=rider.get("rider_first_name"), vehicle=vehicle, plate=rider.get("vehicle_plate"),
                         delivery_code=row.get("delivery_code"))


def _move_order(order_id: str, to: str, from_: tuple[str, ...], forget: tuple[str, ...] = ()) -> None:
    """Moves our order because of what Goyar reports, only from the states where that makes sense, and tells the buyer."""
    rows = db.select("orders", {"select": "id,number,user_id,status,steps", "id": f"eq.{order_id}", "limit": "1"})
    if not rows or rows[0]["status"] not in from_:
        return
    order = rows[0]
    steps = {k: v for k, v in (order.get("steps") or {}).items() if k not in forget}
    if to != "ready":
        steps.setdefault(to, datetime.now(timezone.utc).isoformat())
    if db.update("orders", {"id": f"eq.{order_id}", "status": f"eq.{order['status']}"}, {"status": to, "steps": steps}) and to != "ready":
        notices.order_step(order, to)


def _apply(event: dict) -> None:
    rows = db.select("order_deliveries", {"select": "*", "ref": f"eq.{event.get('order_ref')}", "limit": "1"})
    if not rows:
        return  # an older try we no longer follow
    row, kind, data = rows[0], event.get("kind"), event.get("data") or {}
    order_id, status = row["order_id"], row["status"]
    if status in FINISHED:
        return
    if kind == "offered" and status == "requested":
        _keep(order_id, {"status": "offered"})
    elif kind == "assigned":
        _keep(order_id, {"status": "assigned", "rider": data, "note": ""})
    elif kind == "rider_gave_up":
        _keep(order_id, {"status": "requested", "rider": None, "note": "The rider gave the job up. Goyar is looking for another."})
    elif kind == "picked_up":
        _keep(order_id, {"status": "picked_up"})
        _move_order(order_id, "sent", ("paid", "made", "ready"))
    elif kind == "arrived_drop":
        _keep(order_id, {"status": "at_drop"})
    elif kind == "delivered":
        _keep(order_id, {"status": "delivered", "note": ""})
        _move_order(order_id, "delivered", ("paid", "made", "ready", "sent"))
    elif kind == "failed":
        _keep(order_id, {"status": "failed", "note": "The buyer could not be reached. The rider is bringing it back."})
    elif kind == "returned":
        _keep(order_id, {"status": "returned", "rider": None, "note": "The parcel came back. Ask for a rider again when the buyer is ready."})
        _move_order(order_id, "ready", ("sent",), forget=("sent",))
    elif kind == "cancelled":
        _keep(order_id, {"status": "cancelled", "rider": None, "note": "Goyar cancelled this request."})
    elif kind == "problem":
        _keep(order_id, {"note": "The rider reported a problem. Check Goyar."})


def sync() -> int:
    """Reads what Goyar has to say and ticks it off. Returns how many events were handled. An event is only ticked off after it
    was applied, so a failure here means it is read again."""
    if not configured() or not ready():
        return 0
    events = _call("GET", "/events")
    done = []
    for event in events:
        _apply(event)
        done.append(event["id"])
    if done:
        _call("POST", "/events/ack", {"ids": done})
    return len(done)


def _poll() -> None:
    while True:
        time.sleep(POLL_SECONDS)
        try:
            if ready() and db.select("order_deliveries", {"select": "order_id", "status": f"not.in.({','.join(IDLE + ('delivered',))})", "limit": "1"}):
                sync()
        except Exception as exc:  # noqa: BLE001 - the loop must outlive any one failure
            log.warning("could not hear from Goyar: %s", getattr(exc, "detail", type(exc).__name__))


def start_in_background() -> None:
    if configured():
        threading.Thread(target=_poll, name="goyar", daemon=True).start()

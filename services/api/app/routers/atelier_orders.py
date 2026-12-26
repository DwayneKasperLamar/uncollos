"""Orders for staff (the Atelier's Orders page): see every order and move it along as it is made. Money is never typed in here:
an order becomes "paid" only on Paystack's word."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException

from app import audit, catalogue, db, notices, orders, paystack
from app.catalogue import Camel
from app.deps.auth import CurrentUser, require_staff

router = APIRouter(prefix="/v1/atelier", tags=["atelier"], dependencies=[Depends(require_staff)], include_in_schema=False)


class StaffOrder(orders.OrderOut):
    email: str
    note: str


class OrdersPage(Camel):
    ready: bool  # False until migration 0014 is applied
    payments_on: bool
    orders: list[StaffOrder]


class SalesSummary(Camel):
    month_total: int  # naira taken this month, delivery included
    month_orders: int
    waiting_to_make: int  # paid, not yet made
    unpaid: int
    top: list[dict]  # {title, qty, total}
    states: list[dict]  # {state, orders}


def _all(limit: int = 300) -> list[StaffOrder]:
    rows = db.select("orders", {"select": orders.ORDER_COLUMNS, "order": "created_at.desc", "limit": str(limit)})
    items = orders.items_for([r["id"] for r in rows])
    return [StaffOrder(**orders.shape(r, items.get(r["id"], [])).model_dump(), email=r["email"], note=r["note"]) for r in rows]


@router.get("/orders")
def list_orders() -> OrdersPage:
    ready = orders.available()
    return OrdersPage(ready=ready, payments_on=paystack.configured(), orders=_all() if ready else [])


class Step(Camel):
    status: Literal["paid", "made", "ready", "sent", "delivered", "cancelled"]


@router.patch("/orders/{order_id}")
def move_order(order_id: str, body: Step, user: CurrentUser = Depends(require_staff)) -> OrdersPage:
    orders.need_orders()
    row = orders.one(order_id)
    if not row:
        raise HTTPException(status_code=404, detail="Not found")
    was, to = row["status"], body.status
    if was == "waiting" and to != "cancelled":
        raise HTTPException(status_code=409, detail="This order has not been paid. It can only be cancelled.")
    if was == "cancelled":
        raise HTTPException(status_code=409, detail="This order was cancelled.")
    patch: dict = {"status": to}
    steps = dict(row.get("steps") or {})
    if to == "cancelled":
        steps["cancelled"] = orders.now()
        if was != "waiting":
            patch["note"] = f"{row.get('note') or ''} Cancelled after payment: refund it in Paystack.".strip()
    else:
        at = orders.STEPS.index(to)
        steps = {k: v for k, v in steps.items() if k in orders.STEPS[: at + 1]}  # moving back forgets the later steps
        steps.setdefault(to, orders.now())
    patch["steps"] = steps
    if not db.update("orders", {"id": f"eq.{order_id}", "status": f"eq.{was}"}, patch):
        raise HTTPException(status_code=409, detail="That order just changed. Reload the page.")
    audit.record(user, f"Moved an order to {to}", "order", row.get("number") or order_id)
    forward = to == "cancelled" or orders.STEPS.index(to) > (orders.STEPS.index(was) if was in orders.STEPS else -1)
    if to != was and forward:  # moving a step back to correct a mistake tells nobody
        notices.order_step(row, to)
    return list_orders()


@router.get("/sales")
def sales() -> SalesSummary:
    """This month's takings, from paid orders only."""
    if not orders.available():
        return SalesSummary(month_total=0, month_orders=0, waiting_to_make=0, unpaid=0, top=[], states=[])
    month = orders.now()[:7]
    rows = catalogue.select_all("orders", {"select": "id,status,total,state,paid_at", "order": "created_at.desc,id"})
    paid = [r for r in rows if r["paid_at"] and r["status"] != "cancelled"]
    this_month = [r for r in paid if r["paid_at"].startswith(month)]
    top: dict[str, dict] = {}
    for items in orders.items_for([r["id"] for r in this_month]).values():
        for i in items:
            entry = top.setdefault(i.piece_id, {"title": i.title, "qty": 0, "total": 0})
            entry["qty"] += i.qty
            entry["total"] += i.qty * i.unit_price
    states: dict[str, int] = {}
    for r in this_month:
        states[r["state"]] = states.get(r["state"], 0) + 1
    return SalesSummary(
        month_total=sum(r["total"] for r in this_month), month_orders=len(this_month),
        waiting_to_make=sum(1 for r in paid if r["status"] == "paid"), unpaid=sum(1 for r in rows if r["status"] == "waiting"),
        top=sorted(top.values(), key=lambda e: (-e["qty"], e["title"]))[:5],
        states=[{"state": s, "orders": n} for s, n in sorted(states.items(), key=lambda kv: (-kv[1], kv[0]))],
    )


class ProductSales(Camel):
    period: str
    kinds: list[dict]  # {kind: art|furniture|memes, qty, total}
    categories: list[dict]  # {kind, category, qty, total}, best first
    top: list[dict]  # {kind, title, qty, total}, best first


PERIOD_DAYS = {"day": 1, "week": 7, "month": 30, "all": 0}


@router.get("/sales/products")
def product_sales(period: Literal["day", "week", "month", "all"] = "month") -> ProductSales:
    """What sells, from paid orders (art and furniture) and meme purchases: per kind, per category and per piece, over a day,
    a week, thirty days or all time."""
    from datetime import datetime, timedelta, timezone

    days = PERIOD_DAYS[period]
    since = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat() if days else ""
    kinds = {k: {"kind": k, "qty": 0, "total": 0} for k in ("art", "furniture", "memes")}
    cats: dict[tuple[str, str], dict] = {}
    top: dict[tuple[str, str], dict] = {}

    def count(kind: str, category: str, key: str, title: str, qty: int, total: int) -> None:
        for bucket, k, base in ((kinds, kind, None), (cats, (kind, category), {"kind": kind, "category": category}),
                                (top, (kind, key), {"kind": kind, "title": title})):
            entry = bucket[k] if base is None else bucket.setdefault(k, {**base, "qty": 0, "total": 0})
            entry["qty"] += qty
            entry["total"] += total

    if orders.available():
        params = {"select": "id,status,paid_at", "paid_at": "not.is.null", "status": "neq.cancelled"}
        if since:
            params["paid_at"] = f"gte.{since}"
        paid = catalogue.select_all("orders", params)
        lines = [i for items in orders.items_for([r["id"] for r in paid]).values() for i in items]
        art_ids = sorted({i.piece_id for i in lines if i.kind == "art"})
        furn_ids = sorted({i.piece_id for i in lines if i.kind == "furniture"})
        art_cat: dict[str, str] = {}
        if art_ids:
            names = {c["id"]: c["name"] for c in catalogue.select_all("categories", {"select": "id,name"})}
            for start in range(0, len(art_ids), 100):
                for a in db.select("artworks", {"select": "id,category_id", "id": f"in.({','.join(art_ids[start:start + 100])})"}):
                    art_cat[a["id"]] = names.get(a["category_id"], "Other")
        furn_cat: dict[str, str] = {}
        for start in range(0, len(furn_ids), 100):
            for f in db.select("furniture", {"select": "id,category", "id": f"in.({','.join(furn_ids[start:start + 100])})"}):
                furn_cat[f["id"]] = f["category"]
        for i in lines:
            category = (art_cat if i.kind == "art" else furn_cat).get(i.piece_id, "Removed")
            count(i.kind, category, i.piece_id, i.title, i.qty, i.qty * i.unit_price)
    if db.table_exists("meme_purchases"):
        params = {"select": "kind,item_id,price,created_at"}
        if since:
            params["created_at"] = f"gte.{since}"
        bought = catalogue.select_all("meme_purchases", params)
        meme_ids = sorted({b["item_id"] for b in bought if b["kind"] == "meme"})
        pack_ids = sorted({b["item_id"] for b in bought if b["kind"] == "pack"})
        info: dict[str, tuple[str, str]] = {}
        for table, ids, fields in (("memes", meme_ids, "id,title,category"), ("meme_packs", pack_ids, "id,title")):
            for start in range(0, len(ids), 100):
                for m in db.select(table, {"select": fields, "id": f"in.({','.join(ids[start:start + 100])})"}):
                    info[m["id"]] = (m.get("title") or "[Meme]", m.get("category") or "Packs")
        for b in bought:
            title, category = info.get(b["item_id"], ("[Removed]", "Packs" if b["kind"] == "pack" else "Removed"))
            count("memes", category, b["item_id"], title, 1, b["price"])
    best = lambda rows: sorted(rows, key=lambda e: (-e["total"], -e["qty"], str(e.get("title") or e.get("category"))))  # noqa: E731
    return ProductSales(period=period, kinds=list(kinds.values()), categories=best(list(cats.values()))[:12], top=best(list(top.values()))[:10])

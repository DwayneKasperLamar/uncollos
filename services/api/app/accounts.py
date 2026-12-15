"""Deleting an account, which Google Play requires of any app where people can make one.

Removed: the sign-in itself, saved addresses, phones to alert, in-app notices, the name on certificates, and a store application
that was never approved. Kept: paid orders, because a business has to keep records of what it was paid for.
Safe to repeat: if the last step fails, pressing again finishes the job."""

import logging

import httpx
from fastapi import HTTPException

from app import db, stores, team
from app.config import settings

log = logging.getLogger("uncollos.accounts")


def _delete_sign_in(user_id: str) -> None:
    try:
        resp = httpx.delete(f"{settings.supabase_url}/auth/v1/admin/users/{user_id}", timeout=15,
                            headers={"apikey": settings.supabase_service_key, "Authorization": f"Bearer {settings.supabase_service_key}"})
    except httpx.HTTPError as exc:
        log.error("could not delete a sign-in: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Could not finish deleting. Try again.")
    if resp.status_code not in (200, 204, 404):
        log.error("sign-in service refused a deletion (%s): %s", resp.status_code, resp.text[:200])
        raise HTTPException(status_code=503, detail="Could not finish deleting. Try again.")


def delete(user_id: str, email: str | None, by_staff: bool = False) -> None:
    """`by_staff`: a super admin is deleting someone else's account, so the refusals are worded for them."""
    if email and team.role_of(email.lower()):
        raise HTTPException(status_code=409, detail="They are on the Uncollos team. Remove them from the Team page first." if by_staff
                            else "You are on the Uncollos team. Ask to be removed from the team first.")
    store = stores.mine(user_id) if db.table_exists("stores") else None
    if store and store["status"] == "partner":
        raise HTTPException(status_code=409, detail="They run a partner store. Close the store first." if by_staff
                            else "You run a partner store. Write to us to close the store first.")
    if db.table_exists("artwork_copies"):
        forget = {"show_owner": False, "owner_name": ""} if db.column_exists("artwork_copies", "show_owner") else {}
        db.update("artwork_copies", {"user_id": f"eq.{user_id}"}, {"user_id": None, **forget})
    if store:
        db.delete("stores", {"user_id": f"eq.{user_id}"})
    if db.table_exists("orders"):
        db.update("orders", {"user_id": f"eq.{user_id}", "status": "eq.waiting"}, {"status": "cancelled"})
    if db.table_exists("ticket_orders"):
        db.update("ticket_orders", {"user_id": f"eq.{user_id}", "status": "eq.waiting"}, {"status": "cancelled"})
    for table in ("addresses", "push_tokens", "user_notices", "notice_reads"):
        if db.table_exists(table):
            db.delete(table, {"user_id": f"eq.{user_id}"})
    _delete_sign_in(user_id)

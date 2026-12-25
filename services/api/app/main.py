import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import goyar, migrate, paystack, server_log
from app.config import settings
from app.deps.auth import CurrentUser, require_user
from app.routers import atelier, atelier_ai, atelier_claims, atelier_creators, atelier_delivery, atelier_events, atelier_frames, atelier_furniture, atelier_home, atelier_marketing, atelier_media, atelier_memes, atelier_orders, atelier_page, atelier_prices, atelier_stores, atelier_team, atelier_users, auth_public, catalogue, claims, creators, me as my_things, memes, orders, pages, stores, webchat, website

@asynccontextmanager
async def lifespan(_app: FastAPI):
    server_log.install()  # server errors also go to the Atelier's Errors page
    migrate.start_in_background()  # applies any new migration file; does nothing without DATABASE_URL
    goyar.start_in_background()  # hears what Goyar has to say; does nothing until it is connected
    yield


app = FastAPI(
    lifespan=lifespan,
    title="Uncollos API",
    # No public map of the API unless explicitly enabled (see config.enable_docs).
    docs_url="/docs" if settings.enable_docs else None,
    redoc_url=None,
    openapi_url="/openapi.json" if settings.enable_docs else None,
)

# Lets a staff website (a different origin) call this service from a browser. The phone app does not need it.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=["X-Next-Offset"],  # so the web build of the app can read where the next page starts
)


app.include_router(catalogue.router)
app.include_router(auth_public.router)
app.include_router(atelier.router)
app.include_router(atelier_ai.router)
app.include_router(atelier_prices.router)
app.include_router(atelier_frames.router)
app.include_router(atelier_events.router)
app.include_router(atelier_media.router)
app.include_router(atelier_users.router)
app.include_router(atelier_team.router)
app.include_router(atelier_orders.router)
app.include_router(atelier_furniture.router)
app.include_router(atelier_home.router)
app.include_router(atelier_home.look_router)
app.include_router(atelier_marketing.router)
app.include_router(orders.router)
app.include_router(stores.router)
app.include_router(atelier_stores.router)
app.include_router(atelier_page.router)
app.include_router(atelier_delivery.router)
app.include_router(atelier_creators.router)
app.include_router(atelier_claims.router)
app.include_router(creators.router)
app.include_router(claims.router)
app.include_router(memes.router)
app.include_router(atelier_memes.router)
app.include_router(my_things.router)
app.include_router(pages.router)
app.include_router(website.router)
app.include_router(webchat.router)


@app.get("/health")
def health():
    # The commit Railway built, so "is the new version running?" can be answered from outside.
    commit = os.environ.get("RAILWAY_GIT_COMMIT_SHA", "")[:7]
    # "payments" only says whether a Paystack key is set (never the key), so "is payment on?" can be answered from outside.
    return {"status": "ok", **({"commit": commit} if commit else {}), "migrations": migrate.status(), "payments": "on" if paystack.configured() else "off"}


@app.get("/v1/me", response_model=CurrentUser, response_model_exclude={"role", "name"})
def me(user: CurrentUser = Depends(require_user)):
    """Who am I, as far as the server is concerned. Proves sign-in works from the phone to the database."""
    return user

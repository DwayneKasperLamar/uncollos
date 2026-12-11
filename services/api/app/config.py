import re
from urllib.parse import urlparse

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Values come from real environment variables when hosted (Railway Variables), or from a
    # git-ignored `.env` file next to pyproject.toml when working locally.
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # supabase_url <- SUPABASE_URL, and so on. No defaults on purpose: if one is missing the
    # service refuses to start ("fail fast") instead of failing later on a real request.
    supabase_url: str
    supabase_anon_key: str
    supabase_service_key: str

    # Browsers only let a website call this service from allowed origins. The phone app is not a
    # browser, so it is not affected. Comma-separated: CORS_ORIGINS=http://localhost:3000,https://staff.example.com
    cors_origins: str = "http://localhost:3000"

    # Who counts as staff: a comma-separated list of email addresses (STAFF_EMAILS=a@x.com,b@y.com). Empty means
    # nobody, and every Atelier address then answers "not found". Staff must also have confirmed their email.
    staff_emails: str = ""

    # Photo storage: the Cloudinary account shared with Dwayne's other projects (Cloudinary dashboard > Settings > API Keys).
    # Optional so the public catalogue still runs without them; an upload then says storage is not set up.
    # Everything of ours goes under one root folder, so it never mixes with another project's files.
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""
    cloudinary_root_folder: str = "Uncollos"

    # Naming artworks with AI goes through fal.ai (one key reaches many models). Only the secret key must live here; the model name,
    # the rules and the on/off are Atelier settings. FAL_MODEL is just the starting model until one is chosen there.
    fal_key: str = ""
    fal_model: str = "google/gemini-2.5-flash"

    # Taking payment (Paystack dashboard > Settings > API Keys & Webhooks). The secret key only; it never leaves the server.
    # Empty means payment is switched off and the app's Pay button says Soon.
    paystack_secret_key: str = ""

    # Sending email (Resend). Used to tell a store its application was decided, that a customer is on the way, that an album arrived.
    # Empty means no email is sent; the same things still show inside the app. MAIL_FROM must be an address on a domain verified in Resend.
    resend_api_key: str = ""
    mail_from: str = "Uncollos <no-reply@uncollos.site>"

    # How the server applies database migrations by itself (see app/migrate.py). Supabase: Connect > Session pooler > copy the URI,
    # put your database password in it. Optional: without it, nothing is migrated automatically.
    database_url: str = ""

    # The interactive /docs page lists every endpoint. Off unless asked for, so a public
    # deployment does not publish a map of the API.
    enable_docs: bool = False

    # A key pasted into a dashboard can pick up a line break or a space, and a line break inside a
    # request header makes every call fail. None of these values contains one, so they are removed.
    @field_validator("supabase_url", "supabase_anon_key", "supabase_service_key")
    @classmethod
    def _no_whitespace(cls, value: str) -> str:
        cleaned = "".join(value.split())
        if not cleaned:
            raise ValueError("must not be empty")
        return cleaned

    @field_validator("cloudinary_cloud_name", "cloudinary_api_key", "cloudinary_api_secret")
    @classmethod
    def _no_whitespace_cloudinary(cls, value: str) -> str:
        return "".join(value.split())  # same reason as above; empty is allowed (not set up)

    @field_validator("fal_key", "fal_model", "paystack_secret_key", "resend_api_key")
    @classmethod
    def _no_whitespace_fal(cls, value: str) -> str:
        return "".join(value.split())  # a pasted key can carry a line break; empty is allowed (not set up)

    @field_validator("cloudinary_root_folder")
    @classmethod
    def _root_folder(cls, value: str) -> str:
        cleaned = value.strip().strip("/")
        if not re.fullmatch(r"[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*", cleaned):
            raise ValueError("CLOUDINARY_ROOT_FOLDER may hold only letters, digits, - and _ (and / between folders)")
        return cleaned

    @property
    def staff_email_set(self) -> set[str]:
        return {e.strip().lower() for e in self.staff_emails.split(",") if e.strip()}

    @property
    def cors_origin_list(self) -> list[str]:
        """The allowed browser origins, checked strictly.

        An origin is scheme + host (+ port) and nothing else. A path such as
        "https://example.com/admin" would silently never match, so it is rejected loudly.
        """
        origins = []
        for raw in self.cors_origins.split(","):
            raw = raw.strip()
            if not raw:
                continue
            u = urlparse(raw)
            if u.scheme not in ("http", "https") or not u.netloc or u.path not in ("", "/") or u.query or u.fragment:
                raise ValueError(
                    f"CORS_ORIGINS entry {raw!r} is not a valid origin. Use only scheme and host, "
                    "for example https://staff.example.com (no path, no wildcards)."
                )
            origins.append(f"{u.scheme}://{u.netloc}")
        return origins


settings = Settings()

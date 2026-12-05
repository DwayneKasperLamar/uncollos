# How Railway builds and runs the Uncollos server. Railway reads this file by itself.
# In Railway, set the service's Root Directory to services/api so this is the Dockerfile it finds.
# Same shape as FreszBasket's: libraries first (reused while only the code changes), then the code.

FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim

ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PYTHONUNBUFFERED=1
WORKDIR /srv/api

COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY app ./app
COPY migrations ./migrations

ENV PATH="/srv/api/.venv/bin:$PATH"

# The host gives the port in $PORT. --proxy-headers because Railway sits in front and speaks https for us.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]

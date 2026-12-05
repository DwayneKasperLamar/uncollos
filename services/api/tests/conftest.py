import os

# Settings() refuses to start without these, so give tests harmless fake values before anything
# imports app.config. Real environment variables and .env are never needed for tests.
os.environ.setdefault("SUPABASE_URL", "http://supabase.test")
os.environ.setdefault("SUPABASE_ANON_KEY", "test-anon-key")
os.environ.setdefault("SUPABASE_SERVICE_KEY", "test-service-key")
# Tests must not depend on a developer's local .env, which may enable the docs page.
os.environ.setdefault("ENABLE_DOCS", "false")
os.environ.setdefault("CORS_ORIGINS", "https://staff.test")

# The one staff account the Atelier tests sign in as.
os.environ.setdefault("STAFF_EMAILS", "boss@uncollos.test, Second@Uncollos.test")

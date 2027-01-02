"""Vercel Python serverless entry point for MediCore."""
import os
import sys
from pathlib import Path
from urllib.parse import parse_qsl, urlencode

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
sys.path.insert(0, str(BACKEND_DIR))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "medicore.settings.prod")

from django.core.wsgi import get_wsgi_application  # noqa: E402

_django_app = get_wsgi_application()


def app(environ, start_response):
    # Vercel rewrites /api/* etc. to /api/index?__path=/api/... ; restore
    # the original path so Django URL routing sees it.
    pairs = parse_qsl(environ.get("QUERY_STRING", ""), keep_blank_values=True)
    paths = [v for k, v in pairs if k == "__path"]
    if paths:
        environ["PATH_INFO"] = paths[0]
        environ["QUERY_STRING"] = urlencode([(k, v) for k, v in pairs if k != "__path"])
    return _django_app(environ, start_response)

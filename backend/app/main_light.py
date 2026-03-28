"""
Compatibility entrypoint for lightweight local development.

The main application now defers heavyweight imports until the related
endpoints are invoked, so `app.main:app` is already safe for local use.
This module is kept as a stable alias for older run commands.
"""

from app.main import app


__all__ = ["app"]

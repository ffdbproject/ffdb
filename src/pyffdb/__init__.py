"""pyffdb — Official Python client for the Flora and Fauna Database of Bangladesh (FFDB)."""

from __future__ import annotations

from .client import DEFAULT_BASE_URL, FFDBClient, __version__
from .exceptions import FFDBAPIError, FFDBError, FFDBRateLimitError

_default_client: FFDBClient | None = None


def _get_default_client() -> FFDBClient:
    global _default_client
    if _default_client is None:
        _default_client = FFDBClient()
    return _default_client


def load_dataset(**kwargs):
    """Download and cache the full published FFDB dataset locally."""
    return _get_default_client().load_dataset(**kwargs)


def list_species(**kwargs):
    """List published species with optional pagination and filters."""
    return _get_default_client().list_species(**kwargs)


def species(species_id, **kwargs):
    """Fetch full details for a single species by public_id."""
    return _get_default_client().species(species_id, **kwargs)


def search(query, **kwargs):
    """Search species across scientific, English, and Bengali names."""
    return _get_default_client().search(query, **kwargs)


def suggest(query, **kwargs):
    """Get autocomplete suggestions for a partial species name."""
    return _get_default_client().suggest(query, **kwargs)


def clear_cache() -> int:
    """Clear the local pyffdb disk cache."""
    return _get_default_client().clear_cache()


__all__ = [
    "DEFAULT_BASE_URL",
    "FFDBAPIError",
    "FFDBClient",
    "FFDBError",
    "FFDBRateLimitError",
    "__version__",
    "clear_cache",
    "list_species",
    "load_dataset",
    "search",
    "species",
    "suggest",
]

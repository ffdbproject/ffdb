"""HTTP client for the Flora and Fauna Database of Bangladesh (FFDB) API."""

from __future__ import annotations

import json
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from .cache import DiskCache
from .exceptions import FFDBAPIError, FFDBError, FFDBRateLimitError

__version__ = "0.1.0"
DEFAULT_BASE_URL = "https://ffdb.bd/api"
DEFAULT_USER_AGENT = f"pyffdb/{__version__} (+https://ffdb.bd)"


def _unwrap_proxy_url(url: str | None) -> str | None:
    """Return a direct external image URL instead of any /api/image-proxy wrapper."""
    if not url or not isinstance(url, str):
        return url
    if "/image-proxy" not in url:
        return url
    try:
        parsed = urllib.parse.urlparse(url)
        qs = urllib.parse.parse_qs(parsed.query)
        target = qs.get("url", [None])[0]
        return target or url
    except Exception:
        return url


def _normalize_species_media(record: dict[str, Any]) -> dict[str, Any]:
    """Ensure image URLs in a species record point directly to their source."""
    if not isinstance(record, dict):
        return record
    out = dict(record)
    if "primary_image" in out:
        out["primary_image"] = _unwrap_proxy_url(out.get("primary_image"))
    if isinstance(out.get("images"), list):
        cleaned_images = []
        for img in out["images"]:
            if isinstance(img, dict):
                copy_img = dict(img)
                if "image_url" in copy_img:
                    copy_img["image_url"] = _unwrap_proxy_url(copy_img.get("image_url"))
                if "thumbnail_url" in copy_img:
                    copy_img["thumbnail_url"] = _unwrap_proxy_url(copy_img.get("thumbnail_url"))
                cleaned_images.append(copy_img)
            else:
                cleaned_images.append(img)
        out["images"] = cleaned_images
    return out


def _records_to_dataframe(records: list[dict[str, Any]]):
    """Convert species records to a pandas DataFrame (optional dependency)."""
    try:
        import pandas as pd
    except ImportError as exc:
        raise FFDBError(
            "pandas is required when as_dataframe=True. Install with: pip install pyffdb[pandas]"
        ) from exc

    flattened = []
    for rec in records:
        row = dict(rec)
        tax = row.pop("taxonomy", None)
        if isinstance(tax, dict):
            for key, value in tax.items():
                row.setdefault(f"taxonomy_{key}", value)
        flattened.append(row)
    return pd.DataFrame(flattened)


class FFDBClient:
    """Client for FFDB's public REST API with disk caching and polite throttling."""

    def __init__(
        self,
        base_url: str = DEFAULT_BASE_URL,
        *,
        cache_dir: str | Path | None = None,
        cache_ttl: float = 3600.0,
        dump_ttl: float = 86400.0,
        min_interval: float = 0.35,
        timeout: float = 20.0,
        max_retries: int = 2,
        user_agent: str = DEFAULT_USER_AGENT,
    ):
        self.base_url = base_url.rstrip("/")
        self.cache = DiskCache(cache_dir)
        self.cache_ttl = float(cache_ttl)
        self.dump_ttl = float(dump_ttl)
        self.min_interval = max(0.0, float(min_interval))
        self.timeout = float(timeout)
        self.max_retries = max(0, int(max_retries))
        self.user_agent = user_agent
        self._lock = threading.Lock()
        self._last_request_at = 0.0

    def _throttle(self) -> None:
        if self.min_interval <= 0:
            return
        with self._lock:
            now = time.monotonic()
            wait = self.min_interval - (now - self._last_request_at)
            if wait > 0:
                time.sleep(wait)
            self._last_request_at = time.monotonic()

    def _request_json(
        self,
        path: str,
        params: dict[str, Any] | None = None,
        *,
        ttl: float | None = None,
        refresh: bool = False,
    ) -> dict[str, Any]:
        query = urllib.parse.urlencode(
            {k: v for k, v in (params or {}).items() if v is not None and v != ""},
            doseq=True,
        )
        url = f"{self.base_url}/{path.lstrip('/')}"
        if query:
            url = f"{url}?{query}"

        effective_ttl = self.cache_ttl if ttl is None else ttl
        if not refresh and effective_ttl > 0:
            cached = self.cache.get(url, effective_ttl)
            if cached is not None:
                return cached

        attempts = self.max_retries + 1
        for attempt in range(attempts):
            self._throttle()
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": self.user_agent,
                    "Accept": "application/json",
                },
                method="GET",
            )
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                    raw = resp.read().decode("utf-8")
                    payload = json.loads(raw)
                if effective_ttl > 0:
                    self.cache.set(url, payload)
                return payload
            except urllib.error.HTTPError as err:
                if err.code == 429:
                    retry_after_raw = err.headers.get("Retry-After") if err.headers else None
                    try:
                        retry_after = float(retry_after_raw) if retry_after_raw else 2.0 * (attempt + 1)
                    except ValueError:
                        retry_after = 2.0 * (attempt + 1)
                    if attempt < self.max_retries:
                        time.sleep(min(retry_after, 30.0))
                        continue
                    raise FFDBRateLimitError(
                        "FFDB API rate limit exceeded (HTTP 429).",
                        retry_after=retry_after,
                    ) from err
                body = ""
                try:
                    body = err.read().decode("utf-8", errors="ignore")
                except Exception:
                    pass
                raise FFDBAPIError(
                    f"FFDB API error HTTP {err.code}: {body or err.reason}",
                    status_code=err.code,
                ) from err
            except urllib.error.URLError as err:
                if attempt < self.max_retries:
                    time.sleep(1.0 * (attempt + 1))
                    continue
                raise FFDBError(f"Network error contacting FFDB API: {err.reason}") from err

        raise FFDBError("Request failed after retries.")

    def load_dataset(
        self,
        *,
        as_dataframe: bool = False,
        refresh: bool = False,
        category: str | None = None,
        conservation_status: str | None = None,
    ) -> list[dict[str, Any]] | Any:
        """
        Download /api/public/data-dump?format=json once and cache it locally.
        Subsequent calls filter offline from the local cache with zero server load.
        """
        payload = self._request_json(
            "/public/data-dump",
            params={"format": "json"},
            ttl=self.dump_ttl,
            refresh=refresh,
        )
        records = [_normalize_species_media(r) for r in (payload.get("data") or [])]

        if category:
            cat = category.strip().lower()
            records = [r for r in records if (r.get("category") or "").lower() == cat]
        if conservation_status:
            status = conservation_status.strip().upper()
            records = [r for r in records if (r.get("conservation_status") or "").upper() == status]

        if as_dataframe:
            return _records_to_dataframe(records)
        return records

    def list_species(
        self,
        *,
        page: int = 1,
        limit: int = 20,
        category: str | None = None,
        conservation_status: str | None = None,
        origin: str | None = None,
        cursor: str | None = None,
        as_dataframe: bool = False,
        refresh: bool = False,
    ) -> dict[str, Any] | Any:
        """Fetch a paginated list of published species from GET /api/species."""
        payload = self._request_json(
            "/species",
            params={
                "page": page,
                "limit": limit,
                "category": category,
                "conservation_status": conservation_status,
                "origin": origin,
                "cursor": cursor,
            },
            refresh=refresh,
        )
        rows = [_normalize_species_media(r) for r in (payload.get("data") or [])]
        if as_dataframe:
            return _records_to_dataframe(rows)
        return {
            "data": rows,
            "pagination": payload.get("pagination") or {},
        }

    def species(self, species_id: int | str, *, refresh: bool = False) -> dict[str, Any]:
        """Fetch a single published species by public_id (or internal id) from GET /api/species/:id."""
        payload = self._request_json(f"/species/{species_id}", refresh=refresh)
        return _normalize_species_media(payload.get("data") or {})

    def search(
        self,
        query: str,
        *,
        category: str | None = None,
        page: int = 1,
        limit: int = 20,
        as_dataframe: bool = False,
        refresh: bool = False,
    ) -> dict[str, Any] | Any:
        """Search species by scientific, English, or Bengali name via GET /api/search."""
        if not query or not str(query).strip():
            raise ValueError("query must be a non-empty string")
        payload = self._request_json(
            "/search",
            params={
                "q": str(query).strip(),
                "category": category,
                "page": page,
                "limit": limit,
            },
            refresh=refresh,
        )
        rows = [_normalize_species_media(r) for r in (payload.get("data") or [])]
        if as_dataframe:
            return _records_to_dataframe(rows)
        return {
            "query": payload.get("query", str(query).strip()),
            "data": rows,
            "pagination": payload.get("pagination") or {},
        }

    def suggest(self, query: str, *, refresh: bool = False) -> list[dict[str, Any]]:
        """Autocomplete suggestions from GET /api/search/suggest."""
        if not query or len(str(query).strip()) < 2:
            return []
        payload = self._request_json(
            "/search/suggest",
            params={"q": str(query).strip()},
            refresh=refresh,
        )
        return [_normalize_species_media(r) for r in (payload.get("data") or [])]

    def clear_cache(self) -> int:
        """Remove all cached JSON files from the local disk cache."""
        return self.cache.clear()

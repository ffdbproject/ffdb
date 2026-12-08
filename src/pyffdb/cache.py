"""Local disk cache for pyffdb responses and bulk dataset dumps."""

from __future__ import annotations

import hashlib
import json
import os
import time
from pathlib import Path
from typing import Any


def default_cache_dir() -> Path:
    env_dir = os.environ.get("FFDB_CACHE_DIR")
    if env_dir:
        return Path(env_dir).expanduser()
    return Path.home() / ".cache" / "pyffdb"


class DiskCache:
    """Simple JSON file cache with per-entry TTL."""

    def __init__(self, cache_dir: str | Path | None = None):
        self.cache_dir = Path(cache_dir).expanduser() if cache_dir else default_cache_dir()

    def _path_for_key(self, key: str) -> Path:
        digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
        return self.cache_dir / f"{digest}.json"

    def get(self, key: str, ttl_seconds: float) -> Any | None:
        if ttl_seconds <= 0:
            return None
        path = self._path_for_key(key)
        if not path.exists():
            return None
        try:
            with path.open("r", encoding="utf-8") as fh:
                entry = json.load(fh)
            created_at = float(entry.get("created_at", 0))
            if (time.time() - created_at) > ttl_seconds:
                return None
            return entry.get("payload")
        except (OSError, ValueError, TypeError):
            return None

    def set(self, key: str, payload: Any) -> None:
        try:
            self.cache_dir.mkdir(parents=True, exist_ok=True)
            path = self._path_for_key(key)
            tmp_path = path.with_suffix(".tmp")
            with tmp_path.open("w", encoding="utf-8") as fh:
                json.dump({"created_at": time.time(), "payload": payload}, fh, ensure_ascii=False)
            tmp_path.replace(path)
        except OSError:
            # Caching failures should never break API reads
            pass

    def clear(self) -> int:
        if not self.cache_dir.exists():
            return 0
        removed = 0
        for item in self.cache_dir.glob("*.json"):
            try:
                item.unlink()
                removed += 1
            except OSError:
                pass
        return removed

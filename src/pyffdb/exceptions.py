"""Custom exceptions for pyffdb."""


class FFDBError(Exception):
    """Base exception for pyffdb errors."""


class FFDBAPIError(FFDBError):
    """Raised when the FFDB API returns an HTTP or payload error."""

    def __init__(self, message: str, status_code: int | None = None):
        super().__init__(message)
        self.status_code = status_code


class FFDBRateLimitError(FFDBAPIError):
    """Raised when rate limits are exceeded even after backoff."""

    def __init__(self, message: str, retry_after: float | None = None):
        super().__init__(message, status_code=429)
        self.retry_after = retry_after

from __future__ import annotations

import hashlib
import hmac
import os


def hash_secret(secret: str, salt: bytes | None = None) -> str:
    """Hash passwords or door PINs with stdlib PBKDF2-HMAC-SHA256."""
    used_salt = salt or os.urandom(16)
    digest = hashlib.pbkdf2_hmac('sha256', secret.encode('utf-8'), used_salt, 100_000)
    return f'{used_salt.hex()}:{digest.hex()}'


def verify_secret(secret: str, encoded: str) -> bool:
    """Verify a plaintext secret against a stored PBKDF2 hash."""
    try:
        salt_hex, digest_hex = encoded.split(':', 1)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
        actual = hashlib.pbkdf2_hmac('sha256', secret.encode('utf-8'), salt, 100_000)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False

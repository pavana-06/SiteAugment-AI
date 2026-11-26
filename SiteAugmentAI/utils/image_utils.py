"""Safe image decoding, metrics, and session-folder helpers."""
from __future__ import annotations

import shutil
import time
from pathlib import Path
from uuid import UUID

import cv2
import numpy as np
from PIL import Image, UnidentifiedImageError


class ImageValidationError(ValueError):
    """Raised when user-provided image data is unsupported or malformed."""


def allowed_file(filename: str, allowed_extensions: set[str]) -> bool:
    return bool(filename and "." in filename and filename.rsplit(".", 1)[1].lower() in allowed_extensions)


def validate_image_bytes(data: bytes) -> tuple[np.ndarray, dict[str, int | str]]:
    """Verify image contents with Pillow then decode a BGR image with OpenCV."""
    if not data:
        raise ImageValidationError("The uploaded file is empty.")
    try:
        from io import BytesIO

        with Image.open(BytesIO(data)) as pil_image:
            pil_image.verify()
        with Image.open(BytesIO(data)) as pil_image:
            pil_image.load()
            width, height = pil_image.size
            image_format = pil_image.format or "Unknown"
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ImageValidationError("The uploaded file is not a readable PNG or JPEG image.") from exc
    decoded = cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_COLOR)
    if decoded is None or decoded.size == 0:
        raise ImageValidationError("The image could not be decoded.")
    if width < 2 or height < 2:
        raise ImageValidationError("Image dimensions must be at least 2 × 2 pixels.")
    return decoded, {"width": width, "height": height, "format": image_format}


def image_metrics(original: np.ndarray, augmented: np.ndarray) -> dict[str, float | int]:
    """Return transformation measurements, not model-performance claims."""
    if original.shape != augmented.shape:
        raise ValueError("Metric images must have identical dimensions.")
    original_float = original.astype(np.float64)
    augmented_float = augmented.astype(np.float64)
    mse = float(np.mean((original_float - augmented_float) ** 2))
    psnr = 99.0 if mse == 0 else float(20 * np.log10(255.0 / np.sqrt(mse)))
    first = cv2.cvtColor(original, cv2.COLOR_BGR2GRAY).astype(np.float64)
    second = cv2.cvtColor(augmented, cv2.COLOR_BGR2GRAY).astype(np.float64)
    mean_first, mean_second = float(first.mean()), float(second.mean())
    variance_first, variance_second = float(first.var()), float(second.var())
    covariance = float(((first - mean_first) * (second - mean_second)).mean())
    c1, c2 = 6.5025, 58.5225
    ssim = ((2 * mean_first * mean_second + c1) * (2 * covariance + c2)) / (
        (mean_first**2 + mean_second**2 + c1) * (variance_first + variance_second + c2)
    )
    return {
        "psnr": round(psnr, 2),
        "ssim": round(float(np.clip(ssim, -1, 1)), 4),
        "original_mean": round(float(first.mean()), 1),
        "augmented_mean": round(float(second.mean()), 1),
        "width": int(original.shape[1]),
        "height": int(original.shape[0]),
    }


def is_valid_session_id(value: str) -> bool:
    try:
        UUID(value, version=4)
        return True
    except (ValueError, AttributeError, TypeError):
        return False


def clean_expired_session_folders(root: Path, ttl_hours: int) -> int:
    """Remove only UUID-named session folders older than the configured TTL."""
    if not root.exists():
        return 0
    cutoff = time.time() - ttl_hours * 3600
    removed = 0
    for candidate in root.iterdir():
        if candidate.is_dir() and is_valid_session_id(candidate.name) and candidate.stat().st_mtime < cutoff:
            shutil.rmtree(candidate, ignore_errors=True)
            removed += 1
    return removed

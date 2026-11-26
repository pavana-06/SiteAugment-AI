"""Lighting and gamma correction transformations."""
from __future__ import annotations

import cv2
import numpy as np


def _as_uint8(image: np.ndarray) -> np.ndarray:
    if not isinstance(image, np.ndarray) or image.ndim not in (2, 3) or image.size == 0:
        raise ValueError("A non-empty image array is required.")
    return np.clip(image, 0, 255).astype(np.uint8)


def adjust_brightness(image: np.ndarray, delta: float) -> np.ndarray:
    """Add a bounded brightness offset in the range -100 to 100."""
    if not -100 <= float(delta) <= 100:
        raise ValueError("Brightness delta must be between -100 and 100.")
    return cv2.convertScaleAbs(_as_uint8(image), alpha=1.0, beta=float(delta))


def gamma_correction(image: np.ndarray, gamma: float) -> np.ndarray:
    """Apply gamma correction. Values below 1 brighten and values above 1 darken."""
    gamma = float(gamma)
    if not 0.2 <= gamma <= 4.0:
        raise ValueError("Gamma must be between 0.2 and 4.0.")
    table = np.array([((value / 255.0) ** gamma) * 255 for value in range(256)])
    return cv2.LUT(_as_uint8(image), table.astype(np.uint8))

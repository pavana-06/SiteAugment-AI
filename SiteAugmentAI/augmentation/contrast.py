"""Contrast augmentation."""
from __future__ import annotations

import cv2
import numpy as np


def adjust_contrast(image: np.ndarray, factor: float) -> np.ndarray:
    """Scale contrast around a neutral factor of 1.0."""
    factor = float(factor)
    if not 0.35 <= factor <= 2.5:
        raise ValueError("Contrast factor must be between 0.35 and 2.5.")
    if not isinstance(image, np.ndarray) or image.size == 0:
        raise ValueError("A non-empty image array is required.")
    return cv2.convertScaleAbs(image, alpha=factor, beta=128 * (1 - factor))

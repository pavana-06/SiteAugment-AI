"""Partial construction-scene obstruction simulation."""
from __future__ import annotations

import cv2
import numpy as np


def add_occlusion(image: np.ndarray, coverage: float, rng: np.random.Generator) -> np.ndarray:
    """Add a muted rectangular obstruction covering a small controlled image region."""
    coverage = float(coverage)
    if not 0.02 <= coverage <= 0.30:
        raise ValueError("Occlusion coverage must be between 0.02 and 0.30.")
    if not isinstance(image, np.ndarray) or image.size == 0:
        raise ValueError("A non-empty image array is required.")
    height, width = image.shape[:2]
    ratio = float(rng.uniform(0.65, 1.55))
    rectangle_height = max(2, int(np.sqrt((coverage * height * width) / ratio)))
    rectangle_width = max(2, int(rectangle_height * ratio))
    rectangle_height = min(rectangle_height, height - 1)
    rectangle_width = min(rectangle_width, width - 1)
    x = int(rng.integers(0, max(1, width - rectangle_width)))
    y = int(rng.integers(0, max(1, height - rectangle_height)))
    overlay = image.copy()
    color = tuple(int(value) for value in rng.integers(35, 105, size=3))
    cv2.rectangle(overlay, (x, y), (x + rectangle_width, y + rectangle_height), color, thickness=-1)
    softened = cv2.GaussianBlur(overlay, (5, 5), 0)
    result = image.copy()
    result[y : y + rectangle_height, x : x + rectangle_width] = softened[y : y + rectangle_height, x : x + rectangle_width]
    return result

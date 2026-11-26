"""Natural-looking polygon shadow simulation."""
from __future__ import annotations

import cv2
import numpy as np


def add_shadow(
    image: np.ndarray, opacity: float, rng: np.random.Generator, angle: float | None = None
) -> np.ndarray:
    """Overlay a soft directional polygon shadow without hiding the whole frame."""
    if not isinstance(image, np.ndarray) or image.size == 0:
        raise ValueError("A non-empty image array is required.")
    opacity = float(opacity)
    if not 0.08 <= opacity <= 0.65:
        raise ValueError("Shadow opacity must be between 0.08 and 0.65.")

    height, width = image.shape[:2]
    theta = np.deg2rad(float(angle if angle is not None else rng.uniform(-35, 35)))
    center_x = int(rng.uniform(width * 0.25, width * 0.75))
    center_y = int(rng.uniform(height * 0.25, height * 0.75))
    long_axis = max(width, height) * rng.uniform(0.48, 0.75)
    short_axis = max(width, height) * rng.uniform(0.18, 0.34)
    direction = np.array([np.cos(theta), np.sin(theta)])
    perpendicular = np.array([-direction[1], direction[0]])
    corners = []
    for sign_long, sign_short in ((-1, -1), (-1, 1), (1, 1), (1, -1)):
        point = np.array([center_x, center_y]) + sign_long * long_axis * direction + sign_short * short_axis * perpendicular
        corners.append(point.astype(np.int32))

    mask = np.zeros((height, width), dtype=np.uint8)
    cv2.fillConvexPoly(mask, np.asarray(corners), 255)
    blur_size = max(9, int(min(width, height) * 0.06) | 1)
    mask = cv2.GaussianBlur(mask, (blur_size, blur_size), 0)
    alpha = (mask.astype(np.float32) / 255.0) * opacity
    result = image.astype(np.float32) * (1.0 - alpha[..., None])
    return np.clip(result, 0, 255).astype(np.uint8)

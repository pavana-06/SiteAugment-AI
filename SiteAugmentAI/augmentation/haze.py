"""Dust and haze simulation using atmospheric-light blending."""
from __future__ import annotations

import cv2
import numpy as np


def add_haze(image: np.ndarray, intensity: float, rng: np.random.Generator) -> np.ndarray:
    """Blend a warm atmospheric veil and low-frequency dust variation into an image."""
    intensity = float(intensity)
    if not 1 <= intensity <= 100:
        raise ValueError("Haze intensity must be between 1 and 100.")
    if not isinstance(image, np.ndarray) or image.size == 0:
        raise ValueError("A non-empty image array is required.")
    height, width = image.shape[:2]
    alpha = 0.04 + intensity * 0.0045
    small_h, small_w = max(2, height // 24), max(2, width // 24)
    texture = rng.normal(0.5, 0.18, (small_h, small_w)).astype(np.float32)
    texture = cv2.resize(texture, (width, height), interpolation=cv2.INTER_CUBIC)
    texture = cv2.GaussianBlur(texture, (0, 0), max(2, min(width, height) / 24))
    texture = cv2.normalize(texture, None, 0, 1, cv2.NORM_MINMAX)
    alpha_map = np.clip(alpha * (0.70 + texture * 0.55), 0, 0.58)[..., None]
    atmospheric_light = np.array([190, 205, 218], dtype=np.float32)  # BGR, softly blue-grey
    result = image.astype(np.float32) * (1 - alpha_map) + atmospheric_light * alpha_map
    return np.clip(result, 0, 255).astype(np.uint8)

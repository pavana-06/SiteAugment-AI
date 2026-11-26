"""Sensor noise simulation."""
from __future__ import annotations

import numpy as np


def add_gaussian_noise(image: np.ndarray, intensity: float, rng: np.random.Generator) -> np.ndarray:
    """Add zero-mean sensor noise; higher intensity increases the standard deviation."""
    intensity = float(intensity)
    if not 1 <= intensity <= 100:
        raise ValueError("Noise intensity must be between 1 and 100.")
    if not isinstance(image, np.ndarray) or image.size == 0:
        raise ValueError("A non-empty image array is required.")
    sigma = 2.0 + intensity * 0.38
    noise = rng.normal(0, sigma, image.shape).astype(np.float32)
    return np.clip(image.astype(np.float32) + noise, 0, 255).astype(np.uint8)

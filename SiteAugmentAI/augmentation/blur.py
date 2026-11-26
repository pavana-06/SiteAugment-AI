"""Camera blur transformations."""
from __future__ import annotations

import cv2
import numpy as np


def gaussian_blur(image: np.ndarray, intensity: float) -> np.ndarray:
    """Apply a Gaussian blur with an intensity from 1 to 100."""
    intensity = float(intensity)
    if not 1 <= intensity <= 100:
        raise ValueError("Gaussian blur intensity must be between 1 and 100.")
    if not isinstance(image, np.ndarray) or image.size == 0:
        raise ValueError("A non-empty image array is required.")
    kernel = max(3, int(round(intensity / 10)) * 2 + 1)
    return cv2.GaussianBlur(image, (kernel, kernel), sigmaX=intensity / 22.0)


def motion_blur(image: np.ndarray, intensity: float, angle: float) -> np.ndarray:
    """Apply a directional line kernel to simulate camera movement."""
    intensity = float(intensity)
    angle = float(angle)
    if not 1 <= intensity <= 100:
        raise ValueError("Motion blur intensity must be between 1 and 100.")
    if not isinstance(image, np.ndarray) or image.size == 0:
        raise ValueError("A non-empty image array is required.")
    size = min(41, max(3, int(round(intensity / 5)) | 1))
    kernel = np.zeros((size, size), dtype=np.float32)
    cv2.line(kernel, (0, size // 2), (size - 1, size // 2), 1.0, 1)
    rotation = cv2.getRotationMatrix2D((size / 2 - 0.5, size / 2 - 0.5), angle, 1.0)
    kernel = cv2.warpAffine(kernel, rotation, (size, size))
    kernel /= max(kernel.sum(), 1e-8)
    return cv2.filter2D(image, -1, kernel)

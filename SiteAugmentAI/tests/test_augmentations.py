"""Unit tests for every SiteAugment AI transformation."""
from __future__ import annotations

import unittest

import cv2
import numpy as np

from augmentation.blur import gaussian_blur, motion_blur
from augmentation.contrast import adjust_contrast
from augmentation.haze import add_haze
from augmentation.lighting import adjust_brightness, gamma_correction
from augmentation.noise import add_gaussian_noise
from augmentation.occlusion import add_occlusion
from augmentation.pipeline import AugmentationError, apply_pipeline, validate_settings
from augmentation.shadows import add_shadow
from utils.image_utils import image_metrics


def sample_image() -> np.ndarray:
    """A high-detail deterministic BGR image that exposes each transformation."""
    image = np.zeros((96, 128, 3), dtype=np.uint8)
    for row in range(image.shape[0]):
        for column in range(image.shape[1]):
            image[row, column] = ((column * 2) % 255, (row * 2) % 255, (row + column) % 255)
    cv2.rectangle(image, (25, 20), (78, 72), (240, 220, 20), -1)
    cv2.line(image, (0, 0), (127, 95), (255, 255, 255), 2)
    return image


def all_enabled_settings() -> dict:
    operations = {}
    for name in ("brightness", "contrast", "gamma", "shadow", "gaussian_blur", "motion_blur", "noise", "occlusion", "haze"):
        operations[name] = {"enabled": True, "intensity": 35}
    for name in ("brightness", "contrast", "gamma"):
        operations[name]["direction"] = "random"
    return {"variations": 2, "seed": 1234, "operations": operations}


class AugmentationTests(unittest.TestCase):
    def setUp(self):
        self.image = sample_image()
        self.rng = np.random.default_rng(42)

    def assert_image(self, result):
        self.assertEqual(result.shape, self.image.shape)
        self.assertEqual(result.dtype, np.uint8)
        self.assertGreaterEqual(result.min(), 0)
        self.assertLessEqual(result.max(), 255)

    def test_brightness_augmentation(self):
        result = adjust_brightness(self.image, 35)
        self.assert_image(result)
        self.assertGreater(result.mean(), self.image.mean())

    def test_contrast_augmentation(self):
        result = adjust_contrast(self.image, 1.45)
        self.assert_image(result)
        self.assertFalse(np.array_equal(result, self.image))

    def test_gamma_correction(self):
        result = gamma_correction(self.image, 0.65)
        self.assert_image(result)
        self.assertGreater(result.mean(), self.image.mean())

    def test_shadow_augmentation(self):
        result = add_shadow(self.image, 0.42, self.rng)
        self.assert_image(result)
        self.assertLess(result.mean(), self.image.mean())

    def test_gaussian_blur(self):
        result = gaussian_blur(self.image, 45)
        self.assert_image(result)
        self.assertFalse(np.array_equal(result, self.image))

    def test_motion_blur(self):
        result = motion_blur(self.image, 45, 42)
        self.assert_image(result)
        self.assertFalse(np.array_equal(result, self.image))

    def test_noise_augmentation_is_reproducible(self):
        first = add_gaussian_noise(self.image, 35, np.random.default_rng(18))
        second = add_gaussian_noise(self.image, 35, np.random.default_rng(18))
        self.assert_image(first)
        self.assertTrue(np.array_equal(first, second))
        self.assertFalse(np.array_equal(first, self.image))

    def test_occlusion_augmentation(self):
        result = add_occlusion(self.image, 0.15, self.rng)
        self.assert_image(result)
        changed_pixels = np.count_nonzero(np.any(result != self.image, axis=2))
        self.assertGreater(changed_pixels, 0)
        self.assertLess(changed_pixels, self.image.shape[0] * self.image.shape[1] * 0.4)

    def test_haze_augmentation(self):
        result = add_haze(self.image, 55, self.rng)
        self.assert_image(result)
        self.assertFalse(np.array_equal(result, self.image))

    def test_combined_pipeline_and_metrics(self):
        result, operations = apply_pipeline(self.image, all_enabled_settings(), seed=567)
        self.assert_image(result)
        self.assertEqual(len(operations), 9)
        metrics = image_metrics(self.image, result)
        self.assertEqual(metrics["width"], 128)
        self.assertEqual(metrics["height"], 96)
        self.assertLess(metrics["ssim"], 1)

    def test_invalid_parameters_are_rejected(self):
        with self.assertRaises(ValueError):
            adjust_brightness(self.image, 101)
        invalid = all_enabled_settings()
        invalid["operations"]["noise"]["intensity"] = 0
        with self.assertRaises(AugmentationError):
            validate_settings(invalid)
        no_operations = all_enabled_settings()
        for operation in no_operations["operations"].values():
            operation["enabled"] = False
        with self.assertRaises(AugmentationError):
            validate_settings(no_operations)


if __name__ == "__main__":
    unittest.main()

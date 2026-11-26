"""Validation and execution of configurable augmentation pipelines."""
from __future__ import annotations

from copy import deepcopy
from typing import Any

import numpy as np

from .blur import gaussian_blur, motion_blur
from .contrast import adjust_contrast
from .haze import add_haze
from .lighting import adjust_brightness, gamma_correction
from .noise import add_gaussian_noise
from .occlusion import add_occlusion
from .shadows import add_shadow


class AugmentationError(ValueError):
    """Raised when an augmentation request cannot be safely processed."""


OPERATION_KEYS = (
    "brightness",
    "contrast",
    "gamma",
    "shadow",
    "gaussian_blur",
    "motion_blur",
    "noise",
    "occlusion",
    "haze",
)


def _number(value: Any, field: str, low: float, high: float) -> float:
    if isinstance(value, bool):
        raise AugmentationError(f"{field} must be a number.")
    try:
        number = float(value)
    except (TypeError, ValueError) as exc:
        raise AugmentationError(f"{field} must be a number.") from exc
    if not low <= number <= high:
        raise AugmentationError(f"{field} must be between {low:g} and {high:g}.")
    return number


def _choice(value: Any, field: str, choices: set[str]) -> str:
    selected = str(value or "random").lower()
    if selected not in choices:
        readable = ", ".join(sorted(choices))
        raise AugmentationError(f"{field} must be one of: {readable}.")
    return selected


def validate_settings(payload: Any, max_variations: int = 8) -> dict[str, Any]:
    """Normalise untrusted JSON settings into a safe pipeline configuration."""
    if not isinstance(payload, dict):
        raise AugmentationError("Settings must be a JSON object.")
    operations = payload.get("operations")
    if not isinstance(operations, dict):
        raise AugmentationError("Settings must include an operations object.")

    try:
        variations = int(payload.get("variations", 3))
    except (TypeError, ValueError) as exc:
        raise AugmentationError("Variations must be a whole number.") from exc
    if not 1 <= variations <= max_variations:
        raise AugmentationError(f"Variations must be between 1 and {max_variations}.")

    seed = payload.get("seed")
    if seed not in (None, ""):
        try:
            seed = int(seed)
        except (TypeError, ValueError) as exc:
            raise AugmentationError("Seed must be a whole number.") from exc
        if not 0 <= seed <= 2**32 - 1:
            raise AugmentationError("Seed must be between 0 and 4294967295.")

    result: dict[str, Any] = {"variations": variations, "seed": seed, "operations": {}}
    for key in OPERATION_KEYS:
        raw = operations.get(key, {})
        if not isinstance(raw, dict):
            raise AugmentationError(f"{key} settings must be an object.")
        enabled = raw.get("enabled", False)
        if not isinstance(enabled, bool):
            raise AugmentationError(f"{key}.enabled must be true or false.")
        config: dict[str, Any] = {"enabled": enabled}
        if key in {"brightness", "contrast", "gamma"}:
            config["intensity"] = _number(raw.get("intensity", 35), f"{key}.intensity", 1, 100)
            config["direction"] = _choice(raw.get("direction", "random"), f"{key}.direction", {"increase", "decrease", "random"})
        elif key == "shadow":
            config["intensity"] = _number(raw.get("intensity", 45), "shadow.intensity", 1, 100)
        elif key == "occlusion":
            config["intensity"] = _number(raw.get("intensity", 35), "occlusion.intensity", 1, 100)
        else:
            config["intensity"] = _number(raw.get("intensity", 35), f"{key}.intensity", 1, 100)
        result["operations"][key] = config

    if not any(config["enabled"] for config in result["operations"].values()):
        raise AugmentationError("Select at least one augmentation technique.")
    return result


def _direction_sign(direction: str, rng: np.random.Generator) -> int:
    if direction == "increase":
        return 1
    if direction == "decrease":
        return -1
    return int(rng.choice([-1, 1]))


def _display_name(key: str) -> str:
    return {
        "brightness": "Brightness",
        "contrast": "Contrast",
        "gamma": "Gamma correction",
        "shadow": "Shadow",
        "gaussian_blur": "Gaussian blur",
        "motion_blur": "Motion blur",
        "noise": "Sensor noise",
        "occlusion": "Occlusion",
        "haze": "Haze / dust",
    }[key]


def apply_pipeline(image: np.ndarray, settings: dict[str, Any], seed: int | None = None) -> tuple[np.ndarray, list[dict[str, Any]]]:
    """Apply enabled operations in a stable order and return their sampled settings."""
    if not isinstance(image, np.ndarray) or image.size == 0:
        raise AugmentationError("Image data is invalid or empty.")
    config = validate_settings(settings, max_variations=max(1, int(settings.get("variations", 1))))
    rng = np.random.default_rng(seed if seed is not None else config["seed"])
    output = image.copy()
    applied: list[dict[str, Any]] = []

    for key in OPERATION_KEYS:
        operation = config["operations"][key]
        if not operation["enabled"]:
            continue
        intensity = operation["intensity"]
        sampled: dict[str, Any] = {"name": _display_name(key), "intensity": round(intensity, 1)}

        if key == "brightness":
            delta = _direction_sign(operation["direction"], rng) * (intensity * rng.uniform(0.65, 1.0))
            output = adjust_brightness(output, delta)
            sampled.update(delta=round(delta, 1), direction="increase" if delta > 0 else "decrease")
        elif key == "contrast":
            signed = _direction_sign(operation["direction"], rng)
            factor = 1 + signed * (intensity / 100 * rng.uniform(0.55, 0.9))
            output = adjust_contrast(output, factor)
            sampled.update(factor=round(factor, 2), direction="increase" if signed > 0 else "decrease")
        elif key == "gamma":
            direction = operation["direction"]
            signed = _direction_sign(direction, rng)
            amount = intensity / 100 * rng.uniform(0.45, 0.8)
            gamma = 1 / (1 + amount) if signed > 0 else 1 + amount
            output = gamma_correction(output, gamma)
            sampled.update(gamma=round(gamma, 2), direction="increase" if signed > 0 else "decrease")
        elif key == "shadow":
            opacity = 0.08 + (intensity / 100 * 0.48)
            output = add_shadow(output, opacity, rng)
            sampled.update(opacity=round(opacity, 2))
        elif key == "gaussian_blur":
            output = gaussian_blur(output, intensity)
        elif key == "motion_blur":
            angle = float(rng.uniform(0, 180))
            output = motion_blur(output, intensity, angle)
            sampled.update(angle=round(angle, 1))
        elif key == "noise":
            output = add_gaussian_noise(output, intensity, rng)
        elif key == "occlusion":
            coverage = 0.02 + (intensity / 100 * 0.22)
            output = add_occlusion(output, coverage, rng)
            sampled.update(coverage=round(coverage * 100, 1))
        elif key == "haze":
            output = add_haze(output, intensity, rng)
        applied.append(sampled)
    return output, applied


def copy_settings(settings: dict[str, Any]) -> dict[str, Any]:
    """A named helper that makes route code explicit about preserving request settings."""
    return deepcopy(settings)

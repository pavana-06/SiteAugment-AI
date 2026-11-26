"""Application configuration for SiteAugment AI."""
from __future__ import annotations

import os
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent


class Config:
    SECRET_KEY = os.environ.get("SITEAUGMENT_SECRET_KEY", "development-only-change-me")
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16 MB
    UPLOAD_FOLDER = BASE_DIR / "uploads"
    OUTPUT_FOLDER = BASE_DIR / "outputs"
    ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png"}
    MAX_VARIATIONS = 8
    OUTPUT_TTL_HOURS = 24


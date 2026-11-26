"""Flask entry point for the SiteAugment AI construction-safety dataset tool."""
from __future__ import annotations

import io
import json
import secrets
import zipfile
from pathlib import Path
from uuid import uuid4

import cv2
from flask import Flask, abort, jsonify, render_template, request, send_file, send_from_directory, url_for
from werkzeug.exceptions import RequestEntityTooLarge
from werkzeug.utils import secure_filename

from augmentation.pipeline import AugmentationError, apply_pipeline, validate_settings
from config import Config
from utils.image_utils import (
    ImageValidationError,
    allowed_file,
    clean_expired_session_folders,
    image_metrics,
    is_valid_session_id,
    validate_image_bytes,
)


def create_app(test_config: dict | None = None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    for key in ("UPLOAD_FOLDER", "OUTPUT_FOLDER"):
        app.config[key] = Path(app.config[key])
        app.config[key].mkdir(parents=True, exist_ok=True)
    clean_expired_session_folders(app.config["OUTPUT_FOLDER"], app.config["OUTPUT_TTL_HOURS"])

    @app.get("/")
    def index():
        return render_template("index.html", max_variations=app.config["MAX_VARIATIONS"])

    @app.post("/augment")
    def augment():
        clean_expired_session_folders(app.config["OUTPUT_FOLDER"], app.config["OUTPUT_TTL_HOURS"])
        uploaded = request.files.get("image")
        if uploaded is None or not uploaded.filename:
            return _error("Select a PNG or JPEG image before generating variations.", 400)
        if not allowed_file(uploaded.filename, app.config["ALLOWED_EXTENSIONS"]):
            return _error("Unsupported file type. Please upload a JPG, JPEG, or PNG image.", 400)
        raw_settings = request.form.get("settings")
        if not raw_settings:
            return _error("Augmentation settings are missing.", 400)
        try:
            settings = validate_settings(json.loads(raw_settings), app.config["MAX_VARIATIONS"])
            source_bytes = uploaded.read()
            original, image_info = validate_image_bytes(source_bytes)
        except json.JSONDecodeError:
            return _error("Augmentation settings are not valid JSON.", 400)
        except (AugmentationError, ImageValidationError) as exc:
            return _error(str(exc), 400)

        session_id = str(uuid4())
        session_dir = app.config["OUTPUT_FOLDER"] / session_id
        session_dir.mkdir(parents=True, exist_ok=False)
        safe_stem = Path(secure_filename(uploaded.filename)).stem[:55] or "construction_image"
        original_name = f"original_{safe_stem}.png"
        original_path = session_dir / original_name
        if not cv2.imwrite(str(original_path), original):
            return _error("Unable to safely write the uploaded image.", 500)

        base_seed = settings["seed"] if settings["seed"] is not None else secrets.randbits(32)
        results = []
        try:
            for index_number in range(1, settings["variations"] + 1):
                variation_seed = (base_seed + index_number * 7919) % (2**32)
                augmented, applied = apply_pipeline(original, settings, seed=variation_seed)
                output_name = f"augmented_{index_number:02d}.png"
                output_path = session_dir / output_name
                if not cv2.imwrite(str(output_path), augmented):
                    raise RuntimeError("Unable to save an augmented image.")
                download_token = f"{session_id}--{output_name}"
                results.append(
                    {
                        "id": f"variation-{index_number}",
                        "name": f"Variation {index_number}",
                        "filename": output_name,
                        "image_url": url_for("serve_media", session_id=session_id, filename=output_name),
                        "download_url": url_for("download_image", filename=download_token),
                        "operations": applied,
                        "metrics": image_metrics(original, augmented),
                        "seed": variation_seed,
                    }
                )
        except (AugmentationError, ValueError, RuntimeError) as exc:
            return _error(f"Could not generate the requested augmentation: {exc}", 400)

        return jsonify(
            {
                "session_id": session_id,
                "source": {
                    "name": uploaded.filename,
                    "image_url": url_for("serve_media", session_id=session_id, filename=original_name),
                    "info": image_info,
                },
                "results": results,
                "zip_url": url_for("download_zip", session_id=session_id),
                "base_seed": base_seed,
            }
        )

    @app.get("/media/<session_id>/<filename>")
    def serve_media(session_id: str, filename: str):
        return _safe_session_file(app, session_id, filename, as_attachment=False)

    @app.get("/download/<filename>")
    def download_image(filename: str):
        try:
            session_id, image_name = filename.split("--", 1)
        except ValueError:
            abort(404)
        return _safe_session_file(app, session_id, image_name, as_attachment=True)

    @app.get("/download-zip/<session_id>")
    def download_zip(session_id: str):
        if not is_valid_session_id(session_id):
            abort(404)
        session_dir = app.config["OUTPUT_FOLDER"] / session_id
        if not session_dir.is_dir():
            abort(404)
        images = sorted(session_dir.glob("augmented_*.png"))
        if not images:
            abort(404)
        archive = io.BytesIO()
        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as package:
            for image_path in images:
                package.write(image_path, arcname=image_path.name)
        archive.seek(0)
        return send_file(archive, mimetype="application/zip", as_attachment=True, download_name=f"siteaugment_{session_id[:8]}.zip")

    @app.errorhandler(RequestEntityTooLarge)
    def file_too_large(_error_value):
        return _error("Image is too large. The maximum upload size is 16 MB.", 413)

    return app


def _safe_session_file(app: Flask, session_id: str, filename: str, as_attachment: bool):
    if not is_valid_session_id(session_id) or Path(filename).name != filename:
        abort(404)
    session_dir = app.config["OUTPUT_FOLDER"] / session_id
    if not session_dir.is_dir() or not (session_dir / filename).is_file():
        abort(404)
    return send_from_directory(session_dir, filename, as_attachment=as_attachment, download_name=filename if as_attachment else None)


def _error(message: str, status: int):
    return jsonify({"error": message}), status


app = create_app()

if __name__ == "__main__":
    app.run(debug=True, host="127.0.0.1", port=5000)

"""Flask endpoint integration tests."""
from __future__ import annotations

import io
import json
import tempfile
import unittest

import cv2
import numpy as np

from app import create_app


def png_bytes() -> bytes:
    image = np.zeros((80, 120, 3), dtype=np.uint8)
    image[:, :60] = (35, 115, 210)
    image[:, 60:] = (180, 90, 45)
    cv2.circle(image, (60, 40), 20, (250, 240, 80), -1)
    success, encoded = cv2.imencode(".png", image)
    assert success
    return encoded.tobytes()


def valid_settings() -> dict:
    names = ("brightness", "contrast", "gamma", "shadow", "gaussian_blur", "motion_blur", "noise", "occlusion", "haze")
    operations = {name: {"enabled": False, "intensity": 30} for name in names}
    operations["brightness"] = {"enabled": True, "intensity": 35, "direction": "increase"}
    operations["haze"] = {"enabled": True, "intensity": 30}
    operations["contrast"]["direction"] = "random"
    operations["gamma"]["direction"] = "random"
    return {"variations": 2, "seed": 728, "operations": operations}


class RouteTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.app = create_app(
            {
                "TESTING": True,
                "UPLOAD_FOLDER": f"{self.temp_dir.name}/uploads",
                "OUTPUT_FOLDER": f"{self.temp_dir.name}/outputs",
                "MAX_VARIATIONS": 4,
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.temp_dir.cleanup()

    def post_image(self, settings=None, filename="site.png"):
        return self.client.post(
            "/augment",
            data={
                "image": (io.BytesIO(png_bytes()), filename),
                "settings": json.dumps(settings or valid_settings()),
            },
            content_type="multipart/form-data",
        )

    def test_dashboard_renders(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"Configure variations", response.data)

    def test_augment_and_download_workflow(self):
        response = self.post_image()
        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertEqual(len(payload["results"]), 2)
        self.assertIn("image_url", payload["source"])
        self.assertIn("metrics", payload["results"][0])
        media = self.client.get(payload["results"][0]["image_url"])
        self.assertEqual(media.status_code, 200)
        self.assertEqual(media.mimetype, "image/png")
        downloaded = self.client.get(payload["results"][0]["download_url"])
        self.assertEqual(downloaded.status_code, 200)
        self.assertEqual(downloaded.mimetype, "image/png")
        archive = self.client.get(payload["zip_url"])
        self.assertEqual(archive.status_code, 200)
        self.assertEqual(archive.mimetype, "application/zip")
        self.assertGreater(len(archive.data), 100)
        media.close()
        downloaded.close()
        archive.close()

    def test_rejects_invalid_upload_and_settings(self):
        no_file = self.client.post("/augment", data={"settings": json.dumps(valid_settings())})
        self.assertEqual(no_file.status_code, 400)
        bad_extension = self.post_image(filename="not-an-image.txt")
        self.assertEqual(bad_extension.status_code, 400)
        bad_json = self.client.post(
            "/augment",
            data={"image": (io.BytesIO(png_bytes()), "site.png"), "settings": "{"},
            content_type="multipart/form-data",
        )
        self.assertEqual(bad_json.status_code, 400)
        empty_pipeline = valid_settings()
        empty_pipeline["operations"]["brightness"]["enabled"] = False
        empty_pipeline["operations"]["haze"]["enabled"] = False
        invalid_pipeline = self.post_image(empty_pipeline)
        self.assertEqual(invalid_pipeline.status_code, 400)

    def test_rejects_unknown_download_paths(self):
        self.assertEqual(self.client.get("/download/not-a-real-file.png").status_code, 404)
        self.assertEqual(self.client.get("/download-zip/not-a-uuid").status_code, 404)


if __name__ == "__main__":
    unittest.main()

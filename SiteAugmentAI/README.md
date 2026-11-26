# SiteAugment AI — Construction Safety Image Augmenter

SiteAugment AI is a Flask web application for creating realistic visual variations of construction-site images. It supports PPE and safety dataset preparation by simulating the illumination, environmental, camera, and scene-obstruction conditions that a future computer-vision model may encounter.

> This tool augments images. It does **not** currently detect helmets, vests, workers, or any other PPE item.

## Problem statement

Construction-site images vary widely because of weather, lighting, dust, equipment movement, camera quality, and partial obstruction. A PPE detector trained only on clean, well-lit images may generalise poorly in these conditions. SiteAugment AI creates controlled variations so a team can expand a labelled dataset while retaining the original image dimensions.

## Objectives

- Upload a construction image and generate one or more reproducible variations.
- Apply individual transformations or combine them as a sequential pipeline.
- Compare original and generated output directly in the browser.
- Download individual PNGs or an entire generated set as a ZIP file.
- Record basic image-transformation measurements without overstating model performance.

## Features

- Drag-and-drop JPG/JPEG/PNG upload with a 16 MB server-side limit.
- Brightness, contrast, gamma, shadow, Gaussian blur, motion blur, sensor noise, occlusion, and haze/dust augmentation.
- Per-operation intensity controls; brightness, contrast, and gamma direction controls.
- 1–8 generated variations per request, with optional deterministic random seed.
- Safe UUID-scoped output sessions, validated filenames, safe downloads, and automatic cleanup of output sessions older than 24 hours.
- Original-versus-augmented reveal slider, gallery, individual download, and ZIP export.
- Metrics for dimensions, mean intensity, PSNR, and a global SSIM estimate.
- Independent augmentation engine, ready to sit in front of a future YOLO/PPE inference module.

## Technology stack

| Layer | Technology |
| --- | --- |
| Backend | Python, Flask |
| Image processing | OpenCV, NumPy, Pillow |
| Frontend | HTML5, CSS3, vanilla JavaScript |
| Testing | Python `unittest` |

## Project structure

```text
SiteAugmentAI/
├── app.py                    # Flask routes and safe file delivery
├── config.py                 # Limits and folder configuration
├── augmentation/             # One module per image transformation
│   ├── lighting.py           # Brightness and gamma
│   ├── contrast.py
│   ├── shadows.py
│   ├── blur.py
│   ├── noise.py
│   ├── occlusion.py
│   ├── haze.py
│   └── pipeline.py           # Request validation and ordered pipeline
├── utils/image_utils.py      # Decode/metrics/session cleanup helpers
├── templates/index.html
├── static/css/style.css
├── static/js/main.js
├── uploads/                  # Reserved temporary-upload location
├── outputs/                  # UUID session folders (gitignored)
└── tests/
```

## Installation

Requirements: Python 3.10+ and `pip`.

### Windows PowerShell

```powershell
cd "C:\Users\Pavan Kumar\OneDrive - SRM University, AP - Amaravathi\Documents\New project\SiteAugmentAI"
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

If PowerShell blocks activation, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` once for the current terminal, then activate the environment again.

## Run the app

```powershell
python app.py
```

Open `http://127.0.0.1:5000` in a browser. The development server must remain open while using the application.

## Augmentation notes

| Operation | What it simulates |
| --- | --- |
| Brightness | Under/over exposure using a bounded pixel offset |
| Contrast | Reduced or increased scene separation |
| Gamma | Non-linear illumination variation; lower gamma brightens |
| Shadow | A soft directional polygon mask |
| Gaussian blur | Defocus or low-quality lens capture |
| Motion blur | Directional movement during image capture |
| Sensor noise | Low-light/compressed capture noise |
| Occlusion | A controlled small opaque obstruction |
| Haze / dust | Atmospheric-light blending plus soft dust variation |

All enabled transformations execute in the displayed pipeline order. Each output uses a derived seed, so a supplied seed produces the same generated set when the source and settings are unchanged.

## Test

```powershell
python -m unittest discover -s tests -v
```

The tests cover every transformation, dimensions and reproducibility, invalid operation parameters, Flask rendering, upload validation, generated image delivery, individual download, and ZIP delivery.

## Interpreting metrics responsibly

PSNR, global SSIM, mean pixel intensity, and dimensions are image-transformation measurements. They can help identify accidental corruption or excessive degradation. They do **not** demonstrate improved PPE-detection performance. To make that claim, train/evaluate a detector on a held-out, labelled validation set and report detection metrics such as mAP, precision, and recall.

## Limitations

- The artificial effects are controlled approximations, not a physically exact simulator of a specific job site or camera.
- Image labels/bounding boxes are not transformed because this first version only accepts images. If labelled datasets are added, their annotations must be updated consistently with any spatial transform.
- Generated files are stored temporarily on the server and are cleaned when an augmentation request arrives after their 24-hour expiry.
- No PPE detector is included in this initial release.

## Future enhancements

- YOLO/PPE model integration in a separate `detection/` package.
- COCO/YOLO annotation upload and validation.
- Batch dataset and ZIP upload support.
- Annotation-safe geometric transforms (rotate, crop, perspective).
- User accounts, persistent project history, and cloud object storage.
- Augmentation presets based on real site/shift/weather conditions.

## Suggested team ownership

1. **Computer vision member:** tune operations, seeds, presets, metrics, and validation experiments.
2. **Backend member:** Flask routes, storage policies, batch/annotation APIs, and future model adapter.
3. **Frontend member:** usability, accessibility, responsive QA, gallery, and comparison experience.


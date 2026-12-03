# AI / Computer Vision package

Implemented in later phases:

| File | Module | Phase |
|---|---|---|
| `vehicle_detection.py` | YOLO11 detector wrapper with configurable confidence | 2 |
| `tracking.py` | ByteTrack integration and track lifecycle | 2 |
| `helmet_detection.py` | Helmet/no-helmet classifier + rider association | 3–4 |
| `triple_riding.py` | Rider-to-motorcycle association and counting | 4 |
| `red_light_detection.py` | Signal state + stop-line crossing | 4 |
| `wrong_side_detection.py` | Direction vector analysis | 4 |
| `plate_detection.py` | Indian number-plate detector | 3 |
| `plate_ocr.py` | PaddleOCR/EasyOCR preprocessing + validation | 6 |
| `verification.py` | Multi-frame temporal verification engine | 5 |
| `evidence_generator.py` | Best-frame selection, clips, SHA-256 | 6 |

No model is loaded and no detection result is fabricated in Phase 1.

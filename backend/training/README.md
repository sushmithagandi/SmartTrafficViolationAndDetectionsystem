# Training package (Phase 3)

Scripts will be added here:

- `train_vehicle.py` — fine-tune the vehicle detector (optional)
- `train_helmet.py` — helmet / no-helmet model
- `train_plate.py` — Indian number-plate detector
- `evaluate_models.py` — precision, recall, mAP, confusion matrix, OCR metrics
- `prepare_dataset.py` — COCO/VOC → YOLO conversion and video-level splits
- `check_dataset.py` — class inspection, corrupt-image checks, duplicate detection

Training is expected to run on Google Colab or a machine with a suitable GPU. No model
has been trained yet.

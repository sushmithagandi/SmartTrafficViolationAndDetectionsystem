# Model Training Plan (Phase 3)

> **Status:** planning document. No model has been trained yet and no metric in this file
> is a result. All numbers will be produced by real runs in Phase 3.

---

## 1. Models required

| Model | Base | Classes | Purpose |
|---|---|---|---|
| Vehicle detector | YOLO11n/s (COCO pretrained) | car, motorcycle, bus, truck, bicycle, person | Phase 2 baseline |
| Helmet model | YOLO11n | `helmet`, `no_helmet`, optionally `rider` | Helmet violation |
| Plate detector | YOLO11n | `number_plate` | Indian ANPR localisation |
| Traffic light state | Rule/colour + optional classifier | `red`, `yellow`, `green` | Red-light violation |
| Seatbelt (optional) | YOLO11n | `seatbelt`, `no_seatbelt` | Only if visibility permits |

The COCO-pretrained YOLO11 model already detects vehicles/persons. Custom classes must be
trained only after inspecting dataset annotations.

---

## 2. Candidate public datasets

| Dataset | Use | Link | Licence caution |
|---|---|---|---|
| COCO | Pretrained vehicle/person classes | https://cocodataset.org/ | Check COCO terms; annotations are permissive but images vary |
| UA-DETRAC | Vehicle detection/tracking in traffic | https://detrac-db.rit.albany.edu/ | Academic-use terms; verify before redistribution |
| BDD100K | Diverse driving scenes/weather | https://bdd-data.berkeley.edu/ | Non-commercial academic licence; register |
| Roboflow Universe | Helmet / rider / Indian plate sets | https://universe.roboflow.com/ | Licence differs per project — record it |
| Hugging Face datasets | Plate/helmet alternatives | https://huggingface.co/datasets | Check each dataset card |

**Do not redistribute datasets in the GitHub repository.** Download scripts and manifests
only.

---

## 3. Dataset checklist before training

- [ ] Read the licence and write it into `datasets/LICENSES.md`.
- [ ] Confirm free disk space (target: 15–30 GB for a small project subset).
- [ ] Inspect class names and counts; never assume a class exists.
- [ ] Remove corrupt/duplicate images.
- [ ] Check annotation format (COCO JSON, Pascal VOC, YOLO txt).
- [ ] Split **by source video/camera**, not by random frame, to avoid leakage.
- [ ] Keep a held-out test set that is never used for tuning.
- [ ] Record a SHA-256 manifest of archives and processed splits.

Suggested split: 70% train, 15% validation, 15% test, grouped by source video.

---

## 4. Annotation conversion

COCO → YOLO:

```
class_id x_center y_center width height   # all normalised 0..1
```

Conversion scripts will be added under `backend/training/` with tests on a tiny fixture.
Pascal VOC XML will be handled in the same converter.

---

## 5. Training environment

Local machine: 8 GB RAM, 4 cores, NVIDIA 940MX (2 GB class GPU). This is **not** suitable
for comfortable YOLO training beyond very small images/models.

Recommended:

- Google Colab (T4/L4) or Kaggle GPU for training.
- Export best weights to `backend/weights/`.
- Keep training notebooks/scripts reproducible and record:
  - dataset version/hash
  - image size, epochs, batch size
  - augmentation settings
  - random seed
  - hardware and training time

Ultralytics training entry point (to be wrapped by `training/train_helmet.py`):

```bash
yolo detect train \
  model=yolo11n.pt \
  data=datasets/processed/helmet_yolo/data.yaml \
  imgsz=640 \
  epochs=80 \
  batch=16 \
  patience=15 \
  project=runs/helmet \
  name=yolo11n_helmet
```

Validation:

```bash
yolo detect val \
  model=runs/helmet/yolo11n_helmet/weights/best.pt \
  data=datasets/processed/helmet_yolo/data.yaml \
  split=test
```

These commands are the intended workflow; scripts and real outputs arrive in Phase 3.

---

## 6. Metrics to report (from actual runs)

### Detection

- Precision
- Recall
- F1 = 2PR / (P + R)
- mAP@0.5
- mAP@0.5:0.95
- Per-class AP and confusion matrix

### OCR

- Exact registration match rate
- Character Error Rate (CER) = (substitutions + deletions + insertions) / characters
- Mean OCR confidence
- Unrecognized rate (must not be hidden by fabricating plates)

### Violation events

- Event-level precision/recall/F1
- False-positive rate and false-negative rate
- Duplicate events per true event
- Verification latency (ms/event)

### Runtime

- End-to-end FPS on the student laptop
- Per-stage latency (detect, track, OCR, verify)
- CPU/GPU utilization and peak RAM

Artefacts to keep: `results.csv`, `confusion_matrix.png`, PR/F1 curves, `args.yaml`,
`weights/best.pt`, and a short evaluation note.

---

## 7. Evaluation protocol

1. Freeze model weights.
2. Run on held-out test videos not seen during training.
3. Annotate ground-truth violation events per track/time window.
4. Compare:
   - **Method A:** single-frame decision.
   - **Method B:** proposed multi-frame verification.
5. Use identical clips, detector weights and hardware.
6. Report confidence intervals where sample size allows.
7. Publish negative results and failure cases; do not tune on the test set.

No improvement will be claimed until this protocol produces measurable results.

---

## 8. Known risks

| Risk | Mitigation |
|---|---|
| 940MX cannot train comfortably | Use Colab; train small models |
| Helmet datasets have inconsistent labels | Inspect, clean, re-label a subset |
| Indian plates vary widely | Combine detectors + format validation; measure per-state |
| Low-light/blur | Document limits; temporal verification helps but is not magic |
| Class imbalance | Weighted sampling/augmentation; report per-class metrics |
| Frame-level split leakage | Split by video/camera |
| Licence restrictions | Academic use only; no dataset redistribution |

---

## 9. Deliverables of Phase 3

- [ ] `datasets/LICENSES.md`
- [ ] Conversion + split scripts with tests
- [ ] Training scripts for helmet and plate models
- [ ] `training/evaluate_models.py`
- [ ] Real training curves/confusion matrices
- [ ] Best weights in `backend/weights/`
- [ ] A short, honest evaluation report

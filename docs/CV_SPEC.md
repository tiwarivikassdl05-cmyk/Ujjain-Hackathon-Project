# MineGuard AI: Computer Vision Prototype Specification
**PS ID:** SIH26007

## 1. Object Detection Model
The prototype uses a generic pretrained **MobileNet-SSD (Caffe)** model. 
* **Supported Classes**: Only mapped to `vehicle` (car, bus, motorbike) and `person`. 
* **LIMITATION**: The model is a general-purpose detector. It is **NOT yet trained specifically for mine vehicles** (e.g., dumpers, excavators). Mine-specific vehicle recognition requires dataset collection and model fine-tuning in future phases. No collision prediction trajectory math is claimed.

## 2. Proximity Estimation
Proximity is calculated purely on **image-relative geometry** (bounding box height / frame height).
* **FAR**: `< 15%` of frame height.
* **MEDIUM**: `15-40%` of frame height.
* **CLOSE**: `> 40%` of frame height.
* **LIMITATION**: This does NOT measure physical metres. It is a visual proximity heuristic.

## 3. Visibility Heuristic
* **Method**: A weighted combination of grayscale standard deviation (contrast) and Canny edge density.
* **Claim**: The heuristic is designed to respond to reductions in contrast and edge structure associated with degraded visibility. It has NOT been scientifically validated against fog.
* **Scale**: `0.0` (Zero contrast/Heavy Fog) to `1.0` (High structure/Clear).
* **Thresholds**: `>= 0.6` is `CLEAR`, `>= 0.3` is `REDUCED`, `< 0.3` is `LOW`.

## 4. Risk Engine Rules
* **DANGER**: Visibility is LOW, OR any object is CLOSE, OR a MEDIUM object exists in REDUCED/LOW visibility.
* **CAUTION**: Visibility is REDUCED, OR a MEDIUM object exists in CLEAR visibility.
* **SAFE**: Visibility is CLEAR and no MEDIUM/CLOSE hazards exist.

## 5. Automated Control Disclaimer
MineGuard AI is a monitoring and alerting aid. **No automatic vehicle stopping is claimed**. The system does not physically brake the mine vehicle.

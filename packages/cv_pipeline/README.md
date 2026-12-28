# MineGuard AI CV Pipeline

## Running the Pipeline

This pipeline supports LIVE USB webcam input and a SIMULATED demo mode.

### USB Webcam Mode (LIVE)
Connect a USB webcam and run the pipeline specifying the camera source index:
`python packages/cv_pipeline/main.py --source 0`
The frontend will display `LIVE` status. If the camera cannot be opened, it will display `OFFLINE`.

### Simulated Mode (SIMULATED)
To run the pipeline in a deterministic simulated mode (used for presentations):
`python packages/cv_pipeline/main.py --demo`
The frontend will display `SIMULATED` status.

### Status Indicators
- **LIVE**: A real webcam is actively streaming frames.
- **SIMULATED**: Deterministic synthetic data is being generated.
- **OFFLINE**: A real camera source was requested but could not be opened.

## Object Detection
Note: Real object detection in LIVE mode requires the MobileNetSSD model files.
Due to repository size constraints, the `MobileNetSSD_deploy.caffemodel` weights file is not committed.
If the model files are not present in `models/`, the pipeline will continue to stream live visibility telemetry, but object detection will be disabled.

*Disclaimer: This is a prototype system. Do not claim real-world mine deployment, hardware safety rating, or production accuracy.*

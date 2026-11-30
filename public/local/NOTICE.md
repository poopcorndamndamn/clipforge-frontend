# Third-party model files

- `face_detection_yunet_2023mar.onnx` — YuNet face detector from OpenCV Zoo (MIT licence).
- `face_landmarks_detector.onnx` — the face-landmark model from Google's MediaPipe Face Landmarker, converted to ONNX
  (Apache-2.0 licence, original © Google; conversion from `t9749/mediapipe-face-landmarker-onnx` on Hugging Face).
  Used to measure mouth opening so CLIPFORGE can tell who is speaking.

The same two files are served to the browser from the frontend's `public/local/` for on-device processing.

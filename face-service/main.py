import urllib.request
import base64
import cv2
import numpy as np
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
from deepface import DeepFace
from fastapi import FastAPI
from pydantic import BaseModel
from typing import List
import os

MODEL_PATH = "face_landmarker.task"
if not os.path.exists(MODEL_PATH):
    urllib.request.urlretrieve(
        "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        MODEL_PATH
    )

base_options = python.BaseOptions(model_asset_path=MODEL_PATH)
options = vision.FaceLandmarkerOptions(
    base_options=base_options,
    num_faces=1,
    min_face_detection_confidence=0.5,
    min_face_presence_confidence=0.5
)
landmarker = vision.FaceLandmarker.create_from_options(options)

# Pre-load Facenet512 on startup so verification is instant
DeepFace.build_model("Facenet512")

app = FastAPI()

class VerifyRequest(BaseModel):
    id_photo_base64: str
    live_frames_base64: List[str]

def decode_base64_image(b64_str: str):
    if "," in b64_str:
        b64_str = b64_str.split(",")[1]
    img_bytes = base64.b64decode(b64_str)
    np_arr = np.frombuffer(img_bytes, np.uint8)
    return cv2.imdecode(np_arr, cv2.IMREAD_COLOR)

def eye_aspect_ratio(landmarks, eye_indices, w, h):
    pts = [(landmarks[i].x * w, landmarks[i].y * h) for i in eye_indices]
    v1 = np.linalg.norm(np.array(pts[1]) - np.array(pts[5]))
    v2 = np.linalg.norm(np.array(pts[2]) - np.array(pts[4]))
    horiz = np.linalg.norm(np.array(pts[0]) - np.array(pts[3]))
    return (v1 + v2) / (2.0 * horiz + 1e-6)

LEFT_EYE = [33, 160, 158, 133, 153, 144]
RIGHT_EYE = [362, 385, 387, 263, 373, 380]

@app.get("/")
def health():
    return {"status": "Local VS Code Face & Liveness AI Service Active"}

@app.post("/verify-face")
def verify_face(req: VerifyRequest):
    if len(req.live_frames_base64) < 3:
        return {"verified": False, "reason": "Capture all 3 webcam frames."}

    id_img = decode_base64_image(req.id_photo_base64)
    frames = [decode_base64_image(f) for f in req.live_frames_base64]

    if id_img is None or any(f is None for f in frames):
        return {"verified": False, "reason": "Invalid image data received."}

    ears = []
    for frame in frames:
        h, w, _ = frame.shape
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        res = landmarker.detect(mp_image)
        if not res.face_landmarks:
            return {"verified": False, "reason": "No clear face detected in webcam frame."}
        lm = res.face_landmarks[0]
        ear = (eye_aspect_ratio(lm, LEFT_EYE, w, h) + eye_aspect_ratio(lm, RIGHT_EYE, w, h)) / 2.0
        ears.append(ear)

    ear_diff = max(ears) - min(ears)
    if ear_diff < 0.035:
        return {"verified": False, "reason": f"Liveness check failed: Please blink naturally during scan (diff={ear_diff:.3f})."}

    best_frame = frames[int(np.argmax(ears))]
    try:
        result = DeepFace.verify(
            img1_path=id_img,
            img2_path=best_frame,
            model_name="Facenet512",
            detector_backend="opencv",
            enforce_detection=False
        )
        distance = float(result["distance"])
        threshold = float(result["threshold"])
        verified = bool(result["verified"])
        confidence = max(0, min(100, round((1 - (distance / (threshold * 1.5))) * 100, 1)))

        if not verified:
            return {"verified": False, "reason": "Face does not match official college ID photo."}

        return {"verified": True, "confidence": confidence, "distance": distance, "threshold": threshold}
    except Exception as e:
        return {"verified": False, "reason": f"AI comparison error: {str(e)}"}

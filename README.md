🛡️ Suspicious Activity & Drowsiness Detection System

A real-time computer vision–based safety monitoring system that detects drowsiness, yawning, phone usage, eating, and looking away using OpenCV, MediaPipe, and NumPy.
Alerts are triggered with a beep sound whenever suspicious activity is detected.

🚀 Features
👁️ Eye Monitoring (Drowsiness Detection)

Calculates EAR (Eye Aspect Ratio) using MediaPipe Facial Landmarks

Detects closed eyes for a long duration

Triggers Sleeping Alert when eyes remain closed for too many frames

## Mouth Monitoring (Yawning Detection)

Computes MAR (Mouth Aspect Ratio)

Detects if the mouth remains open for a threshold time

Shows Yawning Alert on the screen

📱 Hand & Face Proximity (Phone/Eating Detection)

Detects hand landmarks

Measures distance between hand and face

If the hand stays close for several frames →
Using Phone / Eating Alert

🧭 Head Direction Monitoring (Looking Away Detection)

Tracks nose–eye alignment

Detects if the user looks away (left/right/up/down) beyond threshold

Shows Looking Away Alert

🔊 Alert System

Uses Windows winsound to generate beep alerts

Alerts triggered only when required to avoid spamming

📦 Technologies Used
Library	Purpose
OpenCV	Real-time video capture, drawing text, frames
MediaPipe FaceMesh	Detects 468 facial landmarks
MediaPipe Hands	Detects hand positions
NumPy	Distance calculations
winsound	Alert sound on Windows
🛠️ Setup Instructions
1️⃣ Install Required Libraries
pip install opencv-python mediapipe numpy


⚠️ winsound works only on Windows.
For Linux/Mac, use playsound or simpleaudio.

▶️ How to Run the Project

Simply run the Python script:

python suspicious_detector.py


The webcam will open

Real-time detections will start

Press Q to exit

📚 How It Works (Short Explanation)
🔹 EAR (Eye Aspect Ratio)

Used to detect eye closure.
If below threshold for long → Drowsy

🔹 MAR (Mouth Aspect Ratio)

Used to detect yawning.
If above threshold for long → Yawning Alert

🔹 Hand-Face Distance

Uses Euclidean distance between:

Nose landmark

Nearest hand fingertip (middle finger)

If very close → Phone/Eating Alert

🔹 Head Pose Approximation

Uses nose + eye center alignment.
If deviation is large → Looking Away

📸 Alert Messages Displayed

SLEEPING ALERT!

YAWNING ALERT!

LOOKING AWAY ALERT!

USING PHONE / EATING ALERT!

Overall Status → Suspicious Activity Detected

📝 Future Improvements

Add logging system (CSV/JSON)

Add GUI dashboard

Add posture detection

Support for multi-person monitoring

Add sound cooldown to avoid continuous beeping
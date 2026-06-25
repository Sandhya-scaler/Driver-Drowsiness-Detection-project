// --- Global State and Settings ---
const DEFAULTS = {
    earThreshold: 0.18,
    earFramesLimit: 30,          // Decreased from 70 (~1.0s at 30fps)
    marThreshold: 0.50,
    marFramesLimit: 10,          // Decreased from 25 (~0.3s at 30fps)
    headYawThreshold: 25,
    headPitchThreshold: 20,
    headFramesLimit: 30,         // Decreased from 90 (~1.0s at 30fps)
    handDistanceThreshold: 200,
    handFramesLimit: 30,         // Decreased from 70 (~1.0s at 30fps)
    enableAlarm: true,
    alarmVolume: 80
};

let settings = { ...DEFAULTS };

// Active detection frame counters
let closedFrameCount = 0;
let yawningFrameCount = 0;
let lookingAwayFrameCount = 0;
let phoneFrameCount = 0;

// Current alert states
let state = {
    drowsy: false,
    yawning: false,
    lookingAway: false,
    usingPhoneOrEating: false,
    globalAlert: false
};

// Storage for latest coordinates for draw loop
let latestFaceLandmarks = null;
let latestHandsLandmarks = null;
let lastNoseCoordinates = null;

// Audio synthesis variables
let audioCtx = null;
let alarmOsc = null;
let alarmGain = null;
let alarmInterval = null;
let isSoundPlaying = false;

// DOM Elements
const elements = {
    video: document.getElementById('webcam-video'),
    canvas: document.getElementById('overlay-canvas'),
    startBtn: document.getElementById('start-camera-btn'),
    resetBtn: document.getElementById('reset-settings-btn'),
    clearLogsBtn: document.getElementById('clear-logs-btn'),
    logsContainer: document.getElementById('logs-container'),
    cameraDot: document.getElementById('camera-stream-dot'),
    cameraText: document.getElementById('camera-stream-text'),
    globalBadge: document.getElementById('global-status-badge'),
    globalStatusText: document.getElementById('global-status-text'),
    cameraPlaceholder: document.getElementById('camera-placeholder'),
    modelLoader: document.getElementById('model-loader'),
    
    // Sliders
    earThresInput: document.getElementById('ear-threshold'),
    earThresVal: document.getElementById('ear-threshold-val'),
    earFramesInput: document.getElementById('ear-frames'),
    earFramesVal: document.getElementById('ear-frames-val'),
    
    marThresInput: document.getElementById('mar-threshold'),
    marThresVal: document.getElementById('mar-threshold-val'),
    marFramesInput: document.getElementById('mar-frames'),
    marFramesVal: document.getElementById('mar-frames-val'),
    
    headYawInput: document.getElementById('head-x-threshold'),
    headYawVal: document.getElementById('head-x-threshold-val'),
    headPitchInput: document.getElementById('head-y-threshold'),
    headPitchVal: document.getElementById('head-y-threshold-val'),
    headFramesInput: document.getElementById('head-frames'),
    headFramesVal: document.getElementById('head-frames-val'),
    
    handDistInput: document.getElementById('hand-distance'),
    handDistVal: document.getElementById('hand-distance-val'),
    handFramesInput: document.getElementById('hand-frames'),
    handFramesVal: document.getElementById('hand-frames-val'),
    
    soundToggle: document.getElementById('alarm-sound-toggle'),
    volInput: document.getElementById('alarm-volume'),
    volVal: document.getElementById('alarm-volume-val'),
    
    // Alerts
    sleepingAlert: document.getElementById('sleeping-alert-banner'),
    yawningAlert: document.getElementById('yawning-alert-banner'),
    lookingAwayAlert: document.getElementById('looking-away-banner'),
    phoneEatingAlert: document.getElementById('phone-eating-banner'),
    
    // Metrics
    earCard: document.getElementById('ear-metric-card'),
    earValueText: document.getElementById('ear-value'),
    earProgress: document.getElementById('ear-progress'),
    earStatus: document.getElementById('ear-status'),
    
    marCard: document.getElementById('mar-metric-card'),
    marValueText: document.getElementById('mar-value'),
    marProgress: document.getElementById('mar-progress'),
    marStatus: document.getElementById('mar-status'),
    
    headCard: document.getElementById('head-pose-card'),
    headXText: document.getElementById('head-x-val'),
    headYText: document.getElementById('head-y-val'),
    headStatus: document.getElementById('head-status'),
    
    handCard: document.getElementById('hand-dist-card'),
    handDistText: document.getElementById('hand-dist-value'),
    handDistProgress: document.getElementById('hand-dist-progress'),
    handStatus: document.getElementById('hand-status')
};

const ctx = elements.canvas.getContext('2d');
let cameraInstance = null;

// --- MediaPipe Model Instantiations ---
const holistic = new window.Holistic({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/holistic/${file}`
});
holistic.setOptions({
    modelComplexity: 1,
    smoothLandmarks: true,
    enableSegmentation: false,
    refineFaceLandmarks: true,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
});

// --- Initialize Settings ---
function loadSettings() {
    const saved = localStorage.getItem('guardian_eye_settings');
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            // Self-healing sanity check: if saved limits are using old slow defaults (like 70 or 90)
            // or handDistanceThreshold is in normalized space (< 1.0), wipe it to use correct fast defaults.
            if (parsed.handDistanceThreshold < 1.0 || parsed.headYawThreshold < 1.0 || parsed.earFramesLimit > 30 || parsed.headFramesLimit > 30) {
                localStorage.removeItem('guardian_eye_settings');
                settings = { ...DEFAULTS };
            } else {
                settings = { ...DEFAULTS, ...parsed };
            }
        } catch (e) {
            settings = { ...DEFAULTS };
        }
    } else {
        settings = { ...DEFAULTS };
    }
    updateUIFromSettings();
}

function updateUIFromSettings() {
    elements.earThresInput.value = settings.earThreshold;
    elements.earThresVal.textContent = settings.earThreshold.toFixed(2);
    elements.earFramesInput.value = settings.earFramesLimit;
    elements.earFramesVal.textContent = settings.earFramesLimit;
    
    elements.marThresInput.value = settings.marThreshold;
    elements.marThresVal.textContent = settings.marThreshold.toFixed(2);
    elements.marFramesInput.value = settings.marFramesLimit;
    elements.marFramesVal.textContent = settings.marFramesLimit;
    
    elements.headYawInput.value = settings.headYawThreshold;
    elements.headYawVal.textContent = settings.headYawThreshold;
    elements.headPitchInput.value = settings.headPitchThreshold;
    elements.headPitchVal.textContent = settings.headPitchThreshold;
    elements.headFramesInput.value = settings.headFramesLimit;
    elements.headFramesVal.textContent = settings.headFramesLimit;
    
    elements.handDistInput.value = settings.handDistanceThreshold;
    elements.handDistVal.textContent = settings.handDistanceThreshold;
    elements.handFramesInput.value = settings.handFramesLimit;
    elements.handFramesVal.textContent = settings.handFramesLimit;
    
    elements.soundToggle.checked = settings.enableAlarm;
    elements.volInput.value = settings.alarmVolume;
    elements.volVal.textContent = `${settings.alarmVolume}%`;
}

function saveSettings() {
    localStorage.setItem('guardian_eye_settings', JSON.stringify(settings));
}

// --- Activity Log Management ---
function addLog(message, type = 'info') {
    const timestamp = new Date().toTimeString().split(' ')[0];
    const entry = document.createElement('div');
    entry.className = `log-entry ${type === 'danger' ? 'log-danger' : type === 'warning' ? 'log-warning' : 'system-message'}`;
    
    const timeSpan = document.createElement('span');
    timeSpan.className = 'log-time';
    timeSpan.textContent = `[${timestamp}]`;
    
    const textSpan = document.createElement('span');
    textSpan.className = 'log-text';
    textSpan.textContent = message;
    
    entry.appendChild(timeSpan);
    entry.appendChild(textSpan);
    
    elements.logsContainer.appendChild(entry);
    elements.logsContainer.scrollTop = elements.logsContainer.scrollHeight;
    
    // Cap logs at 100 entries
    while (elements.logsContainer.children.length > 100) {
        elements.logsContainer.removeChild(elements.logsContainer.firstChild);
    }
}

// --- Audio Alarm Engine (Web Audio API Synthesizer) ---
function playRawBeep(vol) {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    if (!alarmOsc) {
        alarmOsc = audioCtx.createOscillator();
        alarmGain = audioCtx.createGain();
        
        alarmOsc.type = 'sawtooth'; // piercing alert sound
        alarmOsc.frequency.setValueAtTime(950, audioCtx.currentTime); // alert beep pitch
        
        alarmGain.gain.setValueAtTime(0, audioCtx.currentTime);
        // Quick ramp up to avoid clicks
        alarmGain.gain.linearRampToValueAtTime(vol, audioCtx.currentTime + 0.05);
        
        alarmOsc.connect(alarmGain);
        alarmGain.connect(audioCtx.destination);
        alarmOsc.start();
    }
}

function stopRawBeep() {
    if (alarmOsc) {
        try {
            alarmOsc.stop();
            alarmOsc.disconnect();
        } catch (e) {}
        alarmOsc = null;
        alarmGain = null;
    }
}

function triggerAudioAlarm() {
    if (!settings.enableAlarm) {
        silenceAudioAlarm();
        return;
    }
    if (isSoundPlaying) return;
    isSoundPlaying = true;
    
    const volumeFraction = settings.alarmVolume / 100;
    
    // Play immediately
    playRawBeep(volumeFraction);
    
    // Pulse alarm: 250ms beep, 250ms silence
    let soundState = true;
    alarmInterval = setInterval(() => {
        if (soundState) {
            stopRawBeep();
        } else {
            playRawBeep(volumeFraction);
        }
        soundState = !soundState;
    }, 250);
}

function silenceAudioAlarm() {
    if (!isSoundPlaying) return;
    isSoundPlaying = false;
    if (alarmInterval) {
        clearInterval(alarmInterval);
        alarmInterval = null;
    }
    stopRawBeep();
}

// --- Math & Landmark Calculations ---
const RIGHT_EYE_IDX = [33, 159, 158, 133, 153, 145];
const LEFT_EYE_IDX = [362, 385, 386, 263, 374, 380];

function calculateEAR(landmarks, eyeIndices, width, height) {
    const pts = eyeIndices.map(idx => ({
        x: landmarks[idx].x * width,
        y: landmarks[idx].y * height
    }));
    
    // Vertical distance 1
    const dV1 = Math.hypot(pts[1].x - pts[5].x, pts[1].y - pts[5].y);
    // Vertical distance 2
    const dV2 = Math.hypot(pts[2].x - pts[4].x, pts[2].y - pts[4].y);
    // Horizontal distance
    const dH = Math.hypot(pts[0].x - pts[3].x, pts[0].y - pts[3].y);
    
    return dH !== 0 ? (dV1 + dV2) / (2.0 * dH) : 0;
}

function calculateMAR(landmarks, width, height) {
    const top = { x: landmarks[13].x * width, y: landmarks[13].y * height };
    const bottom = { x: landmarks[14].x * width, y: landmarks[14].y * height };
    const left = { x: landmarks[78].x * width, y: landmarks[78].y * height };
    const right = { x: landmarks[308].x * width, y: landmarks[308].y * height };
    
    const dV = Math.hypot(top.x - bottom.x, top.y - bottom.y);
    const dH = Math.hypot(left.x - right.x, left.y - right.y);
    
    return dH !== 0 ? dV / dH : 0;
}

// --- Holistic tracking processing ---
function onHolisticResults(results) {
    const width = elements.canvas.width;
    const height = elements.canvas.height;
    
    // 1. Process Face Mesh Landmarks
    if (results.faceLandmarks) {
        const landmarks = results.faceLandmarks;
        latestFaceLandmarks = landmarks;
        
        // Calculate EAR for both eyes (scaled to absolute pixel space to match Python thresholds)
        const rightEAR = calculateEAR(landmarks, RIGHT_EYE_IDX, width, height);
        const leftEAR = calculateEAR(landmarks, LEFT_EYE_IDX, width, height);
        const avgEAR = (rightEAR + leftEAR) / 2.0;
        
        // Update EAR metrics
        elements.earValueText.textContent = avgEAR.toFixed(2);
        elements.earProgress.style.width = `${Math.min(100, avgEAR * 250)}%`;
        
        if (avgEAR < settings.earThreshold) {
            closedFrameCount++;
            elements.earStatus.innerHTML = `Closed <span class="badge badge-danger">${closedFrameCount}</span>`;
            elements.earCard.classList.add('alert-warning-active');
        } else {
            closedFrameCount = 0;
            elements.earStatus.textContent = "Open";
            elements.earCard.classList.remove('alert-warning-active');
            elements.earCard.classList.remove('alert-active');
        }
        
        if (closedFrameCount >= settings.earFramesLimit) {
            if (!state.drowsy) {
                addLog("Drowsy alert triggered: driver eyes closed for too long!", "danger");
            }
            updateSystemState('drowsy', true);
            elements.earCard.classList.add('alert-active');
        } else {
            updateSystemState('drowsy', false);
        }
        
        // Calculate MAR for mouth yawning (scaled to pixel space)
        const MAR = calculateMAR(landmarks, width, height);
        elements.marValueText.textContent = MAR.toFixed(2);
        elements.marProgress.style.width = `${Math.min(100, MAR * 100)}%`;
        
        if (MAR > settings.marThreshold) {
            yawningFrameCount++;
            elements.marStatus.innerHTML = `Open <span class="badge badge-danger">${yawningFrameCount}</span>`;
            elements.marCard.classList.add('alert-warning-active');
        } else {
            yawningFrameCount = 0;
            elements.marStatus.textContent = "Closed";
            elements.marCard.classList.remove('alert-warning-active');
            elements.marCard.classList.remove('alert-active');
        }
        
        if (yawningFrameCount >= settings.marFramesLimit) {
            if (!state.yawning) {
                addLog("Yawn alert triggered: mouth open threshold reached!", "warning");
            }
            updateSystemState('yawning', true);
            elements.marCard.classList.add('alert-active');
        } else {
            updateSystemState('yawning', false);
        }
        
        // Head Pose Analysis
        const nose = landmarks[1];
        const leftEyeOuter = landmarks[33];
        const rightEyeOuter = landmarks[263];
        
        const eyeCenterX = (leftEyeOuter.x + rightEyeOuter.x) / 2;
        const eyeCenterY = (leftEyeOuter.y + rightEyeOuter.y) / 2;
        
        lastNoseCoordinates = { x: nose.x, y: nose.y };
        
        const dx = Math.round((nose.x - eyeCenterX) * width);
        const dy = Math.round((nose.y - eyeCenterY) * height);
        
        elements.headXText.textContent = dx;
        elements.headYText.textContent = dy;
        
        // Replicate original Python code's threshold logic sequentially
        if (Math.abs(dx) > settings.headYawThreshold) {
            lookingAwayFrameCount++;
        } else {
            lookingAwayFrameCount = 0;
        }

        if (Math.abs(dy) > settings.headPitchThreshold) {
            lookingAwayFrameCount++;
        } else {
            lookingAwayFrameCount = 0;
        }

        // Display status based on frame count
        if (lookingAwayFrameCount > 1) {
            elements.headStatus.innerHTML = `Looking Away <span class="badge badge-danger">${lookingAwayFrameCount}</span>`;
            elements.headCard.classList.add('alert-warning-active');
        } else {
            elements.headStatus.textContent = "Centered";
            elements.headCard.classList.remove('alert-warning-active');
            elements.headCard.classList.remove('alert-active');
        }
        
        if (lookingAwayFrameCount >= settings.headFramesLimit) {
            if (!state.lookingAway) {
                addLog(`Looking away alert triggered! (dx: ${dx}, dy: ${dy})`, "warning");
            }
            updateSystemState('lookingAway', true);
            elements.headCard.classList.add('alert-active');
        } else {
            updateSystemState('lookingAway', false);
        }
    } else {
        latestFaceLandmarks = null;
        lastNoseCoordinates = null;
        closedFrameCount = 0;
        yawningFrameCount = 0;
        lookingAwayFrameCount = 0;
        
        updateSystemState('drowsy', false);
        updateSystemState('yawning', false);
        updateSystemState('lookingAway', false);
    }
    
    // 2. Process Hand Landmarks (Holistic provides leftHandLandmarks and rightHandLandmarks separately)
    let detectedHands = [];
    if (results.leftHandLandmarks) detectedHands.push(results.leftHandLandmarks);
    if (results.rightHandLandmarks) detectedHands.push(results.rightHandLandmarks);
    
    if (detectedHands.length > 0) {
        latestHandsLandmarks = detectedHands;
        
        if (lastNoseCoordinates) {
            let minDistance = Infinity;
            for (const handLandmarks of latestHandsLandmarks) {
                const middleFingerTip = handLandmarks[12];
                
                const nosePX = lastNoseCoordinates.x * width;
                const nosePY = lastNoseCoordinates.y * height;
                const fingerPX = middleFingerTip.x * width;
                const fingerPY = middleFingerTip.y * height;
                
                const dist = Math.hypot(nosePX - fingerPX, nosePY - fingerPY);
                if (dist < minDistance) {
                    minDistance = dist;
                }
            }
            
            elements.handDistText.textContent = Math.round(minDistance);
            const scale = Math.max(0, 100 - (minDistance / 4));
            elements.handDistProgress.style.width = `${scale}%`;
            
            if (minDistance < settings.handDistanceThreshold) {
                phoneFrameCount++;
                elements.handStatus.innerHTML = `Hand Close <span class="badge badge-danger">${phoneFrameCount}</span>`;
                elements.handCard.classList.add('alert-warning-active');
            } else {
                phoneFrameCount = 0;
                elements.handStatus.textContent = "Normal Range";
                elements.handCard.classList.remove('alert-warning-active');
                elements.handCard.classList.remove('alert-active');
            }
            
            if (phoneFrameCount >= settings.handFramesLimit) {
                if (!state.usingPhoneOrEating) {
                    addLog(`Phone / eating alert triggered! (Dist: ${Math.round(minDistance)}px)`, "danger");
                }
                updateSystemState('usingPhoneOrEating', true);
                elements.handCard.classList.add('alert-active');
            } else {
                updateSystemState('usingPhoneOrEating', false);
            }
        } else {
            phoneFrameCount = 0;
            updateSystemState('usingPhoneOrEating', false);
        }
    } else {
        latestHandsLandmarks = null;
        phoneFrameCount = 0;
        elements.handDistText.textContent = "N/A";
        elements.handDistProgress.style.width = '0%';
        elements.handStatus.textContent = "No Distractions";
        elements.handCard.classList.remove('alert-warning-active');
        elements.handCard.classList.remove('alert-active');
        updateSystemState('usingPhoneOrEating', false);
    }
}

// --- Alert Coordinator ---
function updateSystemState(alertKey, val) {
    if (state[alertKey] === val) return;
    
    state[alertKey] = val;
    
    // Toggle respective banners
    if (alertKey === 'drowsy') {
        elements.sleepingAlert.classList.toggle('hide', !val);
    } else if (alertKey === 'yawning') {
        elements.yawningAlert.classList.toggle('hide', !val);
    } else if (alertKey === 'lookingAway') {
        elements.lookingAwayAlert.classList.toggle('hide', !val);
    } else if (alertKey === 'usingPhoneOrEating') {
        elements.phoneEatingAlert.classList.toggle('hide', !val);
    }
    
    // Assess global safety threat state
    const currentGlobalAlert = state.drowsy || state.yawning || state.lookingAway || state.usingPhoneOrEating;
    
    if (state.globalAlert !== currentGlobalAlert) {
        state.globalAlert = currentGlobalAlert;
        
        if (state.globalAlert) {
            elements.globalBadge.className = "badge badge-danger";
            elements.globalStatusText.textContent = "SUSPICIOUS ACTIVITY";
            triggerAudioAlarm();
        } else {
            elements.globalBadge.className = "badge badge-success";
            elements.globalStatusText.textContent = "SYSTEM SAFE";
            silenceAudioAlarm();
        }
    }
}

// --- Render Loop (Canvas Overlays) ---
function drawCanvasOverlay() {
    if (!cameraInstance) return;
    
    ctx.clearRect(0, 0, elements.canvas.width, elements.canvas.height);
    const width = elements.canvas.width;
    const height = elements.canvas.height;
    
    // Draw Face Landmarks
    if (latestFaceLandmarks) {
        ctx.fillStyle = 'rgba(0, 240, 255, 0.6)';
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.15)';
        ctx.lineWidth = 1;
        
        // Draw key point coordinates
        for (let i = 0; i < latestFaceLandmarks.length; i++) {
            // Draw mesh outline dots selectively to keep it clean and techy
            if (i % 6 === 0) {
                const pt = latestFaceLandmarks[i];
                ctx.beginPath();
                ctx.arc(pt.x * width, pt.y * height, 1, 0, 2 * Math.PI);
                ctx.fill();
            }
        }
        
        // Highlight tracked regions
        highlightRegion(latestFaceLandmarks, RIGHT_EYE_IDX, '#00ff87', state.drowsy);
        highlightRegion(latestFaceLandmarks, LEFT_EYE_IDX, '#00ff87', state.drowsy);
        
        // Mouth outline
        const mouthIndices = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
        highlightRegion(latestFaceLandmarks, mouthIndices, '#ffb700', state.yawning);
        
        // Nose target reticle
        const nose = latestFaceLandmarks[1];
        ctx.strokeStyle = state.lookingAway ? '#ff0055' : '#00f0ff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(nose.x * width, nose.y * height, 6, 0, 2 * Math.PI);
        ctx.stroke();
    }
    
    // Draw Hand Landmarks
    if (latestHandsLandmarks) {
        ctx.fillStyle = '#ff0055';
        ctx.strokeStyle = 'rgba(255, 0, 85, 0.6)';
        ctx.lineWidth = 2;
        
        for (const handLandmarks of latestHandsLandmarks) {
            // Draw connection lines
            ctx.beginPath();
            handLandmarks.forEach((pt, index) => {
                const px = pt.x * width;
                const py = pt.y * height;
                ctx.beginPath();
                ctx.arc(px, py, index === 12 ? 6 : 3, 0, 2 * Math.PI);
                ctx.fill();
            });
        }
    }
    
    requestAnimationFrame(drawCanvasOverlay);
}

function highlightRegion(landmarks, indices, baseColor, isAlerting) {
    ctx.strokeStyle = isAlerting ? '#ff0055' : baseColor;
    ctx.lineWidth = isAlerting ? 2.5 : 1.5;
    ctx.shadowColor = isAlerting ? '#ff0055' : 'transparent';
    ctx.shadowBlur = isAlerting ? 10 : 0;
    
    ctx.beginPath();
    indices.forEach((idx, i) => {
        const pt = landmarks[idx];
        if (i === 0) {
            ctx.moveTo(pt.x * elements.canvas.width, pt.y * elements.canvas.height);
        } else {
            ctx.lineTo(pt.x * elements.canvas.width, pt.y * elements.canvas.height);
        }
    });
    ctx.closePath();
    ctx.stroke();
    
    ctx.shadowBlur = 0; // reset shadow
}

// --- Webcam Setup & Model Initializer ---
async function startWebcam() {
    elements.startBtn.disabled = true;
    elements.startBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Loading...';
    elements.modelLoader.classList.remove('hide');
    
    try {
        // Trigger Audio Context creation/resume on user gesture
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        
        // Start camera input stream
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 640, height: 480, frameRate: { ideal: 30 } },
            audio: false
        });
        
        elements.video.srcObject = stream;
        
        // Wait for video metadata to render and sizing calculation
        elements.video.onloadedmetadata = () => {
            elements.video.play();
            
            // Adjust overlay canvas bounds
            elements.canvas.width = elements.video.videoWidth;
            elements.canvas.height = elements.video.videoHeight;
            
            let isProcessing = false;
            let lastProcessingTime = 0;
            const THROTTLE_INTERVAL = 33; // Process at most once every 33ms (~30 FPS)

            // Initialize camera helper loop
            cameraInstance = new window.Camera(elements.video, {
                onFrame: async () => {
                    const now = performance.now();
                    if (isProcessing || (now - lastProcessingTime < THROTTLE_INTERVAL)) {
                        return; // Skip frame to avoid CPU bottleneck and lag
                    }
                    isProcessing = true;
                    lastProcessingTime = now;

                    try {
                        // Process frame via Holistic model
                        await holistic.send({ image: elements.video });
                    } catch (err) {
                        console.error("Frame processing error:", err);
                    } finally {
                        isProcessing = false;
                    }
                },
                width: elements.video.videoWidth,
                height: elements.video.videoHeight
            });
            
            cameraInstance.start();
            
            // UI Visual updates
            elements.cameraPlaceholder.classList.add('hide');
            elements.modelLoader.classList.add('hide');
            elements.cameraDot.className = 'dot dot-online';
            elements.cameraText.textContent = 'Camera Streaming';
            elements.startBtn.innerHTML = '<i class="fa-solid fa-video-slash"></i> Stop Camera';
            elements.startBtn.className = 'btn btn-secondary';
            elements.startBtn.disabled = false;
            
            addLog("Webcam stream started. Driver mesh tracking activated.", "info");
            
            // Launch canvas animation draw cycles
            drawCanvasOverlay();
        };
        
    } catch (err) {
        console.error("Camera startup error:", err);
        elements.startBtn.disabled = false;
        elements.startBtn.innerHTML = '<i class="fa-solid fa-video"></i> Start Camera';
        elements.modelLoader.classList.add('hide');
        addLog(`Camera Error: ${err.message}. Ensure webcam is attached and permissions granted.`, "danger");
        alert("Could not access camera. Please allow permissions in browser address bar.");
    }
}

function stopWebcam() {
    if (cameraInstance) {
        cameraInstance.stop();
        cameraInstance = null;
    }
    
    const stream = elements.video.srcObject;
    if (stream) {
        const tracks = stream.getTracks();
        tracks.forEach(track => track.stop());
        elements.video.srcObject = null;
    }
    
    // Clear canvas
    ctx.clearRect(0, 0, elements.canvas.width, elements.canvas.height);
    latestFaceLandmarks = null;
    latestHandsLandmarks = null;
    
    // Reset alert indicators
    silenceAudioAlarm();
    updateSystemState('drowsy', false);
    updateSystemState('yawning', false);
    updateSystemState('lookingAway', false);
    updateSystemState('usingPhoneOrEating', false);
    
    elements.cameraPlaceholder.classList.remove('hide');
    elements.cameraDot.className = 'dot dot-offline';
    elements.cameraText.textContent = 'Camera Disconnected';
    elements.startBtn.innerHTML = '<i class="fa-solid fa-camera"></i> Start Camera';
    elements.startBtn.className = 'btn btn-primary';
    addLog("Webcam stream stopped.", "info");
}

// --- Setup MediaPipe Event Subscriptions ---
holistic.onResults(onHolisticResults);

// --- Settings & UI Event Listeners ---
function bindEvents() {
    elements.startBtn.addEventListener('click', () => {
        if (!cameraInstance) {
            // Direct user click gesture: Create and resume AudioContext immediately so the browser allows sounds
            if (!audioCtx) {
                audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            }
            if (audioCtx.state === 'suspended') {
                audioCtx.resume();
            }
            startWebcam();
        } else {
            stopWebcam();
        }
    });
    
    elements.clearLogsBtn.addEventListener('click', () => {
        elements.logsContainer.innerHTML = '';
        addLog("Activity logs cleared.", "info");
    });
    
    elements.resetBtn.addEventListener('click', () => {
        if (confirm("Reset calibration values to system defaults?")) {
            settings = { ...DEFAULTS };
            updateUIFromSettings();
            saveSettings();
            addLog("Settings reset to defaults.", "info");
        }
    });
    
    // Calibration Slider Binding Loop
    const sliders = [
        { el: elements.earThresInput, val: elements.earThresVal, key: 'earThreshold', parse: parseFloat },
        { el: elements.earFramesInput, val: elements.earFramesVal, key: 'earFramesLimit', parse: parseInt },
        { el: elements.marThresInput, val: elements.marThresVal, key: 'marThreshold', parse: parseFloat },
        { el: elements.marFramesInput, val: elements.marFramesVal, key: 'marFramesLimit', parse: parseInt },
        { el: elements.headYawInput, val: elements.headYawVal, key: 'headYawThreshold', parse: parseInt },
        { el: elements.headPitchInput, val: elements.headPitchVal, key: 'headPitchThreshold', parse: parseInt },
        { el: elements.headFramesInput, val: elements.headFramesVal, key: 'headFramesLimit', parse: parseInt },
        { el: elements.handDistInput, val: elements.handDistVal, key: 'handDistanceThreshold', parse: parseInt },
        { el: elements.handFramesInput, val: elements.handFramesVal, key: 'handFramesLimit', parse: parseInt },
        { el: elements.volInput, val: elements.volVal, key: 'alarmVolume', parse: parseInt, display: v => `${v}%` }
    ];
    
    sliders.forEach(slider => {
        slider.el.addEventListener('input', (e) => {
            const val = slider.parse(e.target.value);
            settings[slider.key] = val;
            slider.val.textContent = slider.display ? slider.display(val) : val.toFixed ? val.toFixed(2) : val;
            saveSettings();
            
            // Adjust volume dynamically if alarm is running
            if (slider.key === 'alarmVolume' && isSoundPlaying) {
                const volFraction = val / 100;
                if (alarmGain) {
                    alarmGain.gain.setValueAtTime(volFraction, audioCtx.currentTime);
                }
            }
        });
    });
    
    elements.soundToggle.addEventListener('change', (e) => {
        settings.enableAlarm = e.target.checked;
        saveSettings();
        addLog(`Alert beep sound ${settings.enableAlarm ? 'enabled' : 'disabled'}.`, "info");
        if (!settings.enableAlarm) {
            silenceAudioAlarm();
        } else if (state.globalAlert) {
            triggerAudioAlarm();
        }
    });
}

// --- Entry Initialization ---
window.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    bindEvents();
});

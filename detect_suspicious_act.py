import cv2
import mediapipe as mp
import numpy as np
import winsound

## simple alert sound function
def alert_sound():
    duration = 1000  # milliseconds
    freq = 1000  # Hz
    winsound.Beep(freq, duration)

alert_on = False

### hands
mp_hands = mp.solutions.hands
hands = mp_hands.Hands(
    max_num_hands = 2,
    min_detection_confidence = 0.5,
    min_tracking_confidence = 0.5
)

## for phone or eating usage detection
phone_dist_thres = 200
phone_frame_limit = 70
phone_frame_count = 0
using_phone_or_eating = False

#############################################
right_eye_idx = [33,159,158,133,153,145]
left_eye_idx = [362,385,386,263,374,380]

ear_thres = 0.18
closed_frame_limit = 70

closed_frame = 0
drowsy = False

## calculate eye aspect ratio
def calculate_EAR(landmarks,eye_indices,img_w,img_h):
    pts= []
    for idx in eye_indices:
        lm = landmarks[idx]
        x,y = int(lm.x * img_w), int(lm.y * img_h)
        pts.append((x,y))


    p1,p2,p3,p4,p5,p6 = pts

    #vertical distances
    A = np.linalg.norm(np.array(p2)-np.array(p6))
    B = np.linalg.norm(np.array(p3)-np.array(p5))

    #horizontal distance
    C = np.linalg.norm(np.array(p1)-np.array(p4))

    EAR = (A + B) / (2.0 * C)
    return EAR


## calc MAR 
def calculate_MAR(landmarks,mouth_indices,img_w,img_h):
    top_idx = 13
    bottom_idx = 14
    left_idx = 78
    right_idx = 308

    top_lm = landmarks[top_idx]
    bottom_lm = landmarks[bottom_idx]
    left_lm = landmarks[left_idx]
    right_lm = landmarks[right_idx]

    top_pt = (int(top_lm.x * img_w), int(top_lm.y * img_h))
    bottom_pt = (int(bottom_lm.x * img_w), int(bottom_lm.y * img_h))
    left_pt = (int(left_lm.x * img_w), int(left_lm.y * img_h))
    right_pt = (int(right_lm.x * img_w), int(right_lm.y * img_h))

    # vertical distance
    A = np.linalg.norm(np.array(top_pt)-np.array(bottom_pt))
    # horizontal distance
    B = np.linalg.norm(np.array(left_pt)-np.array(right_pt))

    MAR = A / B if B != 0 else 0
    return MAR

## mar thres
mar_thres = 0.5
open_frame_limit = 25

open_mouth_frame = 0
yawning = False


##  for head 
look_away_frame_limit = 90
x_thres = 25
y_thres = 20
look_away_frame = 0
looking_away = False











mp_face_mesh = mp.solutions.face_mesh
mp_draw = mp.solutions.drawing_utils

# create a ddetector
face_mesh = mp_face_mesh.FaceMesh(
    max_num_faces = 1,
    refine_landmarks = True,
    min_detection_confidence = 0.5
)

cap = cv2.VideoCapture(0)
cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1000)
cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 1000)





###############################################

## while loop
while True:
    ret,frame = cap.read()
    if not ret:
        break

    frame = cv2.flip(frame,1)
    cv2.resize(frame,(2000,2000))
    rgb_frame = cv2.cvtColor(frame,cv2.COLOR_BGR2RGB)

    # magic; find the face landmarks
    face_results = face_mesh.process(rgb_frame)
    hands_results = hands.process(rgb_frame)
    if face_results.multi_face_landmarks:
        for face_lms in face_results.multi_face_landmarks:

            h,w,_ = frame.shape


            # calculate EAR for both eyes
            right_EAR = calculate_EAR(face_lms.landmark,right_eye_idx,w,h)
            left_EAR = calculate_EAR(face_lms.landmark,left_eye_idx,w,h)
            avg_EAR = (right_EAR + left_EAR) / 2.0

            cv2.putText(frame,f'EAR: {avg_EAR:.2f}',(30,30),
                        cv2.FONT_HERSHEY_SIMPLEX,0.7,(0,255,0),2)
            
            if avg_EAR < ear_thres:
                closed_frame +=1

            else:
                closed_frame = 0

            if closed_frame >= closed_frame_limit:
                drowsy = True
                
                                  
            
            else:
                drowsy = False

            ## show status 
            color = (0,255,0) if not drowsy else (0,0,255)
            text = "Awake" if not drowsy else "Drowsy"

            cv2.putText(frame,f'Status: {text}',(30,60),
                        cv2.FONT_HERSHEY_SIMPLEX,0.7,color,2)  

            if drowsy:
               cv2.putText(frame,'sleeping ALERT!',(200,400),
                            cv2.FONT_HERSHEY_SIMPLEX,1.5,(0,0,255),3)



            # draw the face landmarks
            # for i,lm in enumerate(face_lms.landmark):
            #     x,y = int(lm.x * w), int(lm.y * h)
            #     cv2.putText(frame,str(i),(x,y),cv2.FONT_HERSHEY_PLAIN,0.7,(0,255,0),1)

            

            ## calc MAR 
            MAR = calculate_MAR(face_lms.landmark,None,w,h)
            if MAR > mar_thres:
                open_mouth_frame += 1
            else:
                open_mouth_frame = 0


            if open_mouth_frame >= open_frame_limit:
                yawning = True


            else:
                yawning = False 


            ## show mar and yawning status 
            cv2.putText(frame,f'MAR: {MAR:.2f}',(30,90),
                        cv2.FONT_HERSHEY_SIMPLEX,0.7,(255,0,0),2)

            
            if yawning:
                cv2.putText(frame,'YAWNING ALERT!',(200,400),
                            cv2.FONT_HERSHEY_SIMPLEX,1.5,(0,0,255),3)
            

            
             
            overall_drowsy = drowsy or yawning

            status_text = "Alert" if not overall_drowsy else "Suspicious Activity Detected"
            status_color = (0,255,0) if not overall_drowsy else (0,0,255)

            cv2.putText(frame,f'Overall Status: {status_text}',(30,120),
                        cv2.FONT_HERSHEY_SIMPLEX,0.7,status_color,2)
            
            ################################
            # for head poses
            nose = face_lms.landmark[1]
            left_eye = face_lms.landmark[33]
            right_eye = face_lms.landmark[263]

            ##convert to pixel coord
            nose_x,nose_y= (int(nose.x * w), int(nose.y * h))
            left_eye_x,left_eye_y = (int(left_eye.x * w), int(left_eye.y * h))
            right_eye_x,right_eye_y = (int(right_eye.x * w), int(right_eye.y * h))

            eye_center_x = (left_eye_x + right_eye_x) // 2
            eye_center_y = (left_eye_y + right_eye_y) // 2
            eye_center_pt = (eye_center_x, eye_center_y)

            dx = nose_x - eye_center_x
            dy = nose_y - eye_center_y

            ## thresholds
            if abs(dx) > x_thres :
                look_away_frame += 1
            else:
                look_away_frame = 0

            if abs(dy) > y_thres :
                look_away_frame += 1

            else:
                look_away_frame = 0        


            if look_away_frame >= look_away_frame_limit:
                looking_away = True        

            else:
                looking_away = False  



            if looking_away:
                cv2.putText(frame,'LOOKING AWAY ALERT!',(100,200),
                            cv2.FONT_HERSHEY_SIMPLEX,1.5,(0,0,255),3)
                  
           
            

            color = (0,0,255) if risk else (0,255,0)
            cv2.putText(frame,f'Final Status: {status}',(30,150),
                        cv2.FONT_HERSHEY_SIMPLEX,0.7,color,2)
                          







            ## for alert sound
            if overall_drowsy and not alert_on:
                alert_sound()
                alert_on = True

            elif not overall_drowsy:
                alert_on = False    
            

            if looking_away and not alert_on:
                alert_sound()
                alert_on = True

            elif not looking_away:
                alert_on = False    
                  
            





            mp_draw.draw_landmarks(
                image = frame,
                landmark_list = face_lms,
                connections = mp_face_mesh.FACEMESH_TESSELATION,
                landmark_drawing_spec = None,
                connection_drawing_spec = mp_draw.DrawingSpec(
                    thickness = 1,
                    circle_radius = 1,
                    color = (0,255,0)
                )

            )



        ############################################
        # process hands for distraction detection    
        hands_centers =[]
        if hands_results.multi_hand_landmarks:
            for hand_lms in hands_results.multi_hand_landmarks:
                
                h,w,_ = frame.shape
                ## use wrist landmark as reference
                wrist_lm = hand_lms.landmark[0]
                wrist_x,wrist_y = int(wrist_lm.x * w), int(wrist_lm.y * h)
                # hands_centers.append((wrist_x,wrist_y))

                middle_finger_lm = hand_lms.landmark[12]
                mx,my = int(middle_finger_lm.x * w), int(middle_finger_lm.y * h)
                hands_centers.append((mx,my))

                ## draw hand landmarks
                mp_draw.draw_landmarks(
                    image = frame,
                    landmark_list = hand_lms,
                    connections = mp_hands.HAND_CONNECTIONS)
                
                cv2.putText(frame,f'Hands detected: {len(hands_results.multi_hand_landmarks)}',
                            (30,180),cv2.FONT_HERSHEY_SIMPLEX,0.7,(255,255,0),2)
                

                ## face pts 
                nose = face_lms.landmark[1]
                nose_x,nose_y= (int(nose.x * w), int(nose.y * h))
                 

                if hands_centers:
                    # take closest hand to face
                    dist = [np.linalg.norm(np.array((nx,ny))-np.array((nose_x,nose_y))) for (nx,ny) in hands_centers]
                    min_dist = min(dist)

                    if min_dist < phone_dist_thres:
                        phone_frame_count += 1

                    else:
                        phone_frame_count = 0


                    if phone_frame_count >= phone_frame_limit:
                        using_phone_or_eating = True

                    else:
                        using_phone_or_eating = False 

                else:
                    phone_frame_count = 0
                    using_phone_or_eating = False


                if using_phone_or_eating:
                    cv2.putText(frame,'USING PHONE/EATING ALERT!',(100,250),
                                cv2.FONT_HERSHEY_SIMPLEX,1.2,(0,0,255),3)  


                if using_phone_or_eating and not alert_on:
                    alert_sound()
                    alert_on = True
                    
                elif not using_phone_or_eating:
                    alert_on = False    

                    
                                              
                

                


        







    cv2.imshow("Suspicious Activity Detector",frame)
    if cv2.waitKey(1) & 0xFF == ord('q'):        
        break


cap.release()
cv2.destroyAllWindows()
face_mesh.close()
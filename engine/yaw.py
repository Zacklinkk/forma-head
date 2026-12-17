"""Numerical pose and feature analysis of the unmodified multi-view sheets."""
from pathlib import Path
import numpy as np
from PIL import Image
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
import json
def roi(sheet,index):
 a=np.asarray(Image.open(sheet).convert('RGB'))
 h,w=a.shape[:2];r,c=divmod(index,2)
 return np.ascontiguousarray(a[r*h//2:(r+1)*h//2,c*w//2:(c+1)*w//2])
def calibration():
 opt=vision.FaceLandmarkerOptions(base_options=python.BaseOptions(model_asset_path='source/head/face_landmarker.task'),num_faces=1,output_face_blendshapes=True,output_facial_transformation_matrixes=True,min_face_detection_confidence=.21,min_face_presence_confidence=.19)
 out={}
 with vision.FaceLandmarker.create_from_options(opt) as det:
  for path in sorted(Path('source/multiview').glob('*.png')):
   for i in range(4):
    a=roi(path,i)
    h,w=a.shape[:2];name=path.stem+'-'+str(i+1)
    entry=dict(file=str(path),index=i,width=w,height=h)
    out[name]=entry
    r=det.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=a))
    if not r.face_landmarks:
     print(name,'–');continue
    v=np.array([(b.x*w,b.y*h,b.z*w) for b in r.face_landmarks[0]])
    R=r.facial_transformation_matrixes[0][:3,:3]
    yaw=float(np.rad2deg(np.arctan2(R[0,2],R[2,2])))
    roll=float(np.rad2deg(np.arctan2(R[1,0],R[0,0])))
    pitch=float(np.rad2deg(np.arcsin(np.clip(R[1,2]/np.linalg.norm(R[:,2]),-1.,1.))))
    print('%s  yaw %5.1f° pitch %.1f° roll %.1f° eyes %.1f chin %.1f'%(name,yaw,pitch,roll,v[[468,473],1].mean(),v[152,1]))
    entry.update(yaw=round(yaw,2),roll=round(roll,2),pitch=round(pitch,2),landmarks=v.round(3).tolist(),R=R.tolist())
 Path('build/multiview.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))
if __name__=='__main__':calibration()


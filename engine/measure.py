"""Image measurements used only for geometry fitting and QA. No bitmap editing."""
from pathlib import Path
import numpy as np, sys
from PIL import Image
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
from scipy.interpolate import PchipInterpolator
opt=vision.FaceLandmarkerOptions(base_options=python.BaseOptions(model_asset_path='source/head/face_landmarker.task'),num_faces=1,output_face_blendshapes=True,output_facial_transformation_matrixes=True,min_face_detection_confidence=.25)
A=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152]
B=[10,109,67,103,54,21,162,127,234,93,132,58,172,136,150,149,176,148,152]
results={}
@np.errstate(all='ignore')
def metric(v,filename):
 v=v[:,:2].copy()
 eyes=v[[468,473]].mean(0)
 d=np.linalg.norm(v[473]-v[468])/64
 a=(v-eyes)/d
 r=a[A];l=a[B]
 w=(r[:,0]-l[:,0])/2;h=(r[:,1]+l[:,1])/2
 curve=np.array([h,w]).T
 print(filename,'IPD',round(64*d,2),'center',eyes.round(1))
 print('profile [down, half-width]',curve[8:].round(2).tolist())
 print('mouth center',a[13].round(2),'chin',a[152].round(2),'distance',(a[152]-a[13]).round(2))
 fn=PchipInterpolator(h[7:],w[7:],extrapolate=False)
 vlist=np.array([20,30,40,50,60,70,80,90,100,105,110,115,118])
 vals=fn(vlist)
 print('height',vlist)
 print('half-width',vals.round(2))
 print('relative width normalized-to-height',fn(np.array([.25,.42,.5,.58,.66,.72,.8,.86,.9,.95,.975])*h[-1]).round(2))
 # automated silhouette sampling for the hair above the eyebrows
 m=np.array(Image.open(filename).convert('RGB'),dtype=float).mean(2)
 def sampleX(X):
  row=m[:max(0,round(eyes[1]-27*d)),int(eyes[0]+X*d)]
  pos=np.where(row<92)[0]
  return [round((eyes[1]-i)/d,1) for i in [pos[0],pos[-1]]] if len(pos) else [None,None]
 print('hair',[(x,sampleX(x)) for x in range(-90,91,10)])
 results[filename]={'eyeCenter':eyes.round(2).tolist(),'atHeight':{str(j):round(float(fn(j/100*h[-1])),3) for j in [25,42,50,58,66,72,80,86,90,95,97.5]},'halfContour':curve.round(2).tolist(),'interp':dict(zip(map(str,vlist),[float(x) if np.isfinite(x) else None for x in vals.round(2)])),'eyeDistance':round(d*64,2),'chin':a[152].round(2).tolist()}
with vision.FaceLandmarker.create_from_options(opt) as det:
 for file in sys.argv[1:]:
  im=mp.Image.create_from_file(file);r=det.detect(im)
  for face in r.face_landmarks:
   v=np.array([(l.x*im.width,l.y*im.height,l.z*im.width) for l in face])
   metric(v,file)
import json
Path('build/metrics.json').write_text(json.dumps(results,ensure_ascii=False,indent=1))


"""Repeatable frontal photo measurements in pupil-normalized coordinates; no photographs are edited."""
from pathlib import Path
import numpy as np,json,sys
from scipy.interpolate import PchipInterpolator
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
opt=vision.FaceLandmarkerOptions(base_options=python.BaseOptions(model_asset_path='source/head/face_landmarker.task'),num_faces=1,output_face_blendshapes=True,output_facial_transformation_matrixes=True,min_face_detection_confidence=.25)
A=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152]
B=[10,109,67,103,54,21,162,127,234,93,132,58,172,136,150,149,176,148,152]
points={'upper':10,'brow_in':107,'brow_p':105,'brow_out':70,'brow_under':66,'eye_outer':33,'eye_inner':133,'lid_top':159,'lid_bottom':145,'eye_ref':468,'irisedge':469,'irisunder':472,'irisouter':471,'lidge':158,'lid_crease':27,'cheek':234,'jaw_top':132,'jaw_mid':172,'nasal_root':168,'nasal_bone':6,'nasal_dorsum':5,'nasal_tip':1,'alar':98,'nostril':97,'nostril2':49,'sub_nasal':2,'upper_lip':0,'cupid':37,'oral_join':13,'low_lip':17,'corner':61,'fold':18,'dimple':200,'menton':152,'surface':175,'chin':199}
def metrics(v):
 c=v[[468,473]].mean(0)
 ex=v[473]-v[468];m=np.linalg.norm(ex)
 e=ex/m
 a=(v-c)@np.array([e,[-e[1],e[0]]]).T*64/m
 x,y=a.T
 def wid(i,j=0):return abs(x[j]-x[i])
 def mid(i,j):return (y[i]+y[j])*.5
 def eye(i,j,k,l):return ((y[j]-y[i])+(y[l]-y[k]))/2
 u={'outerEyes':wid(33,263),'innerEyes':wid(133,362),'eyeWidth':(wid(33,133)+wid(263,362))/2,'eyeHeight':eye(159,145,386,374),'browLevel':-mid(105,334),'browGap':wid(107,336),'irisWidth':(wid(469,471)+wid(474,476))/2,'eyeTilt':mid(133,362)-mid(33,263),'nasionDown':y[168],'noseTipDown':y[1],'noseEndDown':y[2],'alarWidth':wid(98,327),'mouthWidth':wid(61,291),'mouthDown':y[13],'philtrum':y[0]-y[2],'lowerLip':y[17]-y[14],'lipHeight':y[17]-y[0],'cornerHeight':y[13]-mid(61,291),'mentonDown':y[152],'browNose':y[2]-mid(105,334),'noseChin':y[152]-y[2],'mouthChin':y[152]-y[13],'faceWidth':wid(234,454)}
 curve=PchipInterpolator((a[A[7:],1]+a[B[7:],1])*.5,(a[A[7:],0]-a[B[7:],0]))
 u.update({'contour'+str(j):curve(y[152]*j/100).item() for j in (20,31,42,54,64,72,80,88,94,97)})
 return dict(eyeDistance=m,center=c.round(2).tolist(),coordinates={k:a[i].round(3).tolist() for k,i in points.items()},metrics={k:round(float(v),3) for k,v in u.items()},normalized=a.round(3).tolist())
if __name__=='__main__':
 data={}
 with vision.FaceLandmarker.create_from_options(opt) as det:
  for key in sys.argv[1:]:
   im=mp.Image.create_from_file(key);result=det.detect(im)
   if not result.face_landmarks:raise RuntimeError('Missed '+key)
   a=result.face_landmarks[0]
   d=metrics(np.array([(l.x*im.width,l.y*im.height)for l in a]))
   print('detected',key,d['eyeDistance'],d['center'])
   data[key]=d
 keys=list(data);a=next(iter(data.values()))
 for k in a['metrics']:
  v=[d['metrics'][k] for d in data.values()]
  print('%-14s'%k,' '.join('%6.2f'%n for n in v),'   delta',' '.join('%+4.2f'%(n-v[0]) for n in v[1:]))
 Path('build/study.json').write_text(json.dumps(data,indent=1))


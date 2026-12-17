import numpy as np
from pathlib import Path
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
base_options = python.BaseOptions(model_asset_path='source/head/face_landmarker.task')
opt=vision.FaceLandmarkerOptions(base_options=base_options,num_faces=1,output_face_blendshapes=True,output_facial_transformation_matrixes=True)
with vision.FaceLandmarker.create_from_options(opt) as det:
 for file,name in [('source/head/scan.png','scan'),('source/head/reference.jpg','reference'),('source/head/female.png','female')]:
  im=mp.Image.create_from_file(file)
  r=det.detect(im)
  for face in r.face_landmarks:
   v=np.array([(l.x*im.width,l.y*im.height,l.z*im.width) for l in face])
   np.save('build/'+name+'.npy',v)
   print(name,v.shape, np.round(r.facial_transformation_matrixes[0],2))
   print({k.category_name:round(k.score,2) for k in r.face_blendshapes[0] if k.score>.08})
   for i in [468,473,1,2,4,6,9,10,13,14,33,133,263,362,234,454,152,61,291,98,327,168,17,0]:print(i,v[i].round(2))


"""Bundle the editable web project and approved local inputs; exclude service state."""
import json, sys, zipfile, hashlib, re
from pathlib import Path
root=Path(__file__).resolve().parents[1]
out=root/'deliver'/(sys.argv[1] if len(sys.argv)>1 else 'Forma-工程.zip')
out.parent.mkdir(exist_ok=True,parents=True)
files=set()
def add(*patterns):
 for pattern in patterns:
  items=[p for p in root.glob(pattern) if p.is_file() and '__pycache__' not in p.parts and not p.name.startswith('.') and p.suffix not in ('.pyo','.pyc') and p.name!='changes.py']
  if not items:raise ValueError('Missing '+pattern)
  for f in items:
   key=f.relative_to(root)
   if f.is_symlink() or f.resolve()!=f or any(k in key.parts for k in ['.git','.env','.venv','node_modules','speech']):raise ValueError(key)
   files.add(key)

add('验证方法.md','qa/v75/summary/study.json','build/v75/slow/model.js','build/v75/slow/solver.js')
add('src/**/*','engine/**/*','tests/**/*','dev','preview','build.mjs','package*.json','README.md')
add('source/head/*','source/artist/user*.json','source/artist/user.png','source/hairlib/*','source/multiview/*','source/qvoice/**/*','source/anatomy/atlas.json','source/anatomy/*.npz','source/vision/*.tgz')
add('build/*.npz','build/*.npy','build/*.webp','build/atlas-credits.md','build/profile.mp3','build/detector/detected.json')
add(*('build/'+name+'.bin' for name in 'groom style1 style2 style3 style4 style5 face fields oral atlas brows segment photo'.split()))
add(*('build/'+name+'.json' for name in 'groom cut1 cut2 cut3 cut4 cut5 fit fit0 params parts attachments elastic multiview refine membrane poses study photo-anchors'.split()))
add('qa/turn/*.png','qa/gallery7/*.webp','qa/gallery7/info.json','qa/style-probes/*.png','qa/calibration4/slim36.png','qa/flow6b/g*.png')
add(*('qa/'+name+'.json' for name in 'attachments auditFinal lids motion posesFinal roots rank speech71-speech drapeFinal guide-directions guide-changes cloth73 cloth73-strain clothBefore neck-sweep neck-mesh release hair-film'.split()))
add('qa/studio73*/result.json','qa/finalphoto/report.json','qa/multi73*/report.json','qa/comb73/report.json','qa/split73*/*.png','qa/finalphoto/fit.png','qa/gallery-test/*.png')
add('qa/v73-test.json','qa/v73mobile-test.json')
add('qa/native-guides/*.png','qa/native-guides/report.json','qa/fit73/report.json','qa/preview73C/report.json','qa/whorls73/proof.png')
add('qa/shoulder73/look.png','qa/shoulderBefore/look.png','qa/changes73/*.webp','qa/film73/sheet.png')
add('qa/headTruth/*.png','qa/headTruth/cases.json','qa/headCameras/cases.json','qa/headPlain/cases.json')
add('qa/score-head.json','qa/headFinal.json','qa/shapeProof/sheet.png','qa/shapeProof/result.json')
add('qa/photo74g/report.json','qa/photo74g/fit.png','qa/photo74g/measured.png','qa/fit74g*/report.json')
add('qa/outline74g*/result.json','qa/outline74g/bare.png','qa/outline74gmob/omit.png')
add('qa/multi74g*/report.json','qa/multi74g/left.png','qa/multi74g/right.png')
add('qa/probeLines/report.json','qa/probeLines/*.csv','qa/probeFinal*/values.png')
add('qa/calibration4/round0.png','qa/calibration4/express0.png','qa/refE/report.json')
# Research weights and *aggregated* / anonymous evaluation data. Only
# include explicit files from the study. No individual scans, depth maps,
# photographs, face landmarks, inverse targets, or per-person operators.
add('发型流程.md','单图反求与实测.md','build/regression.json','build/portable75/build/photo.bin')
add('build/v75/ast-outputs/conn.i32','build/v75/ast-outputs/seed.f32','build/v75/ast-shape/controls.json')
add('build/v76/fold/basis.json','build/v76/fold/triangles','build/v76/fold/center.f32','build/v76/full-mean.json')
add('build/v76/blind/*-new.json','build/v76/blind/*-old.json')
add(*('build/v76/'+k+'.json' for k in 'controlled-search profile-picks sym-picks student-scores devViews-scores'.split()))
add(*('qa/v76/'+k+'.json' for k in '''design model real-inputs studio-inputs lock lock.preflight prediction-checksums scores individual
 closeness average-field cameras-followup followup-inputs sensor earD eyewear old-volume volume curves drape turn salon
 reverse sections back-profiles example-checks lift-sweep lift-before matched-control reel release short-final short-gap support-before support-bind detents-before detents volume-before volume-path volume-clearance'''.split()))
add(*('qa/v76/'+k+'/*.webp' for k in ('salon','oldSalon','icons','contact','salon-low','salon-high')))
add('qa/v76/native-lift/report.json','qa/v76/native-lift/*.png')
add('qa/v76/native/report.json','qa/v76/native/*.png','qa/v76/plates/*.png','qa/v76/foldUI/*.png','qa/v76/foldUI/result.json')
add('qa/v76/hold/plan.json','qa/v76/calib/plan.json','qa/v76/edition/checks.json','qa/v76/probes/report.json','qa/v76/probes/*.csv')
add('qa/v76/viewSmoke/report.json','qa/v76/finalPhone-mob/result.json','qa/v76/reimport/status.json','qa/v76/product/status.json')
add('qa/v76/tryLift/result.json','qa/v76/tryLiftLab/result.json','qa/v76/tryLift-mobile/result.json')
add('qa/v76/dressing/status.json','qa/v76/liftButtons/status.json','qa/v76/liftButtons-mobile/status.json')
add('qa/v76/webFinal/status.json','qa/v76/jumpFinal-mobile/status.json','qa/v76/salonFinal-mobile/status.json')
for folder,count in {'salon':114,'oldSalon':20,'salon-low':54,'salon-high':54,'contact':155,'icons':19}.items():
 if len(list((root/'qa/v76'/folder).glob('*.webp')))!=count:
  raise ValueError('Missing or stale captures in '+folder)
manifest=[]
with zipfile.ZipFile(out.with_suffix('.part'),'w',compression=zipfile.ZIP_DEFLATED,compresslevel=4) as z:
 for name in sorted(files):
  p=root/name
  b=p.read_bytes()
  if name.suffix in ('.txt','.py','.json','.mjs','.js','.md','.html','.sh','.c','.ts','.css') and re.search(rb'(?:sk-[A-Za-z0-9_=-]{26,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)',b):
   raise ValueError('Unexpected private value '+str(name))
  mode=zipfile.ZIP_STORED if name.suffix in ('.bin','.jpg','.webp','.mp3','.png','.tgz') else zipfile.ZIP_DEFLATED
  z.write(p,str(name),compress_type=mode)
  manifest.append(hashlib.sha256(b).hexdigest()+'  '+str(name)+'\n')
 z.writestr('CHECKSUMS.sha256',''.join(manifest).encode())
with zipfile.ZipFile(out.with_suffix('.part')) as z:
 assert z.testzip() is None
out.with_suffix('.part').replace(out)
print(out,len(manifest),out.stat().st_size)


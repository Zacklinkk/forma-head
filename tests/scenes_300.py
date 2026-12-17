from pathlib import Path
from hashlib import sha256
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import numpy as np,cv2,json
cv2.setNumThreads(1)
base=Path('build/v75')
def get(f):
 p=cv2.imread(str(f));return f.stem,sha256(p.tobytes()).hexdigest()
d=defaultdict(list)
with ThreadPoolExecutor(5) as pool:
 for k,sign in pool.map(get,sorted((base/'wild').glob('*.png'))):d[sign].append(k)
print('images',len(d),'one',sum(len(v)==1 for v in d.values()),'many',sum(len(v)for v in d.values()if len(v)>1))
print([v for v in d.values()if len(v)>2][:4])
Path('qa/v75/pixels.json').write_text(json.dumps(list(d.values()),indent=1))

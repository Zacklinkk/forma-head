"""Use the editor's auto-frame policy for source portraits; the earlier
workbench-level experiments deliberately kept their own fixed crop."""
from pathlib import Path
import shutil,json
root=Path('build/v75')
out=root/'webInputs';out.mkdir(exist_ok=True)
data={}
for f,primary in [('auto',True),('data',False)]:
 d=json.loads((root/f/'results.json').read_bytes())
 for k,q in d.items():
    use=k in ('R1','R2','R3') if primary else k[:2] in ('R1','R2','R3') and '-img' in k
    if use:
        data[k]=q
        for suf in ['.bin','.png']:
            src=root/f/(k+suf)
            if src.is_file():shutil.copyfile(src,out/src.name)
assert len(data)==19
(out/'results.json').write_text(json.dumps(data))
for k in ['R1','R2','R3']:print(k,data[k]['w'],data[k]['h'],data[k].get('roi'))


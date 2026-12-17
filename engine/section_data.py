"""Connect interactive geometric probes to the actual skin, oral and atlas vertex indices."""
from strata import *
import actuators
def get_probes():
 p,f,a,af,ids=mesh_load()
 data=chords(p,f,a,af,ids)
 oral=np.isin(ids,np.arange(31,62));look=np.where(oral,np.cumsum(oral)-1,np.cumsum(~oral)-1)
 LABEL={
 'glabella':['眉间','browBone','browPad','raise'],'nasion':['鼻根','bridge','nasal','knit'],'dorsum':['鼻骨','bridge','nasal','tip'],
 'nose':['鼻尖','nasal','tip','rotation'],'wing':['鼻翼','alar','nasal','flare'],'upper':['人中','maxilla','philtrum','sneer'],
 'incisor':['切牙','upperLip','lowerLip','lipDepth','jaw'],'sulcus':['颏唇沟','chinOut','mentalPad','lowerLip'],'pogonion':['下巴','chinOut','mentalPad','chin'],
 'menton':['下颏缘','chin','mentalPad','jaw'],'malar':['颧骨','malar','malarPad','smile'],'mso':['眶上缘','orbit','browBone','raise'],
 'mio':['眶下缘','orbit','malar','malarPad'],'zygion':['颧弓','zygoma','temple','width'],
 'masseter':['咬肌','masseter','mandible','jaw'],'gonion':['下颌角','mandible','jawArc','jawDrop'],
 'mandible':['下颌体','jawArc','chinWidth','buccalPad']}
 specs=[]
 for row in data:
  k=row['key'];name,*ctrl=LABEL[k]
  m=row['pid'];path='oral' if 31<=m<62 else 'atlas'
  i,j=row['deep'];i=look[i].tolist();si,sj=row['skin']
  specs.append(dict(id=k,title=name,label=row['title'],pid=m,origin=[path,i,j],end=['skin',si,sj],axis=1 if k in ['gonion','masseter','zygion','mandible'] else 0,controls=ctrl,atRest=row['depth']))
 # Fibres trace the segment between the same mesh anchors that generate the active loads.
 links=actuators.endpoints(a,ids)
 for g in links:
  if g['part'] not in [82,68,94,70,88,86,106]:continue
  specs.append(dict(id='muscle'+str(g['part']),pid=g['part'],title=g['name'],label=g['name']+' · 参考束',controls=[g['key']],origin=['atlas',[int(look[g['head']])],[1]],end=['atlas',[int(look[g['tail']])],[1]],axis=0,muscle=True,atRest=g['length']))
 order=['nose','dorsum','nasion','wing','malar','zygion','mso','mio','glabella','masseter','gonion','mandible','pogonion','menton','sulcus','upper','incisor']
 specs.sort(key=lambda r:order.index(r['id']) if r['id'] in order else 20)
 from soft_probes import extra
 specs+=extra(p,f,a,af,ids,look)
 Path('src/lib/section-data.js').write_text('// Generated barycentric anchors on welded, fitted meshes.\nexport const measures='+json.dumps(specs,ensure_ascii=False,separators=(',',':'))+'\n')
 writejson('build/depths.json',data)
 return specs
if __name__=='__main__':get_probes()


"""Build groom children as native 3D Curves, as well as an editable pre-interpolation guide set."""
import bpy, numpy as np, math
import scene_rig as R
def unit(v):return v/np.maximum(.000001,np.linalg.norm(v,axis=-1,keepdims=True))
def make_curves(name,C,pts,lens,rads,mat):
 d=bpy.data.hair_curves.new(name)
 d.add_curves(lens.astype('i4').tolist())
 d.attributes['position'].data.foreach_set('vector',R.coords(pts).ravel())
 d.attributes.new('radius','FLOAT','POINT').data.foreach_set('value',np.ascontiguousarray(rads,dtype='f4').ravel())
 d.materials.append(mat);o=R.new(name,d,C)
 R.parent_to_head(o)
 return o
def decode(shapes):
 return {k:R.coords(R.arr(j))*v for k,(j,v) in shapes.items()}
def inertia_modes(o,points,lengths,gids,base,t):
 # Reuse the actual five-segment browser trajectories. Their SVD avoids an
 # animation cache of full-length copies of the scalp and every child fibre.
 dyn=R.M['dynamics'];frames=len(R.M['frames']);groups=dyn['clusters']
 assert groups==192
 paths=R.arr(dyn['path']).astype('f8').reshape(frames,groups*6*3)
 U,S,V=np.linalg.svd(paths,full_matrices=False)
 energy=np.cumsum(S*S)/np.sum(S*S)
 keep=min(20,1+int(np.searchsorted(energy,.99983)))
 fitted=(U[:,:keep]*S[:keep])@V[:keep]
 residual=(fitted-paths).reshape(frames,-1,3)
 peak=np.linalg.norm(residual,axis=2).max()
 mid=points[base+(lengths//2)]
 sec=np.floor((np.arctan2(mid[:,0],mid[:,2]+74.)+np.pi)*23.998/(2*np.pi)).astype('i4')
 tier=np.floor(np.clip((mid[:,1]+59.)/26.,0.,7.992)).astype('i4')
 grp=(sec+24*tier)[gids]
 span=np.minimum(4,np.floor(t*5)).astype('i4');f=(t*5-span)[:,None]
 for j in range(keep):
  weight=U[:,j]*S[j];mass=max(.000001,np.max(np.abs(weight)))
  field=V[j].reshape(groups,6,3)*mass
  delta=field[grp,span]*(1-f)+field[grp,span+1]*f
  assert np.max(np.abs(delta[base]))<.0001
  key='Inertia_%02d'%j
  block=o.shape_key_add(name=key,from_mix=False)
  block.data.foreach_set('co',R.coords(delta).ravel())
  block.slider_min=-2.;block.slider_max=2.
  R.animate_property(R.track,key,weight/mass)
  R.target(block,'value','v*p*w',{'v':(R.track,key),'p':R.channel('Performance'),'w':R.channel('Hair motion')})
 o['Motion regions']=groups
 o['Motion samples']=frames
 o['Motion energy']=float(energy[keep-1])
 o['Peak residual mm']=float(peak)
 print('MOTION',keep,'modes',groups,'regions',round(energy[keep-1]*100,4),'% residual max',peak,flush=True)
def guide_cage(source,templates):
 # A single point-domain object stores deformations on the original guide
 # samples. All native children reference it by index; no per-frame Python.
 n=source['points'][1]//3
 d=bpy.data.meshes.new('Scalp response • 毛发随动')
 d.vertices.add(n);d.update()
 o=R.new('Scalp deltas • 头皮形变',d,templates)
 o.display_type='WIRE';o.hide_render=True;o.hide_set(True)
 R.assign_shapes(o,np.zeros((n,3),'f4'),decode(source['shapes']))
 return o
def dynamics(o,weights,lattice,index,driver=True):
 d=o.data
 d.attributes.new('flex','FLOAT','POINT').data.foreach_set('value',np.ascontiguousarray(weights,dtype='f4').ravel())
 d.attributes.new('guideIndex','INT','POINT').data.foreach_set('value',np.ascontiguousarray(index,dtype='i4').ravel())
 mod=o.modifiers.new('Hair inertia • 发梢惯性','NODES')
 tree=bpy.data.node_groups.new('Groom | Dynamic bending','GeometryNodeTree')
 mod.node_group=tree
 tree.interface.new_socket(name='Hair',in_out='INPUT',socket_type='NodeSocketGeometry')
 tree.interface.new_socket(name='Hair',in_out='OUTPUT',socket_type='NodeSocketGeometry')
 def node(t,x,y):
  n=tree.nodes.new(t);n.location=(x,y);return n
 source=node('NodeGroupInput',-530,230);sink=node('NodeGroupOutput',290,230)
 pos=node('GeometryNodeSetPosition',20,216)
 tree.links.new(source.outputs[0],pos.inputs['Geometry']);tree.links.new(pos.outputs['Geometry'],sink.inputs[0])
 lookup=node('GeometryNodeInputNamedAttribute',-810,-490)
 lookup.data_type='INT';lookup.inputs['Name'].default_value='guideIndex'
 obj=node('GeometryNodeObjectInfo',-870,-250);obj.transform_space='ORIGINAL';obj.inputs['Object'].default_value=lattice
 xyz=node('GeometryNodeInputPosition',-586,-380)
 sample=node('GeometryNodeSampleIndex',-353,-305);sample.data_type='FLOAT_VECTOR';sample.domain='POINT'
 tree.links.new(obj.outputs['Geometry'],sample.inputs['Geometry']);tree.links.new(xyz.outputs[0],sample.inputs['Value'])
 tree.links.new(lookup.outputs['Attribute'],sample.inputs['Index'])
 tree.links.new(sample.outputs['Value'],pos.inputs['Offset'])
def groom(C,templates,mat):
 source=R.M['hair']
 G=R.arr(source['prop']).reshape(-1,7)
 points=R.arr(source['points']).reshape(-1,3)
 lengths=G[:,0].astype('i4')
 gids=np.repeat(np.arange(len(G)),lengths)
 base=np.r_[0,np.cumsum(lengths)[:-1]]
 t=(np.arange(len(points))-base[gids])/(lengths[gids]-1)
 guideObj=make_curves('Guide strands • 引导线',templates,points,lengths,(1-.89*t**3)*.000105,mat)
 cage=guide_cage(source,templates)
 inertia_modes(cage,points,lengths,gids,base,t)
 dynamics(guideObj,t*0,cage,np.arange(len(points)),False)
 guideObj.hide_render=True;guideObj.hide_viewport=True
 guideObj['Count']=len(G)
 rng=np.random.default_rng(22415)
 # Generate a distribution of roots per lock. The fine silhouette has few children per guide.
 level=((G[:,2].astype(int)-1)//4)
 sizes=np.maximum(1,np.rint(np.array([28,19,10,4])[level]*rng.uniform(.7,1.3,len(G)))).astype(int)
 counts=[];P=[];W=[];F=[];I=[]
 for L in np.unique(lengths):
  ids=np.where(lengths==L)[0]
  grid=(base[ids,None]+np.arange(L)[None,:])
  c=points[grid].astype('f4')
  T=unit(np.gradient(c,axis=1))
  N=unit((c+np.array([0,-12,74],dtype='f4'))/np.array([68,101,112],dtype='f4'))
  h=unit(np.cross(T,N))
  flip=np.where((h[:,1:]*h[:,:-1]).sum(-1)<0,-1.,1.).astype('f4')
  h[:,1:]*=np.cumprod(flip,axis=1)[:,:,None]
  k=np.repeat(np.arange(len(ids)),sizes[ids]);cols=G[ids[k]]
  count=len(k)
  t=np.linspace(0,1,L,dtype='f4')[None,:]
  rr=lambda a,b:rng.uniform(a,b,(count,1)).astype('f4')
  phase=rr(0.,math.tau)
  loose=rr(0.,1.)<.031
  run=rr(-.96,.96)*cols[:,1:2]*(1.-t**3*.48)
  run+=rr(.18,.89)*np.sin(4.32*t+phase)+rr(-1.13,1.13)*t*t
  drift=rr(-.78,1.07)+(.44+.83*loose)*rr(-1.12,1.45)*np.sin(t*5.1+phase)
  drift+=loose*rr(1.,4.8)*np.sin(t*math.pi)
  n=N[k];q=h[k]
  a=cols[:,4:5]+cols[:,5:6]*(t-.5)
  side=q*np.cos(a)[:,:,None]+np.cross(T[k],q)*np.sin(a)[:,:,None]
  root=np.clip(t/.18,0,1);root=root*root*(3.-2.*root)
  xyz=c[k]+(side*run[:,:,None]+n*drift[:,:,None])*root[:,:,None]+T[k]*(t*t*rr(-3.,1.4))[:,:,None]
  I.append(grid[k].ravel())
  # Plausible taper, including the individual length distribution of the lock.
  lim=rr(.74,1.03)
  mask=np.clip((lim-t)/.257,0,1)
  w=rr(.000041,.000067)*(.93+.07*np.cos(t*2.9))*(.012+.988*mask)
  flex=cols[:,3:4]*t*(.24+t*t*1.05)*(.79+.3*cols[:,6:7])
  counts.append(np.full(count,L,dtype='i4'))
  P.append(xyz.reshape(-1,3).astype('f4'))
  W.append(w.ravel().astype('f4'));F.append(flex.ravel().astype('f4'))
 hair=make_curves('Groom • 发丝',C,np.concatenate(P),np.concatenate(counts),np.concatenate(W),mat)
 hair['Guides']=int(len(G));hair['Strands']=int(sum(sizes))
 dynamics(hair,np.concatenate(F),cage,np.concatenate(I));R.layer(hair,'hair')
 print('HAIR',len(G),int(sum(sizes)),len(hair.data.points),flush=True)
 return hair


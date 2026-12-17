from mh import *
import matplotlib
matplotlib.use('Agg')
from matplotlib.collections import LineCollection
import matplotlib.pyplot as plt
def panel(name,uv,xlim,ylim,mask,labels=True,w=13):
 fig=plt.figure(figsize=(w,(ylim[1]-ylim[0])/(xlim[1]-xlim[0])*w))
 ax=fig.add_axes([.04,.05,.95,.93])
 ax.set_xlim(*xlim);ax.set_ylim(*ylim)
 ax.set_facecolor('#182433')
 e=np.vstack([q['body'][:,[i,(i+1)%4]] for i in range(4)])
 e=np.unique(np.sort(e,axis=1),axis=0)
 e=e[mask[e].all(axis=1)]
 lc=LineCollection(uv[e],colors='#627991',linewidths=.7)
 ax.add_collection(lc)
 D=morph('mouth-open')[:,1]+(morph('eye-left-closure')[:,1]+morph('eye-right-closure')[:,1]) *3
 if labels:
  for i in np.where(mask)[0]:
   x,y=uv[i]
   if xlim[0]<x<xlim[1] and ylim[0]<y<ylim[1] and i<13380:
    ax.text(x,y,str(i),ha='center',va='center',color='#ffc362' if D[i]<-2 else '#69f7dd' if D[i]>.45 else 'white',size=8)
 plt.savefig('qa/'+name+'.png',dpi=100);plt.close(fig)
x,y,z=v.T
panel('eye',v[:,:2],(8,55),(-12,12),(z>3)&(y>-20)&(y<23))
panel('mouth',v[:,:2],(-2,32),(-86,-56),(z>13)&(y<-49))
panel('nose',v[:,:2],(-1,26),(-54,-26),(z>12))
panel('eye_z',v[:,[2,1]],(-4,26),(-16,16),(x>26)&(x<34))
panel('face',v[:,:2],(-100,100),(-135,116),z>-74,False,8)
panel('side',v[:,[2,1]],(-190,50),(-135,116),x>0,False,8)


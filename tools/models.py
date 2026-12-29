# Ball radius 1 at the origin. x right, y up, z towards the viewer.
import bpy, bmesh, math, json, base64, os
import numpy as np
from mathutils import Vector, Matrix, Euler
pi,sin,cos=math.pi,math.sin,math.cos
bpy.ops.wm.read_factory_settings(use_empty=True)
ITEMS={}
def new(verts,faces,name='m'):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts],[],faces); me.update()
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); return o
def bake(o):
    dg=bpy.context.evaluated_depsgraph_get(); dg.update(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    n=bpy.data.objects.new('b',me); n.matrix_world=o.matrix_world.copy(); bpy.context.collection.objects.link(n); bpy.data.objects.remove(o); 
    n.data.transform(n.matrix_world); n.matrix_world=Matrix(); return n
def mod(o,kind,**k):
    m=o.modifiers.new(kind,kind)
    for a,b in k.items(): setattr(m,a,b)
    return o
def ell(c,r,rot=(0,0,0),n=28):
    bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=n*2,v_segments=n,radius=1); me=bpy.data.meshes.new('e'); bm.to_mesh(me); bm.free()
    r=(r,)*3 if isinstance(r,(int,float)) else r
    me.transform(Matrix.Translation(c)@Euler(rot).to_matrix().to_4x4()@Matrix.Diagonal((*r,1)))
    o=bpy.data.objects.new('e',me); bpy.context.collection.objects.link(o); return o
def tube(pts,rad,res=10,closed=False,smooth=True):
    cu=bpy.data.curves.new('c','CURVE'); cu.dimensions='3D'; cu.bevel_depth=1; cu.bevel_resolution=res; cu.use_fill_caps=False
    s=cu.splines.new('POLY'); s.points.add(len(pts)-1); s.use_cyclic_u=closed
    for i,p in enumerate(pts): s.points[i].co=(*p,1); s.points[i].radius=rad(i/(len(pts)-1)) if callable(rad) else rad
    o=bpy.data.objects.new('c',cu); bpy.context.collection.objects.link(o); o=bake(o)
    if closed: return o
    R=lambda k: rad(k) if callable(rad) else rad
    return join([o,ell(pts[0],R(0),n=14),ell(pts[-1],R(1),n=14)])
def join(os):
    V,F=[],[]
    for o in os:
        b=len(V); V+=[tuple(v.co) for v in o.data.vertices]; F+=[tuple(b+i for i in p.vertices) for p in o.data.polygons]; bpy.data.objects.remove(o)
    return new(V,F)
def fuse(os,vox=.022,it=14,keep=.35):
    # weld everything into one soft skin
    o=join(os); mod(o,'REMESH',mode='VOXEL',voxel_size=vox); mod(o,'SMOOTH',factor=.5,iterations=it); mod(o,'DECIMATE',ratio=keep); return bake(o)
def spline(p,n=60):
    p=[Vector(q) for q in p]; q=[2*p[0]-p[1]]+p+[2*p[-1]-p[-2]]; out=[]
    for k in range(n+1):
        t=k/n*(len(p)-1); i=min(int(t),len(p)-2); t-=i; a,b,c,d=q[i:i+4]
        out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    return out
def lathe(prof,n=72,m=48):
    pr=spline([(r,y,0) for r,y in prof],m); V=[(max(p.x,0)*sin(2*pi*j/n),p.y,max(p.x,0)*cos(2*pi*j/n)) for p in pr for j in range(n)]
    return new(V,[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(m) for j in range(n)])
def grid(f,nu,nv,thick=0,sub=0,offset=1):
    V=[f(2*i/nu-1,2*j/nv-1) for i in range(nu+1) for j in range(nv+1)]; w=nv+1
    o=new(V,[(i*w+j,i*w+j+1,(i+1)*w+j+1,(i+1)*w+j) for i in range(nu) for j in range(nv)])
    if thick: mod(o,'SOLIDIFY',thickness=thick,offset=0)
    if sub: mod(o,'SUBSURF',levels=sub)
    return bake(o)
def S(lon,lat,r=1): return Vector((r*sin(lon)*cos(lat),r*sin(lat),r*cos(lon)*cos(lat)))
def move(o,M): o.data.transform(M); return o
def add(item,color,o,alpha=1): ITEMS.setdefault(item,[]).append((color,alpha,o))
lerp=lambda a,b,k:a+(b-a)*k
def ease(k): k=max(0,min(1,k)); return k*k*(3-2*k)


# ---------- glasses: four frames that follow the curve of his face ----------
CX,CY=.4,.055
# heart outline: rounded tip and notch, spaced evenly by angle
_h=np.array([[16*sin(t)**3,13*cos(t)-5*cos(2*t)-2*cos(3*t)-cos(4*t)+1.6] for t in np.linspace(0,2*pi,361)[:-1]])*.0252
_d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.r_[_h,_h[:1]],axis=0),axis=1))]; _u=np.linspace(0,_d[-1],361)[:-1]; _h=np.c_[np.interp(_u,_d,np.r_[_h[:,0],_h[0,0]]),np.interp(_u,_d,np.r_[_h[:,1],_h[0,1]])]
for _ in range(260): _h=(np.roll(_h,1,0)+2*_h+np.roll(_h,-1,0))/4
def shape(kind,a,sd):
    c,s=cos(a),sin(a)
    if kind=='round': return .335*c,.335*s
    if kind=='square':
        k=(abs(c)**4.2+abs(s)**4.2)**(-1/4.2); w=.335+.012*s; return w*k*c,.285*k*s
    if kind=='cat':
        k=(abs(c)**2.5+abs(s)**2.5)**(-1/2.5); x,y=.335*k*c,.275*k*s; up=math.atan2(sin(a-.62),cos(a-.62)); q=.115*math.exp(-(up/.42)**2); return x+q*cos(.62),y+q*sin(.62)*1.1
    if kind=='heart':
        i=((pi/2-a)/(2*pi)%1)*360; j=int(i)%360; f=i-int(i); q=_h[j]*(1-f)+_h[(j+1)%360]*f; return q[0],q[1]
def edge(kind,a,sd,k=1,r=1.06):
    x,y=shape(kind,a,sd); return S(sd*(CX+x*k),CY+y*k,r)
for kind in('round','square','cat','heart'):
    n='glasses-'+kind; A=np.linspace(0,2*pi,145)[:-1]
    for sd in(-1,1):
        N,M=96,14; V=[edge(kind,2*pi*i/N,sd,j/M,1.035) for j in range(M+1) for i in range(N)]
        add(n,'lens',new(V,[(j*N+i,j*N+(i+1)%N,(j+1)*N+(i+1)%N,(j+1)*N+i) for j in range(M) for i in range(N)]),2)
    rims=[tube([edge(kind,a,sd) for a in A],.054,9,True) for sd in(-1,1)]
    y={'round':.13,'square':.12,'cat':.10,'heart':.10}[kind]
    rims.append(tube(spline([S(-.078,CY+y-.02,1.06),S(-.035,CY+y+.012,1.08),S(.035,CY+y+.012,1.08),S(.078,CY+y-.02,1.06)],20),.046,9))
    ox,oy={'round':(.30,.12),'square':(.32,.13),'cat':(.40,.22),'heart':(.34,.13)}[kind]
    for sd in(-1,1):   # end pieces where the arms fold
        p=S(sd*(CX+ox+.02),CY+oy,1.06); rims.append(ell(p,(.062,.066,.062)))
    add(n,'frame',fuse(rims,vox=.0135,it=5,keep=.4))
    for sd in(-1,1):
        L=CX+ox+.03
        add(n,'arms',tube(spline([S(sd*L,CY+oy,1.06),S(sd*(L+.35),CY+oy+.01,1.05),S(sd*1.45,CY+.13,1.05),S(sd*1.85,CY+.10,1.05),S(sd*2.05,CY-.02,1.05),S(sd*2.12,CY-.18,1.045)],50),lambda k:lerp(.043,.052,k),8))
        for q,(o,l) in enumerate(((-.12,.085),(-.035,.05))):   # two little glints
            c=(sd*CX+o-.02,CY+.09-q*.02); add(n,'shine',tube([S(c[0]-l*.55,c[1]-l,1.052),S(c[0]+l*.55,c[1]+l,1.052)],.017,5),3)

# ---------- bucket hat ----------
def ring(y,r): return [Vector((r*sin(a),y,r*cos(a))) for a in np.linspace(0,2*pi,121)[:-1]]
add('hat','hat',lathe([(.80,.83),(.862,.835),(.865,.88),(.835,1.05),(.80,1.22),(.755,1.32),(.64,1.375),(.36,1.39),(0,1.392)],96,64))
add('hat','brim',lathe([(.84,.80),(.92,.765),(1.04,.69),(1.15,.605),(1.185,.565),(1.17,.535),(1.13,.545),(1.02,.625),(.90,.70),(.80,.735),(.70,.765),(.58,.80)],96,72))
add('hat','band',lathe([(.84,.765),(.892,.77),(.898,.80),(.888,.93),(.878,.96),(.83,.965)],96,40))

# ---------- laptop on his right, screen turned to him ----------
def slab(w,hh,d,r):
    bm=bmesh.new(); vs=[]
    for cx,cy,a0 in((w-r,hh-r,0),(-(w-r),hh-r,pi/2),(-(w-r),-(hh-r),pi),(w-r,-(hh-r),1.5*pi)):
        for i in range(13): a=a0+pi/2*i/12; vs.append((cx+r*cos(a),cy+r*sin(a)))
    n=len(vs); V=[(x,y,-d) for x,y in vs]+[(x,y,d) for x,y in vs]
    o=new(V,[tuple(range(n))[::-1],tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)])
    mod(o,'BEVEL',width=d*.8,segments=5,limit_method='ANGLE',angle_limit=.9); return bake(o)
W,HH=.56,.375
place=Matrix.Translation((-1.02,-.62,.86))@Matrix.Rotation(-.72,4,'Y')
lid=place@Matrix.Rotation(.2,4,'X')@Matrix.Translation((0,HH,0)); flat_=place@Matrix.Translation((0,-.045,-HH-.02))@Matrix.Rotation(-pi/2,4,'X')
add('laptop','lid',move(slab(W,HH,.036,.085),lid))
add('laptop','base',move(slab(W,HH,.036,.085),flat_))
add('laptop','keys',move(slab(W-.07,.17,.004,.03),flat_@Matrix.Translation((0,.1,.036))))
add('laptop','keys',move(slab(.15,.085,.004,.025),flat_@Matrix.Translation((0,-.22,.036))))
add('laptop','screen',move(slab(W-.045,HH-.045,.004,.05),lid@Matrix.Translation((0,0,-.036))))
add('laptop','base',move(tube([(-.4,0,0),(0,0,0),(.4,0,0)],.045),place))
def disc(r,z,cx=0,cy=0,n=64): return new([(cx,cy,z)]+[(cx+r*cos(2*pi*i/n),cy+r*sin(2*pi*i/n),z) for i in range(n)],[(0,1+i,1+(i+1)%n) for i in range(n)])
def stroke(pts,w,z):   # flat line with round ends
    o=tube([Vector((x,y,0)) for x,y in pts],w,6); 
    for v in o.data.vertices: v.co.z=z+v.co.z*.05
    return o
L=lambda n,c,o:add('logo-'+n,c,move(o,lid))
L('wink','him',disc(.225,.040)); L('wink','himeye',disc(.052,.047,-.082,.018)); L('wink','himeye',stroke([(.082+.052*sin(t),-.002+.045*cos(t)) for t in np.linspace(-1.25,1.25,16)],.017,.048))
N=60; V=[]
for i in range(N+1):
    y=-1+2*i/N; o_=math.sqrt(max(0,1-y*y)); d=.78**2-(y-.18)**2; inn=.46-math.sqrt(d) if d>0 else 9
    V+=[(-o_,y),(max(-o_,min(o_,inn)),y)]
c,sn=cos(-.35),sin(-.35); L('moon','logo',new([((x*c-y*sn)*.17,(x*sn+y*c)*.17,.041) for x,y in V],[(2*i,2*i+1,2*i+3,2*i+2) for i in range(N)]))
L('term','logo',stroke([(-.15,.11),(-.03,0),(-.15,-.11)],.03,.042)); L('term','logo',stroke([(.03,-.12),(.09,-.12),(.15,-.12)],.03,.042))
st=[(1 if k%2==0 else .56)*.19*np.array([sin(pi*k/5),cos(pi*k/5)]) for k in range(10)]; P_=[]
for k in range(10): P_+=[tuple(st[k]*(1-t)+st[(k+1)%10]*t) for t in np.linspace(0,1,12)[:-1]]
P_=np.array(P_)
for _ in range(14): P_=(np.roll(P_,1,0)+2*P_+np.roll(P_,-1,0))/4
L('star','logo',new([(0,0,.041)]+[(x,y,.041) for x,y in P_],[(0,1+i,1+(i+1)%len(P_)) for i in range(len(P_))]))

# ---------- fat cartoon paintbrush, handle held against his side ----------
def spun(prof,**k): return lathe(prof,56,**k)
C0=S(1.13,-.36,1.07); dirn=Vector((.27,.94,.16)).normalized(); q=Vector((0,-1,0)).rotation_difference(dirn).to_matrix().to_4x4(); Bm=Matrix.Translation(C0)@q@Matrix.Scale(1.12,4)@Matrix.Translation((0,-1.17,0))
print('GRIP',[round(v,3) for v in C0])
b_=lambda c,o:add('brush',c,move(o,Bm))
b_('paint',fuse([spun([(0,-.07),(.06,-.05),(.125,.03),(.185,.14),(.215,.26),(.205,.36),(0,.375)],m=50)]+[ell((.165*cos(a),.36+dy,.165*sin(a)),(.062,.085+dy,.062)) for a,dy in((.3,.02),(1.35,.055),(2.4,.01),(3.5,.05),(4.5,.02),(5.5,.06))],vox=.016,it=10,keep=.5))
b_('hair',spun([(0,.30),(.198,.31),(.2,.40),(.186,.49),(.168,.54),(0,.55)],m=40))
b_('metal',spun([(0,.52),(.172,.525),(.184,.55),(.182,.58),(.166,.60),(.166,.63),(.18,.65),(.178,.69),(.152,.715),(0,.72)],m=80))
b_('handle',spun([(0,.69),(.126,.70),(.132,.76),(.112,.88),(.102,1.0),(.106,1.14),(.122,1.28),(.136,1.40),(.122,1.49),(.07,1.535),(0,1.545)],m=80))
out={};mx=0
for name,parts in ITEMS.items():
    L=[]
    for color,alpha,o in parts:
        me=o.data; me.calc_loop_triangles(); v=np.array([x.co[:] for x in me.vertices]); t=np.array([x.vertices[:] for x in me.loop_triangles],dtype=np.uint16); assert len(v)<65536; mx=max(mx,abs(v).max())
        L.append((color,alpha,v,t))
    # one draw per colour
    cols={}
    for c,a,v,t in L: cols.setdefault((c,a),[]).append((v,t))
    P=[]
    for (c,a),q in cols.items():
        V=np.concatenate([x[0] for x in q]); off=np.cumsum([0]+[len(x[0]) for x in q[:-1]]); T=np.concatenate([x[1].astype(int)+o for x,o in zip(q,off)]); assert len(V)<65536
        P.append(dict(c=c,a=a,v=base64.b64encode(np.round(V/2.2*32767).astype('<i2').tobytes()).decode(),i=base64.b64encode(T.astype('<u2').tobytes()).decode()))
    out[name]=P; A=np.concatenate([x[2] for x in L]); print(name,'tris',sum(len(x[3]) for x in L),'x',A[:,0].min().round(2),A[:,0].max().round(2),'top',A[:,1].max().round(2))
s='// Smooth 3D models made in Blender. Positions are 16-bit, scaled by 2.2; ball radius is 1.\nwindow.MODELS = '+json.dumps(out)+';\n'
open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','models.js'),'w').write(s); print('KB',len(s)//1024,'max',mx)

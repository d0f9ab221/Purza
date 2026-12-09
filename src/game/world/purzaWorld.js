// purzaWorld.js : Purza Point Auto Mart (double-story workshop, side showroom & counters, shelves, distant city)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function createPurzaWorld(R, scene, { stock = true, envMap: sharedEnvMap = null } = {}) {
const shelves = [];
const PI=Math.PI;
R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.08;R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap;R.shadowMap.autoUpdate=false;
R.outputColorSpace=THREE.SRGBColorSpace;
let envMap=sharedEnvMap;
if(!envMap){const es=new THREE.Scene();es.background=new THREE.Color(0x6d747c);
for(const[w,h,d,x,y,z,v]of[[8,.2,2,0,6,2,7],[8,.2,2,0,6,-4,5],[.2,3,7,-8,2,0,2.5],[.2,3,7,8,2,0,1.8],[9,3,.2,0,2,8,3],[20,.2,20,0,-4,0,.2]]){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({color:new THREE.Color(v,v,v)}));m.position.set(x,y,z);es.add(m)}
const pm=new THREE.PMREMGenerator(R);envMap=pm.fromScene(es,.03).texture;pm.dispose();}
const hemi=new THREE.HemisphereLight(0xeef5ff,0x6b6258,.68*PI);scene.add(hemi);const sun=new THREE.DirectionalLight(0xfff0d8,1.08*PI);sun.position.set(14,42,22);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-20,right:20,top:28,bottom:-22,near:6,far:76});sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;scene.add(sun);

/* instanced boxes and cylinders: one draw call per material */
const mats={},batches={},solids=[];
function M(c,o={}){const k=c+JSON.stringify(o);return mats[k]||(mats[k]=o.glow?new THREE.MeshBasicMaterial({color:c}):new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.7,metalness:.05,envMap,envMapIntensity:(o.metalness||0)>.2?.9:.2},o)))}
function tex(base,noise,n,fn){const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');g.fillStyle=base;g.fillRect(0,0,512,512);let q=7;const rnd=()=>(q=(q*16807)%2147483647)/2147483647;for(let i=0;i<n;i++){g.fillStyle=`rgba(${noise},${rnd()*.13})`;const r=1+rnd()*rnd()*14;g.beginPath();g.arc(rnd()*512,rnd()*512,r,0,7);g.fill()}fn&&fn(g);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=R.capabilities.getMaxAnisotropy();return t}
function slab(t,w,d,x,y,z,rx,ry,o){const k=t.clone();k.needsUpdate=true;k.repeat.set(rx,ry);const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshStandardMaterial(Object.assign({map:k,envMap,envMapIntensity:.25},o)));m.rotation.x=-Math.PI/2;m.position.set(x,y,z);m.receiveShadow=true;scene.add(m);return m}
const CONC=tex('#a3a5a6','60,60,60',700,g=>{g.strokeStyle='#70747788';g.lineWidth=3;g.strokeRect(0,0,512,512)});
const ASPH=tex('#46494c','0,0,0',3500),GRASS=tex('#667a46','20,50,10',5000);
const PAVE=tex('#b6b0a4','70,60,50',1500,g=>{g.strokeStyle='#807a70';g.lineWidth=4;for(let i=0;i<=512;i+=128){g.strokeRect(i,0,128,512);g.strokeRect(0,i,512,128)}});
const BRICK=tex('#9a9a9a','0,0,0',900,g=>{for(let x=0;x<512;x+=64){g.fillStyle='#ffffff22';g.fillRect(x,0,28,512);g.fillStyle='#00000030';g.fillRect(x+56,0,8,512)}});
const GEO={b:new THREE.BoxGeometry(1,1,1),c:new THREE.CylinderGeometry(.5,.5,1,18),t:new THREE.TorusGeometry(.35,.15,10,20),s:new THREE.SphereGeometry(.5,12,10)};
function put(g,mat,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){const k=g+mat.uuid;(batches[k]||(batches[k]={g,mat,list:[]})).list.push([x,y,z,sx,sy,sz,rx,ry,rz])}
const B=(c,w,h,d,x,y,z,o,ry)=>put('b',M(c,o),x,y,z,w,h,d,0,ry||0,0);
const C=(c,d,h,x,y,z,o,rx,rz)=>put('c',M(c,o),x,y,z,d,h,d,rx||0,0,rz||0);
const solid=(x,z,w,d,minY=-1,maxY=12)=>solids.push([x-w/2,x+w/2,z-d/2,z+d/2,minY,maxY]);
const solidRect=(minX,maxX,minZ,maxZ,minY=-1,maxY=12)=>solids.push([minX,maxX,minZ,maxZ,minY,maxY]);
const wallB=(c,w,h,d,x,y,z,minY=-1,maxY=12)=>{B(c,w,h,d,x,y,z);solid(x,z,w,d,minY,maxY)};
function flush(){const m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),p=new THREE.Vector3(),s=new THREE.Vector3();for(const k in batches){const b=batches[k],im=new THREE.InstancedMesh(GEO[b.g],b.mat,b.list.length);b.list.forEach((a,i)=>{m.compose(p.set(a[0],a[1],a[2]),q.setFromEuler(e.set(a[6],a[7],a[8])),s.set(a[3],a[4],a[5]));im.setMatrixAt(i,m)});im.computeBoundingBox();im.computeBoundingSphere();const solidM=!b.mat.transparent&&!b.mat.isMeshBasicMaterial;im.receiveShadow=solidM;im.castShadow=solidM&&!b.list.every(a=>a[1]>8.5);scene.add(im)}}
function sign(text,w,h,x,y,z,ry=0,bg='#15181c',fg='#ffa000'){const c=document.createElement('canvas');c.width=1024;c.height=Math.max(64,Math.round(1024*h/w));const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';let s=c.height*.62;do{g.font='bold '+s+'px sans-serif';s-=3}while(g.measureText(text).width>c.width*.92);g.fillText(text,512,c.height/2);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:t}));m.position.set(x,y,z);m.rotation.y=ry;scene.add(m)}
const DARK=0x2b3036,ORG=0xf28c00,BLK=0x111316,STEEL=0x9aa3ab,LIGHT=0xcfd2d4,BLUE=0x24547e,YEL=0xf2c200;
const GL={transparent:true,opacity:.22,roughness:.05,metalness:.5,depthWrite:false},MET={metalness:.55,roughness:.4},GLOW={glow:1};

/* ground, road, parking. Building x -15..15, z -20..20, front at +z */
slab(GRASS,960,960,0,-.08,0,180,180);slab(ASPH,56,22,0,-.03,31,14,6);slab(ASPH,860,10,0,-.01,48,215,3,{color:0x999999});
slab(ASPH,860,12,0,-.02,165,215,3,{color:0x8e9298});slab(ASPH,860,12,0,-.02,-125,215,3,{color:0x8e9298});
slab(ASPH,12,760,-135,-.02,10,3,190,{color:0x8e9298});slab(ASPH,12,760,135,-.02,10,3,190,{color:0x8e9298});
for(let x=-216;x<220;x+=6)B(0xf4f4f4,2.6,.02,.18,x,.012,48);
slab(PAVE,34,3.4,0,.028,21.4,17,1.7);
for(const s of[-1,1])for(let i=0;i<=4;i++)B(0xf4f4f4,.12,.02,5.2,s*(4+i*3.4),.006,28);
/* TAM 80 Delivery Truck Loading Bay Markings (outside East Service Bay) */
for(const dx of[-1.95,1.95])B(0xf59e0b,.16,.024,7.4,14.5+dx,.01,30.5);
for(const dz of[-3.7,3.7])B(0xf59e0b,4.06,.024,.16,14.5,.01,30.5+dz);
sign('TAM-80 LOADING DOCK',3.8,.52,14.5,3.75,20.22,0,'#0f172a','#fbbf24');

const carGeo={};
function mergeByMaterial(root,cast=true){root.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(root.matrixWorld).invert(),by=new Map();root.traverse(o=>{if(!o.isMesh)return;const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));if(!by.has(o.material))by.set(o.material,[]);by.get(o.material).push(g)});root.clear();for(const[mat,list]of by){const k=new THREE.Mesh(mergeGeometries(list),mat);k.castShadow=cast;k.receiveShadow=true;root.add(k)}return root}
function cg(){if(carGeo.body)return carGeo;
 const ex=(sh,w,bev)=>{const g=new THREE.ExtrudeGeometry(sh,{depth:w-2*bev,bevelEnabled:true,bevelSize:bev,bevelThickness:bev,bevelSegments:5,curveSegments:24});g.translate(0,0,-(w-2*bev)/2);g.rotateY(-PI/2);return g};
 let p=new THREE.Shape();p.moveTo(-2.05,.45);p.lineTo(-1.82,.38);p.absarc(-1.35,.4,.47,PI,0,true);p.lineTo(.88,.4);p.absarc(1.35,.4,.47,PI,0,true);p.lineTo(2.08,.43);p.quadraticCurveTo(2.18,.6,2.04,.76);p.quadraticCurveTo(1.55,.95,.82,1.0);p.lineTo(-1.35,1.04);p.quadraticCurveTo(-2.02,1.03,-2.1,.82);p.closePath();carGeo.body=ex(p,1.82,.09);
 p=new THREE.Shape();p.moveTo(-1.45,1.0);p.quadraticCurveTo(-.95,1.52,-.55,1.55);p.quadraticCurveTo(-.1,1.6,.22,1.5);p.lineTo(.95,1.0);p.closePath();carGeo.glass=ex(p,1.56,.06);
 p=new THREE.Shape();p.moveTo(-.78,1.52);p.quadraticCurveTo(-.25,1.66,.2,1.52);p.quadraticCurveTo(-.25,1.57,-.78,1.52);carGeo.top=ex(p,1.52,.04);
 return carGeo}
function car(x,z,col,ry,baseY=0,minY=-1,maxY=3.8){const G=cg(),o=new THREE.Group();o.position.set(x,baseY,z);o.rotation.y=ry;scene.add(o);
 const paint=new THREE.MeshPhysicalMaterial({color:col,metalness:.55,roughness:.32,clearcoat:1,clearcoatRoughness:.08,envMap,envMapIntensity:1});
 const add=(g,m,px=0,py=0,pz=0,rx=0,ry2=0,rz=0)=>{const k=new THREE.Mesh(g,m);k.position.set(px,py,pz);k.rotation.set(rx,ry2,rz);k.castShadow=k.receiveShadow=true;o.add(k);return k};
 add(G.body,paint);add(G.glass,M(0x0d1a24,{metalness:.9,roughness:.06}));add(G.top,paint,0,.02,0);
 const bx=(c,w,h,d,px,py,pz,op)=>add(new THREE.BoxGeometry(w,h,d),M(c,op),px,py,pz);
 for(const sx of[-1,1]){bx(BLK,.05,.52,.07,sx*.79,1.28,-.28);bx(col,.2,.13,.12,sx*1.02,1.13,.68,MET);bx(STEEL,.03,.04,.22,sx*.93,.9,-.15,MET);bx(STEEL,.03,.04,.22,sx*.93,.9,-.95,MET);bx(BLK,.02,.5,.015,sx*.916,.72,-.55);bx(BLK,.02,.5,.015,sx*.916,.72,.55);bx(BLK,.1,.12,1.75,sx*.86,.4,0);
  bx(0xfff6d0,.42,.13,.06,sx*.57,.74,2.14,GLOW);bx(0xc0101a,.46,.13,.06,sx*.57,.86,-2.16,GLOW)}
 bx(BLK,.8,.2,.06,0,.6,2.2);for(let i=0;i<4;i++)bx(STEEL,.74,.012,.02,0,.54+i*.04,2.235,MET);bx(BLK,1.7,.17,.14,0,.43,2.1);bx(BLK,1.7,.2,.14,0,.45,-2.1);bx(0xf2f2f2,.46,.12,.02,0,.44,2.18);bx(0xf2f2f2,.46,.12,.02,0,.68,-2.21);
 for(const sx of[-1,1])for(const sz of[-1.35,1.35]){const w=new THREE.Group();w.position.set(sx*.84,.4,sz);o.add(w);
  const put2=(g,m,px=0,py=0,pz=0,rx=0,ry2=0,rz=0)=>{const k=new THREE.Mesh(g,m);k.position.set(px,py,pz);k.rotation.set(rx,ry2,rz);k.castShadow=true;w.add(k)};
  put2(new THREE.TorusGeometry(.29,.11,14,32),M(0x141414,{roughness:.9}),0,0,0,0,PI/2);put2(new THREE.CylinderGeometry(.24,.24,.12,28),M(0x2a2e33,MET),0,0,0,0,0,PI/2);put2(new THREE.TorusGeometry(.225,.022,10,32),M(0xd8dde2,{metalness:.9,roughness:.2}),sx*.08,0,0,0,PI/2);
  for(let i=0;i<6;i++){const an=i/6*PI*2;put2(new THREE.BoxGeometry(.04,.21,.045),M(0xd8dde2,{metalness:.9,roughness:.2}),sx*.08,Math.cos(an)*.11,Math.sin(an)*.11,an)}
  put2(new THREE.CylinderGeometry(.06,.06,.2,16),M(0xd8dde2,{metalness:.9,roughness:.2}),sx*.02,0,0,0,0,PI/2)}
 mergeByMaterial(o);const t=Math.abs(Math.sin(ry))>.7;solid(x,z,t?4.4:2.1,t?2.1:4.4,minY,maxY)}
car(-12.5,28,0x1f5fae,0);car(-5.7,28,0xdddddd,0);car(9.1,28,0x222222,0);

/* trees, lamps */
for(const x of[-23,23])for(const z of[22,30,38]){C(0x6b4a2f,.35,2,x,1,z);put('s',M(0x3f7a35),x,2.7,z,2.2,2.2,2.2);solid(x,z,.5,.5,-1,6)}
for(const x of[-18,18]){C(DARK,.18,5,x,2.5,39);B(0xfff2c0,.9,.15,.35,x,5.05,39,GLOW);solid(x,39,.3,.3,-1,6)}

/* DOUBLE-STORY SHELL: walls 10m tall. Ground glass + door (x -3..3) + service bays, 2F panoramic front facade */
wallB(DARK,.3,10,40,-15,5,0);wallB(DARK,.3,10,40,15,5,0);wallB(DARK,30.3,10,.3,0,5,-20);
for(const x of[-14.88,14.88])B(LIGHT,.12,9.6,39.6,x,4.8,0);B(LIGHT,29.6,9.6,.12,0,4.8,-19.8);
for(const x of[-14.74,14.74]){B(ORG,.08,.35,39.6,x,4.2,0);B(ORG,.08,.3,39.6,x,8.75,0)}
B(ORG,29.6,.35,.08,0,4.2,-19.68);B(ORG,29.6,.3,.08,0,8.75,-19.68);
/* front facade: lower spandrel + 2F glass + upper header */
B(DARK,30.3,1.5,.35,0,4.4,20);B(ORG,30.4,.28,.42,0,3.75,20);
B(DARK,30.3,1.6,.35,0,9.25,20);B(ORG,30.4,.22,.42,0,8.42,20);
B(0xbfe4ff,29.5,3.2,.06,0,6.75,20,GL);
for(let x=-14.8;x<=14.8;x+=3.7)B(BLK,.16,3.4,.24,x,6.75,20);
/* ground glass front left */
solid(-9,20,12,.3,-1,12);B(0xbfe4ff,12,3.4,.06,-9,1.8,20,GL);for(let x=-15;x<=-3;x+=2.4)B(BLK,.14,3.6,.2,x,1.8,20);for(const y of[.1,3.55])B(BLK,12,.16,.22,-9,y,20);
for(const x of[-3,3])wallB(BLK,.28,3.6,.4,x,1.8,20);
for(const s of[-1,1]){B(0xbfe4ff,1.6,3.2,.05,s*3.6,1.7,20.25,GL);B(BLK,.08,3.2,.1,s*2.85,1.7,20.28)}
/* right front: pillar + 2 shutters, one open */
for(const x of[3.6,9.2,14.7])wallB(DARK,x==3.6?1:.8,3.6,.35,x,1.8,20);
for(let i=0;i<12;i++)B(i%2?0x8d959c:0x7b838a,4.6,.29,.1,11.95,.18+i*.3,20,MET);solid(11.95,20,4.7,.3,-1,4);
B(0x7b838a,4.7,.5,.5,6.45,3.5,19.9,MET);
sign('PURZA POINT AUTO MART',18,1.35,-1,9.25,20.22);
sign('CAR SPARE PARTS • WORKSHOP',10,.52,-8.5,3.75,20.25,0,'#f28c00','#14100a');
sign('SERVICE BAY 1F',3.6,.45,11.95,4.28,20.22);
sign('2F DYNO & TUNING LAB',5.2,.48,9.2,4.85,20.22,0,'#15181c','#38bdf8');
sign('ENTRANCE',3,.45,0,3.3,20.28);

/* floor + raised 10m roof + trusses */
slab(CONC,29.8,40.2,0,.008,0,7.4,10.05,{roughness:.28,metalness:.18,envMapIntensity:.45});
const roof=new THREE.Mesh(new THREE.BoxGeometry(30.4,.24,40.3),M(0x50565d));roof.position.set(0,10.12,0);scene.add(roof);
/* outer cladding 10m */
for(const[x,z,ry,w]of[[-15.17,0,-PI/2,40],[15.17,0,PI/2,40],[0,-20.17,PI,30]]){const k=BRICK.clone();k.needsUpdate=true;k.repeat.set(w/3,3.3);const m=new THREE.Mesh(new THREE.PlaneGeometry(w,10),new THREE.MeshStandardMaterial({map:k,color:0x59626c,metalness:.3,roughness:.6}));m.position.set(x,5,z);m.rotation.y=ry;scene.add(m)}
for(let z=-16;z<=16;z+=8){B(0x3a4046,29.6,.24,.2,0,9.72,z,MET);for(const x of[-10,-3.5,3.5,10])B(0xffffff,2.2,.07,.45,x,9.52,z+3,GLOW)}

/* section boards on hanging rods (clean back plate so zero Z-fight) */
function board(t,x,y,z,w=3){B(0x111316,w,.56,.05,x,y,z);sign(t,w-.04,.52,x,y,z+.032);sign(t,w-.04,.52,x,y,z-.032,PI);for(const s of[-w/2+.2,w/2-.2])C(STEEL,.04,9.8-y,x+s,(9.8+y)/2,z)}

/* BILLING COUNTERS RELOCATED TO WEST WALL (x = -13.35, facing East +X, out of center walkway!) */
const COUNTER_POS=[[-13.35,17.4],[-13.35,14.9],[-13.35,12.4]];
COUNTER_POS.forEach(([cx,cz],i)=>{
 B(0x31363c,.9,1,2.2,cx,.5,cz);
 B(ORG,.92,.12,2.24,cx,.78,cz);
 B(0x15181b,1.05,.08,2.35,cx,1.04,cz);
 solid(cx,cz,1.05,2.35,-1,3.9);
 B(0x30363c,.35,.15,.4,cx+.12,1.15,cz+.62);
 sign('COUNTER '+(i+1),1.3,.28,cx+.47,.45,cz,PI/2);
});

/* WAITING LOUNGE tucked near front-left glass window (clear of West counters & center path) */
B(0x7a2e22,3.1,.45,.82,-8.2,.35,19.05);B(0x7a2e22,3.1,.7,.2,-8.2,.9,19.44);solid(-8.2,19.1,3.1,1.05,-1,3.9);
B(0x5c3b22,1.3,.4,.62,-8.2,.22,18.05);solid(-8.2,18.05,1.3,.65,-1,3.9);
C(0x3aa0e0,.4,.55,-5.6,1.35,19.1,GL);B(0xeeeeee,.5,1.05,.5,-5.6,.52,19.1);solid(-5.6,19.1,.5,.5,-1,3.9);

/* SPINNING SHOWROOM TURNTABLES: BOTH ON LEFT/WEST SHOWCASE SIDE (center boulevard 100% open!) */
const showroomSpots=[
 {x:-7.0,y:.16,z:6.6,ry:PI/2+.35,speed:.38},
 {x:-7.0,y:.16,z:12.6,ry:PI/2-.35,speed:-.34}
];
const turntables=[];
const plateDeckGeo=new THREE.CylinderGeometry(2.68,2.72,.16,48);
const plateTrimGeo=new THREE.RingGeometry(2.42,2.50,48);
plateTrimGeo.rotateX(-PI/2);
const plateTickGeo=new THREE.BoxGeometry(.07,.014,.22);
const plateSpokeGeo=new THREE.BoxGeometry(.05,.006,4.75);
const plateDeckMat=M(0x1b1e22,{metalness:.65,roughness:.35});
const plateSpokeMat=M(0x313842,{metalness:.6,roughness:.4});
const plateTickMat=M(0xd9dee3,{metalness:.75,roughness:.28});
const plateRingMat=M(ORG,GLOW);
for(const sp of showroomSpots){
 C(ORG,5.58,.08,sp.x,.042,sp.z,GLOW);
 const tt=new THREE.Group();
 tt.position.set(sp.x,0,sp.z);
 const deck=new THREE.Mesh(plateDeckGeo,plateDeckMat);
 deck.position.y=.08;
 deck.receiveShadow=true;
 tt.add(deck);
 const ring=new THREE.Mesh(plateTrimGeo,plateRingMat);
 ring.position.y=.166;
 tt.add(ring);
 for(let i=0;i<2;i++){const spk=new THREE.Mesh(plateSpokeGeo,plateSpokeMat);spk.position.y=.164;spk.rotation.y=i*PI/2;spk.receiveShadow=true;tt.add(spk)}
 for(let i=0;i<12;i++){const a=i/12*PI*2,tk=new THREE.Mesh(plateTickGeo,plateTickMat);tk.position.set(Math.sin(a)*2.55,.169,Math.cos(a)*2.55);tk.rotation.y=a;tt.add(tk)}
 mergeByMaterial(tt,false);
 scene.add(tt);
 turntables.push({group:tt,spot:sp});
 solid(sp.x,sp.z,5.4,5.4,-1,3.9);
}

/* shelf aisles: 8 rows, left-middle */
const SEC=['WHEELS','ENGINE','ELECTRICAL','BRAKES','SUSPENSION','FILTERS','BODY PARTS','INTERIOR'];
SEC.forEach((n,i)=>{const col=i%4,row=i/4|0,x=-12.6+col*3.9,z=-1.5-row*8,len=6;
 for(const dz of[-len/2,0,len/2])for(const dx of[-.45,.45])B(BLUE,.09,2.6,.09,x+dx,1.3,z+dz,MET);
 for(const y of[.25,1,1.75,2.5])B(0x7c858d,1,.06,len+.1,x,y,z,MET);B(ORG,.06,.12,len,x+.52,2.5,z);B(ORG,.06,.12,len,x-.52,2.5,z);
 solid(x,z,1.1,len+.2,-1,3.9);board(n,x,3.4,z+len/2,2.7)});

/* STOCK STORE ROOM (Adjacent to 1F Workshop & Manager Office, z ∈ [-19.8, -14.8]) */
slab(CONC,22.4,5.4,-3.6,.016,-17.3,5.5,1.4,{color:0x64748b,roughness:.45});
B(YEL,4.2,.022,.14,.2,.026,-14.85);
/* Store Room Glass + Steel Front Partition at z = -14.8 with wide central archway x ∈ [-2.0, 2.4] */
wallB(DARK,12.8,1.05,.24,-8.4,.525,-14.8,-1,4.35);
B(0xbfe4ff,12.6,1.95,.05,-8.4,2.0,-14.8,GL);
B(DARK,12.8,.25,.24,-8.4,3.1,-14.8);
wallB(DARK,5.6,1.05,.24,5.2,.525,-14.8,-1,4.35);
B(0xbfe4ff,5.4,1.95,.05,5.2,2.0,-14.8,GL);
B(DARK,5.6,.25,.24,5.2,3.1,-14.8);
B(ORG,4.6,.35,.28,.2,3.25,-14.8);
sign('STORE ROOM • RESERVE STOCK',5.6,.68,.2,3.85,-14.66,0,'#0f172a','#fbbf24');
sign('STORE RACKS • PICK & PLACE',5.4,.62,-6.8,3.6,-19.62,0,'#0f172a','#38bdf8');
/* 4 Industrial Steel Store Stock Racks (16 real interactive box slots managed by PurzaEngine) */
const storeRacks=[];
for(let r=0;r<4;r++){
 const rx=-12.6+r*3.8,rz=-18.65;
 for(const dx of[-1.7,1.7])for(const dz of[-.55,.55])B(ORG,.11,3.2,.11,rx+dx,1.6,rz+dz,MET);
 for(const sy of[.24,1.42,2.62])B(BLUE,3.5,.08,1.18,rx,sy,rz,MET);
 solid(rx,rz,3.6,1.25,-1,4.4);
 storeRacks.push({x:rx,z:rz,tiers:[.28,1.46],slotsX:[-.86,.86]});
}
/* Store Room Order Staging Bench beside Workshop */
B(0x475569,2.1,.1,1.05,5.3,.92,-17.2,MET);
for(const dx of[-.9,.9])B(BLK,.12,.9,.9,5.3+dx,.45,-17.2);
solid(5.3,-17.2,2.2,1.15,-1,4.2);
sign('PACKING & DISPATCH',2.4,.36,5.3,2.05,-17.95,0,'#0f172a','#34d399');

/* 1F manager office, back right (beneath 2F slab at y=4.35) */
wallB(LIGHT,.2,3.2,5,8,1.6,-17.4,-1,4.35);B(0xbfe4ff,4.4,2,.05,12.4,2,-15,GL);B(DARK,4.4,1,.2,12.4,.5,-15);solid(12.4,-15,4.4,.2,-1,4.35);B(DARK,6.9,.2,.25,11.45,3.2,-15);
B(0x6b4425,2.2,.1,1,12,.9,-18);for(const x of[11,13])B(BLK,.1,.9,.8,x,.45,-18);solid(12,-18,2.2,1,-1,3.9);sign('MANAGER OFFICE 1F',3.6,.45,11.5,3.55,-14.88);

/* 1F WORKSHOP: right side x 5.2..14.8, four bays (floor-aware colliders maxY=3.9 so 2F above stays clear) */
slab(CONC,10.2,31,9.8,.018,4,3,9,{color:0x7d8287,roughness:.5});
for(let i=0;i<26;i++)B(i%2?YEL:BLK,.18,.02,1,5.35,.035,-11+i);
for(let i=0;i<4;i++){const z=14-i*7.4;for(const dz of[-3.4,3.4])B(YEL,7,.02,.12,9.8,.04,z+dz);sign('BAY '+(i+1),1.6,.5,14.7,3.2,z,-PI/2);
 if(i%2===1){for(const dz of[-1.55,1.55]){B(0xc62828,.35,3.4,.3,9.8,1.7,z+dz,MET);solid(9.8,z+dz,.4,.4,-1,3.9)}for(const dz of[-.8,.8])B(0xc62828,3.2,.14,.28,9.8,1.45,z+dz,MET);B(0xc62828,.3,.2,3.4,9.8,3.45,z,MET);car(9.8,z,i===1?0x2e7d32:0x5e35b1,PI/2,0,-1,3.8);
  } else {B(BLK,3.6,.06,.5,9.8,.05,z-.8);B(BLK,3.6,.06,.5,9.8,.05,z+.8)}
 /* bench + tool wall */
 B(0x6b4425,.9,.1,2.6,14.2,.95,z-1.2);for(const dz of[-2.3,-.1])B(BLK,.75,.95,.1,14.2,.47,z+dz);solid(14.2,z-1.2,.95,2.7,-1,3.9);B(0x20252a,.08,1.4,2.6,14.7,2.05,z-1.2);
 for(let k=0;k<9;k++)B(k%3?STEEL:0xd32f2f,.06,.3+(k%3)*.22,.09,14.62,2.1,z-2.3+k*.27,MET);
 B(0xc62828,.7,.9,1,14.3,.55,z+1.4,MET);for(let k=0;k<4;k++)B(STEEL,.02,.05,.85,13.93,.3+k*.2,z+1.4,MET);solid(14.3,z+1.4,.75,1,-1,3.9);
 for(let k=0;k<4;k++)put('t',M(BLK),14.1,.14+k*.24,z+2.9,1,1,1.6,PI/2)}
for(const[x,z]of[[5.6,-12],[6.4,-12.2],[5.9,-12.9]]){C(0x1565c0,.7,1,x,.5,z,MET);solid(x,z,.7,.7,-1,3.9)}
C(0xd32f2f,.8,1.7,13.8,.6,-13,MET,0,PI/2);B(BLK,.7,.5,.4,13.8,1.2,-13);solid(13.8,-13,1.8,.9,-1,3.9);
board('WORKSHOP 1F',9.8,3.85,17.5,4.2);

/* =====================================================================
   SECOND STORY WORKSHOP & DYNO DECK (y = 4.65m, clean structural steel)
   ===================================================================== */
const F2_Y=4.65;
/* Main 2F structural slab: x ∈ [3.6, 14.85], z ∈ [-19.8, 16.0] */
B(0x3a4046,11.25,.30,35.8,9.225,F2_Y-.15,-1.9,MET);
B(ORG,.12,.32,35.8,3.62,F2_Y-.15,-1.9);
B(ORG,11.28,.32,.12,9.24,F2_Y-.15,15.96);
slab(CONC,11.0,35.4,9.25,F2_Y+.012,-1.9,3,9,{color:0x8c9298,roughness:.42});

/* Structural steel support columns along 2F edge (middle post placed at x=3.52, z=2.6 clear of stair entry) */
for(const[cx,cz]of[[3.85,15.8],[3.85,9.8],[3.52,2.6],[3.85,-5.8],[3.85,-13.5]]){
 B(DARK,.34,4.5,.34,cx,2.25,cz,MET);
 B(DARK,.34,1.15,.34,cx,F2_Y+.58,cz,MET);
 solid(cx,cz,.38,.38,-1,12);
}

/* Under-stairs ground clearance collider for back half of stairs (safe margin below stair treads) */
solidRect(3.6,5.20,-5.6,-2.4,-1,2.0);

/* Staircase: climbs North along x ∈ [3.62, 5.18] from z = 2.5 (y = 0) to z = -5.5 (y = 4.65) */
const STEPS=18,ST_X=4.40,ST_W=1.56,ST_Z0=2.5,ST_Z1=-5.5;
const ST_DZ=(ST_Z1-ST_Z0)/STEPS,ST_DY=F2_Y/STEPS;
for(let i=0;i<STEPS;i++){
 const sz=ST_Z0+(i+.5)*ST_DZ;
 const sy=(i+.5)*ST_DY;
 B(0x2d333b,ST_W,.12,Math.abs(ST_DZ)+.06,ST_X,sy,sz,MET);
 B(YEL,ST_W,.025,.06,ST_X,sy+.065,sz+Math.abs(ST_DZ)*.38);
}
/* Angled stair stringers + smooth safety handrails */
const stairLen=Math.hypot(ST_Z1-ST_Z0,F2_Y);
const stairPitch=Math.atan2(F2_Y,ST_Z0-ST_Z1);
for(const rx of[3.62,5.18]){
 put('b',M(DARK,MET),rx,F2_Y/2-.18,(ST_Z0+ST_Z1)/2,.08,.22,stairLen,stairPitch,0,0);
 put('b',M(ORG,MET),rx,F2_Y/2+.92,(ST_Z0+ST_Z1)/2,.06,.06,stairLen,stairPitch,0,0);
 for(let p=0;p<=4;p++){const t=p/4;B(DARK,.05,.95,.05,rx,t*F2_Y+.47,ST_Z0+t*(ST_Z1-ST_Z0),MET)}
}
/* Stair side rail colliders so player walks straight up cleanly without falling off side */
solidRect(3.50,3.64,-5.6,2.35,-1,7.5);
solidRect(5.16,5.30,-5.6,2.35,0.5,7.5);

/* 2F Tempered Glass Balcony Railings (opening ONLY at stair top z = -5.5, x ∈ [3.62, 5.18]) */
function addRail2F(x1,x2,z1,z2){
 const cx=(x1+x2)/2,cz=(z1+z2)/2,wx=Math.abs(x2-x1),wz=Math.abs(z2-z1);
 const isZ=wz>wx;
 B(0xbfe4ff,isZ?.04:wx,.92,isZ?wz:.04,cx,F2_Y+.52,cz,GL);
 B(STEEL,isZ?.07:wx,.06,isZ?wz:.07,cx,F2_Y+1.02,cz,MET);
 B(DARK,isZ?.08:wx,.12,isZ?wz:.08,cx,F2_Y+.06,cz,MET);
 solidRect(Math.min(x1,x2)-.08,Math.max(x1,x2)+.08,Math.min(z1,z2)-.08,Math.max(z1,z2)+.08,F2_Y-.2,10);
}
addRail2F(3.68,3.68,2.6,15.95);     /* 2F West edge South of stairs */
addRail2F(3.68,3.68,-19.6,-5.5);    /* 2F West edge North of stairs */
addRail2F(3.68,14.85,15.92,15.92);  /* 2F South overlook balcony */
addRail2F(5.20,5.20,-5.45,2.6);     /* 2F East guard along stair cutout */
addRail2F(3.68,5.22,2.6,2.6);       /* 2F South guard behind stair cutout */

/* 2F Ceiling & Workshop Lighting */
for(const z of[-14,-4,6,13])B(0xffffff,3.4,.07,.45,9.5,9.5,z,GLOW);

/* 2F ZONE 1: DYNO & TUNING BAY (x = 9.8, z = 6.2) */
B(BLK,4.6,.06,2.5,9.8,F2_Y+.04,6.2);
for(const dz of[-2.5,2.5])B(YEL,6.8,.02,.14,9.8,F2_Y+.03,6.2+dz);
car(9.8,6.2,0xd97706,PI/2,F2_Y+.07,F2_Y-.2,9.2);
sign('2F DYNO ROLLER BAY',3.4,.45,14.7,F2_Y+3.1,6.2,-PI/2);

/* 2F Tool Benches, Diagnostic Terminal & Pegboard (East Wall, y = F2_Y) */
for(const bz of[6.2,-1.6]){
 B(0x6b4425,.9,.1,2.6,14.2,F2_Y+.95,bz);
 for(const dz of[-1.1,1.1])B(BLK,.75,.95,.1,14.2,F2_Y+.47,bz+dz);
 solid(14.2,bz,.95,2.7,F2_Y-.2,9.2);
 B(0x20252a,.08,1.4,2.6,14.7,F2_Y+2.05,bz);
 for(let k=0;k<8;k++)B(k%2?STEEL:0xd32f2f,.06,.32+(k%3)*.2,.09,14.62,F2_Y+2.1,bz-1.05+k*.29,MET);
 B(0xc62828,.75,.9,1,14.25,F2_Y+.55,bz+2.1,MET);
 for(let k=0;k<4;k++)B(STEEL,.02,.05,.85,13.86,F2_Y+.3+k*.2,bz+2.1,MET);
 solid(14.25,bz+2.1,.8,1.05,F2_Y-.2,9.2);
}
/* 2F Racing Tyres & Engine Hoist Stack */
for(let k=0;k<4;k++)put('t',M(BLK),14.0,F2_Y+.16+k*.24,1.2,1,1,1.6,PI/2);
solid(14.0,1.2,1.1,1.1,F2_Y-.2,9.2);
C(0xd32f2f,.65,1.8,7.4,F2_Y+.9,-1.6,MET);B(0xd32f2f,1.6,.18,.18,8.0,F2_Y+1.75,-1.6,MET);solid(7.6,-1.6,1.8,.8,F2_Y-.2,9.2);

/* 2F ZONE 2: VIP OVERLOOK LOUNGE (z = 13.6) */
B(0x1e293b,2.8,.45,.85,11.6,F2_Y+.32,13.8);B(0x1e293b,2.8,.68,.2,11.6,F2_Y+.82,14.15);solid(11.6,13.8,2.8,1.0,F2_Y-.2,9.2);
B(0x5c3b22,1.3,.38,.7,11.6,F2_Y+.22,12.4);solid(11.6,12.4,1.3,.7,F2_Y-.2,9.2);
sign('2F VIP LOUNGE & OVERLOOK',4.2,.44,10.5,F2_Y+3.1,15.75,PI);

/* 2F ZONE 3: TUNING LAB & UPPER OFFICE (z = -16.8, PC mounted by PurzaEngine at upperComputer) */
B(LIGHT,.2,3.4,5.4,8.2,F2_Y+1.7,-17.1);solid(8.2,-17.1,.25,5.4,F2_Y-.2,9.5);
B(0xbfe4ff,4.4,2.1,.05,12.4,F2_Y+2.05,-14.3,GL);B(DARK,4.4,1,.2,12.4,F2_Y+.5,-14.3);solid(12.4,-14.3,4.4,.25,F2_Y-.2,9.5);
B(DARK,6.7,.22,.25,11.45,F2_Y+3.3,-14.3);
B(0x6b4425,2.2,.1,1,12.2,F2_Y+.9,-17.6);for(const x of[11.2,13.2])B(BLK,.1,.9,.8,x,F2_Y+.45,-17.6);solid(12.2,-17.6,2.2,1,F2_Y-.2,9.2);
sign('2F TUNING & PC LAB',4.0,.46,11.8,F2_Y+3.65,-14.18);

const upperDecks=[{minX:3.6,maxX:14.85,minZ:-19.8,maxZ:16.0,y:F2_Y}];
const stairs=[{minX:3.60,maxX:5.20,startZ:ST_Z0,endZ:ST_Z1,startY:0,endY:F2_Y}];

const P=[
['tyre','Tyre',9000,11500,0x222222],['rim','Alloy Rim',7500,9800,0xc9d1d6],['battery','Battery 12V',11000,13500,0x1f4fa8],['brake','Brake Disc',3200,4300,0x8d9499],
['plug','Spark Plug',450,700,0xeeeeee],['ofilter','Oil Filter',600,900,0xe06a12],['afilter','Air Filter',900,1300,0xb32d25],['light','Headlight',5500,7200,0xdfeeff],
['silencer','Silencer',6500,8400,0x777d82],['shock','Shock Absorber',4200,5600,0xd8a300],['radiator','Radiator',8500,10800,0x39434b],['wheel','Steering Wheel',4800,6400,0x2b2420]
].map(a=>({id:a[0],name:a[1],cost:a[2],mrp:a[3],col:a[4]}));
const byId=Object.fromEntries(P.map(p=>[p.id,p]));
const pmats={};const PM=(c,m=0,r=.7)=>pmats[c+'_'+m+'_'+r]||(pmats[c+'_'+m+'_'+r]=new THREE.MeshStandardMaterial({color:c,metalness:m,roughness:r}));
function mesh(g,mat,x=0,y=0,z=0,par){const o=new THREE.Mesh(g,mat);o.position.set(x,y,z);par&&par.add(o);return o}
const box=(w,h,d,mat,x,y,z,p)=>mesh(new THREE.BoxGeometry(w,h,d),mat,x,y,z,p);
const cyl=(a,b,h,mat,x,y,z,p,s=18)=>mesh(new THREE.CylinderGeometry(a,b,h,s),mat,x,y,z,p);
const tor=(r,t,mat,x,y,z,p,arc)=>mesh(new THREE.TorusGeometry(r,t,10,24,arc||Math.PI*2),mat,x,y,z,p);
/* part models, each about 0.4 units, sitting on y=0 */
function makePart(id){const g=new THREE.Group(),p=byId[id],c=PM(p.col,.1,.6),steel=PM(0xb9c0c5,.7,.35),blk=PM(0x151515,0,.9),PI=Math.PI;
 if(id==='tyre'){tor(.15,.065,PM(0x1b1b1b,0,.95),0,.215,0,g);for(let i=0;i<28;i++){const a=i/28*PI*2,t=box(.018,.012,.12,blk,Math.cos(a)*.212,.215+Math.sin(a)*.212,0,g);t.rotation.z=a+PI/2}cyl(.09,.09,.05,steel,0,.215,0,g).rotation.x=PI/2}
 if(id==='rim'){const s=PM(0xd5dde2,.75,.28);tor(.17,.025,s,0,.195,0,g);tor(.14,.012,s,0,.195,.02,g);for(let i=0;i<5;i++){const a=i/5*PI*2,k=box(.045,.16,.03,s,Math.sin(a)*.085,.195+Math.cos(a)*.085,0,g);k.rotation.z=-a;cyl(.012,.012,.02,blk,Math.sin(a+.6)*.045,.195+Math.cos(a+.6)*.045,.04,g).rotation.x=PI/2}cyl(.05,.05,.06,s,0,.195,0,g).rotation.x=PI/2}
 if(id==='battery'){box(.38,.22,.2,c,0,.11,0,g);box(.39,.04,.21,blk,0,.24,0,g);cyl(.022,.025,.05,PM(0xc0392b,.4),-.13,.285,0,g);cyl(.022,.025,.05,steel,.13,.285,0,g);for(let i=0;i<4;i++)cyl(.018,.018,.012,PM(0xffc400),-.06+i*.04,.265,0,g);const l=label('VOLTEK 12V',.28,.09,'#ffffff','#1f4fa8');l.position.set(0,.12,.102);g.add(l)}
 if(id==='brake'){const d=new THREE.Group();d.position.y=.2;d.rotation.x=PI/2;g.add(d);cyl(.2,.2,.035,PM(0x9aa1a6,.8,.35),0,0,0,d,40);cyl(.09,.09,.08,PM(0x555b60,.6,.5),0,0,0,d);cyl(.035,.035,.085,blk,0,0,0,d);for(let i=0;i<14;i++){const a=i/14*PI*2;cyl(.012,.012,.04,blk,Math.cos(a)*.145,0,Math.sin(a)*.145,d,8)}for(let i=0;i<5;i++){const a=i/5*PI*2;cyl(.011,.011,.09,blk,Math.cos(a)*.062,0,Math.sin(a)*.062,d,8)}}
 if(id==='plug'){const h=new THREE.Group();h.scale.setScalar(1.25);g.add(h);cyl(.035,.035,.07,steel,0,.045,0,h,16);for(let i=0;i<6;i++)tor(.036,.005,steel,0,.018+i*.011,0,h).rotation.x=PI/2;cyl(.05,.05,.05,PM(0x999999,.8,.3),0,.105,0,h,6);cyl(.03,.036,.13,PM(0xf4f2ea,0,.3),0,.19,0,h);for(let i=0;i<3;i++)tor(.031,.006,PM(0xf4f2ea,0,.3),0,.18+i*.025,0,h).rotation.x=PI/2;cyl(.015,.015,.04,steel,0,.275,0,h);box(.006,.03,.006,steel,.02,0,0,h)}
 if(id==='ofilter'){cyl(.1,.1,.2,c,0,.12,0,g);cyl(.105,.105,.04,PM(0x9da3a8,.7,.4),0,.025,0,g);cyl(.085,.098,.035,c,0,.235,0,g);tor(.102,.006,blk,0,.1,0,g).rotation.x=PI/2;const l=label('MOTRA',.13,.06,'#111111','#ffffff');l.position.set(0,.15,.102);g.add(l)}
 if(id==='afilter'){box(.38,.05,.27,c,0,.025,0,g);for(let i=0;i<17;i++)box(.012,.08,.23,PM(0xf1d98a,0,.9),-.168+i*.021,.085,0,g);box(.38,.015,.025,c,0,.13,.125,g);box(.38,.015,.025,c,0,.13,-.125,g)}
 if(id==='light'){box(.4,.2,.12,PM(0x20252a,.3,.5),0,.12,-.03,g);for(const x of[-.09,.09]){const cup=mesh(new THREE.SphereGeometry(.075,24,16,0,PI*2,0,PI/2),PM(0xeef3f6,.9,.15),x,.12,.03,g);cup.rotation.x=PI/2;mesh(new THREE.SphereGeometry(.025,12,10),new THREE.MeshStandardMaterial({color:0xffffee,emissive:0xaaa77a}),x,.12,.095,g)}box(.38,.18,.01,new THREE.MeshStandardMaterial({color:0xcfe8ff,transparent:true,opacity:.22,roughness:.05,metalness:.4}),0,.12,.11,g);box(.07,.03,.02,PM(0xff9a1f),.16,.05,.11,g)}
 if(id==='silencer'){const s=PM(0x8a9095,.8,.38);const b=cyl(.095,.095,.3,s,0,.12,0,g);b.rotation.z=PI/2;b.scale.x=.85;for(const x of[-.15,.15])tor(.095,.008,steel,x,.12,0,g).rotation.y=PI/2;cyl(.028,.028,.13,s,-.21,.12,0,g).rotation.z=PI/2;cyl(.038,.038,.1,PM(0xdde3e8,.9,.15),.2,.1,0,g).rotation.z=PI/2;cyl(.028,.028,.105,blk,.201,.1,0,g).rotation.z=PI/2}
 if(id==='shock'){cyl(.045,.045,.2,PM(0x25292d,.5),0,.12,0,g);cyl(.018,.018,.2,steel,0,.31,0,g);class Hx extends THREE.Curve{getPoint(t,v=new THREE.Vector3()){const a=t*PI*14;return v.set(Math.cos(a)*.072,.1+t*.27,Math.sin(a)*.072)}}mesh(new THREE.TubeGeometry(new Hx(),56,.013,6),PM(p.col,.4,.4),0,0,0,g);cyl(.085,.085,.015,steel,0,.38,0,g);cyl(.085,.085,.015,steel,0,.095,0,g);tor(.025,.013,steel,0,.025,0,g);tor(.025,.013,steel,0,.425,0,g)}
 if(id==='radiator'){box(.4,.26,.05,PM(0x2a3238,.6,.5),0,.15,0,g);for(let i=0;i<22;i++)box(.005,.24,.062,steel,-.18+i*.0172,.15,0,g);box(.42,.045,.08,blk,0,.3,0,g);box(.42,.045,.08,blk,0,.025,0,g);cyl(.028,.028,.035,steel,.12,.34,0,g);cyl(.025,.025,.07,blk,-.14,.3,.06,g).rotation.x=PI/2}
 if(id==='wheel'){const w=new THREE.Group();w.position.y=.21;g.add(w);tor(.175,.027,PM(0x231d19,0,.8),0,0,0,w);box(.32,.04,.025,blk,0,0,0,w);box(.045,.16,.025,blk,0,-.085,0,w);cyl(.065,.065,.045,c,0,0,.01,w).rotation.x=PI/2;cyl(.022,.022,.05,steel,0,0,.012,w).rotation.x=PI/2}
 return g}

const label=(t,w,h,bg,fg)=>{const c=document.createElement('canvas');c.width=256;c.height=Math.round(256*h/w);const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);g.fillStyle=fg;g.font='bold '+c.height*.6+'px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(t,128,c.height/2,240);const x=new THREE.CanvasTexture(c);x.colorSpace=THREE.SRGBColorSpace;return new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:x}))};
const detail=[];
function stockParts(){const zones={};let zk='wall';const add=(id,x,y,z,ry,sc)=>{const w=zones[zk]||(zones[zk]={});(w[id]||(w[id]=[])).push([x,y,z,ry,sc])};
 const SETS=[['tyre','rim'],['plug','ofilter'],['battery','light'],['brake','brake'],['shock','shock'],['afilter','ofilter'],['radiator','silencer'],['wheel','wheel']];
 SETS.forEach((set,i)=>{const x=-12.6+(i%4)*3.9,z=-1.5-(i/4|0)*8;zk='a'+i;shelves.push({section:SEC[i],x,z,length:6,levels:[.29,1.04,1.79],sides:[-.27,.27]});for(const sx of[-1,1])[.29,1.04,1.79].forEach((y,l)=>{for(let k=0;k<10;k++)add(set[(l+(sx>0))%2],x+sx*.27,y,z-2.7+k*.6,sx*PI/2,1.12)})});
 zk='wall';for(let i=0;i<7;i++){add(['rim','tyre'][i%2],-14.55,1.7,6.5-i*.9,PI/2,1.7);add(['light','wheel'][i%2],-14.55,2.7,6.5-i*.9,PI/2,1.4)}
 if(!stock)return;for(const key in zones){const where=zones[key],grp=new THREE.Group();let cx=0,cz=0,c=0;for(const id in where)for(const p of where[id]){cx+=p[0];cz+=p[2];c++}grp.userData={x:cx/c,z:cz/c};scene.add(grp);detail.push(grp);
 const m=new THREE.Matrix4(),pos=new THREE.Matrix4(),q=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0);
 for(const id in where){const w=where[id];where[id]=[...w.filter((_,i)=>!(i%2)),...w.filter((_,i)=>i%2)];const proto=mergeByMaterial(makePart(id));proto.updateMatrixWorld(true);const bucket={};proto.traverse(o=>{if(!o.isMesh)return;const P0=o.geometry.parameters;const key=o.geometry.type+JSON.stringify(P0&&!P0.path?P0:o.uuid)+o.material.uuid;(bucket[key]||(bucket[key]={g:o.geometry,mat:o.material,l:[]})).l.push(o.matrixWorld.clone())});
  for(const k in bucket){const b=bucket[k];if(b.mat.isMeshStandardMaterial){b.mat.envMap=envMap;b.mat.envMapIntensity=b.mat.metalness>.2?1:.25}
   const im=new THREE.InstancedMesh(b.g,b.mat,where[id].length*b.l.length);let n=0;for(const[x,y,z,ry,sc]of where[id]){pos.compose(new THREE.Vector3(x,y,z),q.setFromAxisAngle(up,ry),new THREE.Vector3(sc,sc,sc));for(const l of b.l)im.setMatrixAt(n++,m.multiplyMatrices(pos,l))}im.computeBoundingSphere();im.receiveShadow=true;im.userData={full:im.count,half:Math.ceil(where[id].length/2)*b.l.length};grp.add(im)}}}
 for(let i=0;i<7;i++)B(DARK,.5,.05,.8,-14.65,1.66,6.5-i*.9),B(DARK,.5,.05,.8,-14.65,2.66,6.5-i*.9)}
stockParts();
sign('PREMIUM DISPLAY',5,.6,-14.56,3.55,3.8,PI/2);
for(const[t,x]of[['GENUINE QUALITY PARTS',-9],['WHEELS • BRAKES • ENGINE',0.2]])sign(t,6,.9,x,4.9,-19.58,0,'#f28c00','#14100a');

/* extra detail: raised roof HVAC units, bollards, fire extinguishers, pipes, full-height pilasters */
for(const x of[-9,0,9]){B(0x9aa0a6,2.4,.8,1.8,x,10.6,-8,MET);C(0x30363c,1.2,.1,x,11.05,-8,MET)}
for(let x=-14;x<=2;x+=2.6){if(Math.abs(x)>3.4){C(YEL,.18,.9,x,.45,22.7,MET);solid(x,22.7,.2,.2,-1,3)}}
for(const z of[10,0,-10]){C(0xd01818,.22,.6,-14.7,1.1,z,MET);B(BLK,.1,.12,.1,-14.7,1.46,z)}
for(const x of[-13.5,13.5])C(0x8a9299,.18,39,x,9.2,0,MET,PI/2);
for(let z=-16;z<=16;z+=4)for(const x of[-14.7,14.7])B(0x50575e,.22,9.8,.22,x,4.9,z,MET);

/* 360-degree distant horizon world (zero colliders, zero shadows, instanced for 60fps) */
(function buildDistantWorldBackdrop(){
 const dm=new THREE.Matrix4(),dq=new THREE.Quaternion(),de=new THREE.Euler(),dp=new THREE.Vector3(),ds=new THREE.Vector3();
 const setM=(im,i,x,y,z,sx,sy,sz,ry=0)=>{dm.compose(dp.set(x,y,z),dq.setFromEuler(de.set(0,ry,0)),ds.set(sx,sy,sz));im.setMatrixAt(i,dm)};
 let rng=4291;const rand=()=>(rng=(rng*16807)%2147483647)/2147483647;

 const segs=120,rings=4,rRadii=[275,325,380,455],mPos=[],mCol=[],mIdx=[];
 for(let r=0;r<rings;r++){
  for(let i=0;i<=segs;i++){
   const a=(i/segs)*PI*2,baseR=rRadii[r]+Math.sin(a*5+r)*10;
   let h=-1.5;
   if(r===1)h=14+Math.sin(a*6+1.1)*6+Math.cos(a*11)*4;
   else if(r===2)h=42+Math.sin(a*4+.4)*16+Math.cos(a*9+2)*11+Math.sin(a*17)*6;
   else if(r===3)h=-3;
   mPos.push(Math.cos(a)*baseR,h,Math.sin(a)*baseR);
   if(h>54)mCol.push(.84,.88,.93);
   else if(h>28)mCol.push(.42,.47,.52);
   else if(h>8)mCol.push(.35,.43,.32);
   else mCol.push(.32,.44,.26);
  }
 }
 const stride=segs+1;
 for(let r=0;r<rings-1;r++)for(let i=0;i<segs;i++){const a=r*stride+i,b=a+1,c=(r+1)*stride+i,d=c+1;mIdx.push(a,c,b,b,c,d)}
 const mGeo=new THREE.BufferGeometry();
 mGeo.setAttribute('position',new THREE.Float32BufferAttribute(mPos,3));
 mGeo.setAttribute('color',new THREE.Float32BufferAttribute(mCol,3));
 mGeo.setIndex(mIdx);mGeo.computeVertexNormals();
 const mMesh=new THREE.Mesh(mGeo,new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true}));
 mMesh.castShadow=mMesh.receiveShadow=false;scene.add(mMesh);

 const houseSpecs=[];
 for(let x=-112;x<=112;x+=26){
  for(const z of[72,96,124,-62,-88]){
   if(Math.abs(x)<36&&z<0&&z>-50)continue;
   houseSpecs.push({x:x+(rand()-.5)*6,z:z+(rand()-.5)*5,w:7+rand()*5,h:3.6+rand()*3.2,d:6.5+rand()*4.5,ry:(Math.floor(rand()*4))*PI/2});
  }
 }
 for(const sideX of[-54,-82,-108,54,82,108]){
  for(let z=-90;z<=126;z+=24){
   if(z>32&&z<62)continue;
   houseSpecs.push({x:sideX+(rand()-.5)*5,z:z+(rand()-.5)*4,w:7+rand()*5,h:3.6+rand()*3.4,d:6.5+rand()*4,ry:(Math.floor(rand()*4))*PI/2});
  }
 }
 const hc=houseSpecs.length;
 const hWallIM=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial({color:0xffffff}),hc);
 const hRoofIM=new THREE.InstancedMesh(new THREE.ConeGeometry(.76,1,4),new THREE.MeshLambertMaterial({color:0xffffff}),hc);
 const hWinIM=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial({color:0x1e2d3d}),hc*2);
 const hCompIM=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial({color:0xc9c3b8}),hc);
 const wallPalette=[0xf0e6d2,0xe4d5bd,0xdce4ea,0xebd2c0,0xd6dfd0,0xe8e8e6].map(c=>new THREE.Color(c));
 const roofPalette=[0xb44c36,0x374759,0x6e4736,0x4c5966,0x9a3d2e].map(c=>new THREE.Color(c));
 houseSpecs.forEach((hs,i)=>{
  setM(hWallIM,i,hs.x,hs.h/2-.04,hs.z,hs.w,hs.h,hs.d,hs.ry);hWallIM.setColorAt(i,wallPalette[i%wallPalette.length]);
  const rh=1.7+rand()*.9;setM(hRoofIM,i,hs.x,hs.h+rh/2-.05,hs.z,hs.w*1.12,rh,hs.d*1.12,hs.ry+PI/4);hRoofIM.setColorAt(i,roofPalette[i%roofPalette.length]);
  setM(hWinIM,i*2,hs.x,hs.h*.56,hs.z,hs.w+0.12,hs.h*.28,hs.d*.62,hs.ry);setM(hWinIM,i*2+1,hs.x,hs.h*.56,hs.z,hs.w*.62,hs.h*.28,hs.d+0.12,hs.ry);
  setM(hCompIM,i,hs.x,.65,hs.z,hs.w+3.6,1.3,hs.d+3.6,hs.ry);
 });
 [hWallIM,hRoofIM,hWinIM,hCompIM].forEach(im=>{im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;im.computeBoundingSphere();im.castShadow=im.receiveShadow=false;scene.add(im)});

 const fc=document.createElement('canvas');fc.width=256;fc.height=512;const fg=fc.getContext('2d');
 fg.fillStyle='#8c99a8';fg.fillRect(0,0,256,512);
 for(let y=12;y<500;y+=22)for(let x=10;x<246;x+=22){fg.fillStyle=(x*7+y*13)%11===0?'#fde68a':((x+y)%5===0?'#334155':'#1e293b');fg.fillRect(x,y,14,14)}
 const fTex=new THREE.CanvasTexture(fc);fTex.colorSpace=THREE.SRGBColorSpace;fTex.wrapS=fTex.wrapT=THREE.RepeatWrapping;
 const skySpecs=[];
 for(let i=0;i<84;i++){
  const ang=(i/84)*PI*2+(rand()-.5)*.05,dist=152+rand()*105,sx=Math.cos(ang)*dist,sz=Math.sin(ang)*dist;
  if(Math.abs(sz-48)<12||Math.abs(sz-165)<11||Math.abs(sz+125)<11||Math.abs(sx-135)<11||Math.abs(sx+135)<11)continue;
  skySpecs.push({x:sx,z:sz,w:12+rand()*14,d:12+rand()*14,h:22+rand()*60,ry:rand()*PI});
 }
 const sc=skySpecs.length,skyIM=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial({map:fTex}),sc),crownIM=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial({color:0x475569}),sc);
 const skyTints=[0xcbd5e1,0x94a3b8,0xb8c7d9,0xd6d3d1,0xa5b4c8].map(c=>new THREE.Color(c));
 skySpecs.forEach((sk,i)=>{setM(skyIM,i,sk.x,sk.h/2-.1,sk.z,sk.w,sk.h,sk.d,sk.ry);skyIM.setColorAt(i,skyTints[i%skyTints.length]);setM(crownIM,i,sk.x,sk.h+1.8,sk.z,sk.w*.62,3.6,sk.d*.62,sk.ry)});
 [skyIM,crownIM].forEach(im=>{im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;im.computeBoundingSphere();im.castShadow=im.receiveShadow=false;scene.add(im)});

 const bbSpecs=[
  {title:'GRAND AUTO EXPO 2026',sub:'NEXT EXIT 2 KM  •  CITY ARENA',bg:'#0f172a',accent:'#f59e0b',x:-36,z:61,ry:PI},
  {title:'TURBO MAX 5W-30',sub:'SYNTHETIC ENGINE PROTECTION',bg:'#7f1d1d',accent:'#fbbf24',x:28,z:61,ry:PI},
  {title:'MEGA CITY MALL',sub:'SHOPPING  •  DINING  •  CINEMA',bg:'#064e3b',accent:'#34d399',x:84,z:63,ry:PI-.18},
  {title:'PURZA EXPRESSWAY',sub:'DRIVE SAFE  •  STAY IN LANE',bg:'#1e3a8a',accent:'#38bdf8',x:-86,z:63,ry:PI+.18},
  {title:'CITY MOTORS HUB',sub:'NEW & USED PARTS DISTRICT',bg:'#312e81',accent:'#f472b6',x:-58,z:24,ry:PI/2},
  {title:'SPEEDWAY TIRES',sub:'GRIP EVERY TURN  •  ALL WEATHER',bg:'#18181b',accent:'#ef4444',x:58,z:24,ry:-PI/2},
 ];
 const poleIM=new THREE.InstancedMesh(new THREE.CylinderGeometry(.32,.36,1,8),new THREE.MeshLambertMaterial({color:0x334155}),bbSpecs.length);
 const backIM=new THREE.InstancedMesh(new THREE.BoxGeometry(12.6,5.8,.45),new THREE.MeshLambertMaterial({color:0x1e293b}),bbSpecs.length);
 bbSpecs.forEach((bb,i)=>{
  setM(poleIM,i,bb.x,3.5,bb.z,1,7,1,bb.ry);setM(backIM,i,bb.x,8.2,bb.z,1,1,1,bb.ry);
  const bc=document.createElement('canvas');bc.width=512;bc.height=256;const bgc=bc.getContext('2d');
  bgc.fillStyle=bb.bg;bgc.fillRect(0,0,512,256);bgc.fillStyle=bb.accent;bgc.fillRect(0,0,512,18);bgc.fillRect(0,238,512,18);
  bgc.fillStyle='#ffffff';bgc.textAlign='center';bgc.textBaseline='middle';bgc.font='900 38px sans-serif';bgc.fillText(bb.title,256,108,468);
  bgc.fillStyle=bb.accent;bgc.font='700 22px sans-serif';bgc.fillText(bb.sub,256,166,468);
  const bt=new THREE.CanvasTexture(bc);bt.colorSpace=THREE.SRGBColorSpace;
  const bm=new THREE.Mesh(new THREE.PlaneGeometry(12,5.2),new THREE.MeshBasicMaterial({map:bt}));
  bm.position.set(bb.x+Math.sin(bb.ry)*.26,8.2,bb.z+Math.cos(bb.ry)*.26);bm.rotation.y=bb.ry;scene.add(bm);
 });
 [poleIM,backIM].forEach(im=>{im.instanceMatrix.needsUpdate=true;im.computeBoundingSphere();im.castShadow=im.receiveShadow=false;scene.add(im)});

 const treePts=[];
 for(let x=-195;x<=195;x+=18){if(Math.abs(x)<30)continue;treePts.push([x,40.4],[x,55.6])}
 for(let i=0;i<44;i++){const tx=(rand()-.5)*280,tz=(rand()-.5)*260;if(Math.abs(tx)<42&&tz>-38&&tz<56)continue;if(Math.abs(tz-48)<9)continue;treePts.push([tx,tz])}
 const tTrunkIM=new THREE.InstancedMesh(new THREE.CylinderGeometry(.22,.32,1,7),new THREE.MeshLambertMaterial({color:0x6b4a2f}),treePts.length);
 const tLeafIM=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,7),new THREE.MeshLambertMaterial({color:0xffffff}),treePts.length);
 const leafShades=[0x3f7a35,0x49883e,0x346b2c,0x548c44].map(c=>new THREE.Color(c));
 treePts.forEach(([tx,tz],i)=>{const sc=.85+rand()*.55;setM(tTrunkIM,i,tx,1.2*sc,tz,sc,2.4*sc,sc);setM(tLeafIM,i,tx,3.1*sc,tz,1.65*sc,1.45*sc,1.65*sc);tLeafIM.setColorAt(i,leafShades[i%leafShades.length])});
 [tTrunkIM,tLeafIM].forEach(im=>{im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;im.computeBoundingSphere();im.castShadow=im.receiveShadow=false;scene.add(im)});
})();

flush();R.shadowMap.needsUpdate=true;
let high=true,tick=0;
function setQuality(q){high=q!=='low';sun.castShadow=high;for(const g of detail)for(const d of g.children)d.count=high?d.userData.full:d.userData.half;R.shadowMap.needsUpdate=true}
function update(camera){if(tick++%15)return;const far=high?30:18;for(const g of detail)g.visible=Math.hypot(camera.position.x-g.userData.x,camera.position.z-g.userData.z)<far}
const isBlocked=(x,z,r=.3,y=1)=>solids.some(s=>(s[4]===undefined||y>=s[4])&&(s[5]===undefined||y<=s[5])&&x>s[0]-r&&x<s[1]+r&&z>s[2]-r&&z<s[3]+r);
return { solids, upperDecks, stairs, isBlocked, shelves, storeRacks, turntables, hemi, sun, plateRingMat, update, setQuality, makePart,
 spawn:{x:0,y:1.65,z:23,yaw:0},
 points:{
  entrance:[0,20],
  counters:COUNTER_POS,
  computer:[-13.35,1.08,12.0],
  upperComputer:[12.2,5.58,-17.6],
  delivery:[2,22],
  workshopBays:[[9.8,14],[9.8,6.6],[9.8,-.8],[9.8,-8.2]],
  showroomSpots
 } };
}

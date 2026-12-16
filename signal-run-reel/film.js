import copy from './words.json'
import timing from './timing.json'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
const W=+new URLSearchParams(location.search).get('w')||360,H=W*16/9,PI=Math.PI,tau=2*PI,{sin,cos,abs,exp,pow,sqrt}=Math
let seed=819, r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296), sat=x=>Math.min(1,Math.max(0,x)), mix=(a,b,t)=>a+(b-a)*t,S=x=>(x=sat(x),x*x*(3-2*x)),step=(t,a,b)=>S((t-a)/(b-a)),g=(t,c,b)=>exp(-(((t-c)/b)**2))
const V=(...a)=>new T.Vector3(...a),scene=new T.Scene(),cam=new T.PerspectiveCamera(39,9/16,.06,110),gl=new T.WebGLRenderer({powerPreference:'high-performance',preserveDrawingBuffer:true})
gl.setSize(W,H);document.body.appendChild(gl.domElement)
let ctx=gl.getContext();console.log('Signal Run / WebGL2')
for(const [name,file] of [['Bold','inter'],['Title','Anton-Regular']])document.fonts.add(await new FontFace(name,'url('+window.bundledFonts[file]+')').load())
// Kannada glyphs come from Noto Sans Kannada Black inside both families
for(const name of ['Bold','Title'])document.fonts.add(await new FontFace(name,'url('+window.bundledFonts['NotoSansKannada-Black']+')',{unicodeRange:'U+0C80-0CFF,U+200C-200D,U+25CC'}).load())
const kan=s=>/[\u0C80-\u0CFF]/.test(s)
// Fit text into a w×h box centred at the current origin. Latin stretches to fill like the original; Kannada keeps its shape within limits. '|' breaks lines.
function fitText(a,s,bw,bh,font){
 const lines=String(s).split('|'),n=lines.length
 lines.forEach((l,i)=>{
  a.save();a.font='256px '+font;let e=a.measureText(l),tw=e.actualBoundingBoxLeft+e.actualBoundingBoxRight,th=e.actualBoundingBoxAscent+e.actualBoundingBoxDescent
  let lh=bh/n*(n>1?.9:1),sx=bw/tw,sy=lh/th
  if(kan(l)){sy=Math.min(sy,sx*1.35);sx=Math.min(sx,sy*1.1)}
  a.translate(0,(i-(n-1)/2)*bh/n);a.scale(sx,sy)
  a.fillText(l,(e.actualBoundingBoxLeft-e.actualBoundingBoxRight)/2,(e.actualBoundingBoxAscent-e.actualBoundingBoxDescent)/2);a.restore()
 })
}
function obj(p,o,x=0,y=0,z=0){p.add(o);o.position.set(x,y,z);return o}
let group=(p,...v)=>obj(p,new T.Group(),...v),mesh=(p,m,geo,...v)=>obj(p,new T.Mesh(geo,m),...v),
box=(p,m,x,y,z,w,h,d,b=0,k=2)=>mesh(p,m,b?new RoundedBoxGeometry(w,h,d,k,b):new T.BoxGeometry(w,h,d),x,y,z),
cyl=(p,m,x,y,z,R,d,n=56,R2=R)=>{let o=mesh(p,m,new T.CylinderGeometry(R,R2,d,n),x,y,z);o.rotation.x=PI/2;return o},
ring=(p,m,x,y,z,R,b)=>mesh(p,m,new T.TorusGeometry(R,b,8,72),x,y,z),
wire=(p,m,a,b=.014)=>mesh(p,m,new T.TubeGeometry(new T.CatmullRomCurve3(a.map(v=>V(...v))),32,b,7,false)),
pbr=(color,roughness=.35,metalness=.1,map=null)=>new T.MeshStandardMaterial({color,roughness,metalness,map}),
unlit=(color,k=1)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(k)}),
light=(c,i,x,y,z)=>obj(scene,new T.DirectionalLight(c,i),x,y,z)
function bake(p){
 let dict=new Map()
 for(let o of [...p.children])if(o.isMesh&&!o.material.transparent){o.updateMatrix();let a=dict.get(o.material)||[];let geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();geo.applyMatrix4(o.matrix);a.push(geo);dict.set(o.material,a);p.remove(o)}
 for(let [m,a] of dict)mesh(p,m,mergeGeometries(a))
}
function canvas(w,h,draw){let c=document.createElement('canvas');c.width=w;c.height=h;let a=c.getContext('2d');draw(a,w,h);let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t}
function decal(p,x,y,z,w,h,draw){
 let tex=canvas(1024,Math.max(64,Math.round(1024*h/w)),draw)
 return mesh(p,new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}),new T.PlaneGeometry(w,h),x,y,z)
}
function print(a,str,x,y,s,c='#eee9d9',font='Bold'){a.fillStyle=c;a.textAlign='center';a.textBaseline='middle';a.font=s+'px '+font;a.fillText(str,x,y)}
// studio lighting reflected in the enamel and the smoked glass
let data=new Float32Array(512*256*4)
for(let j=0;j<256;j++)for(let i=0;i<512;i++){
 let u=i/512,v=j/256,a=.07+.14*v,
 strip=(x,y,w,h,k)=>abs(u-x)<w&&abs(v-y)<h?k:0,
 top=strip(.68,.75,.115,.042,4)+strip(.83,.56,.016,.19,2)+strip(.3,.84,.21,.012,6)+strip(.78,.32,.045,.009,1.8),
 warm=strip(.43,.5,.022,.28,5)+strip(.18,.22,.21,.023,4),
 ice=strip(.08,.57,.058,.12,6)+strip(.62,.61,.006,.22,4)
 data.set([a+top+warm+.45*ice,a+top+.25*warm+.78*ice,a*1.1+top*.94+warm*.045+ice,1],(512*j+i)*4)
}
let env=new T.DataTexture(data,512,256,T.RGBAFormat,T.FloatType);env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true
scene.environment=new T.PMREMGenerator(gl).fromEquirectangular(env).texture
scene.environmentIntensity=.68
const key=light(0xfff0d7,2.1,-4,6,3),fill=light(0xbbecff,.68,4,1,3),rim=light(0x9fe5ff,3.8,1,3,-4),kick=light(0xff5d1c,2,-3,-4,-1)
scene.background=new T.Color(0x070b12);scene.fog=new T.FogExp2(0x0e1821,.035)
const paint=pbr(0xff500c,.235,.21), bezel=pbr(0x181a1d,.36,.25),rubber=pbr(0x07080b,.49,.01),silver=pbr(0xdad7cb,.28,.84),chrome=pbr(0xb9c2c8,.155,.94),steel=pbr(0x3c4045,.32,.77),graph=pbr(0x24282c,.32,.48),bone=pbr(0xffe6b8,.3,.2),black=unlit(0x040505),red=unlit(0xff3209,4),blue=unlit(0x8deaff,3),hot=unlit(0xff8134,3.4),copper=pbr(0xd06827,.24,.68)
const tv=group(scene),shell=group(tv),front=group(tv),tube=group(tv),face=group(tv),pcb=group(tv),coil=group(tv),knobs=group(tv),bolts=group(tv)
box(shell,paint,0,0,-.52,4.14,3,1.42,.32,5)
box(shell,rubber,0,0,.14,4.10,2.94,.18,.084)
box(shell,graph,0,0,-1.23,3.45,2.39,.16,.08)
box(shell,rubber,0,0,.231,3.76,2.58,.025)
box(front,paint,0,0,.636,4.16,3.02,.824,.24,5)
box(front,rubber,0,0,1.016,3.912,2.787,.135,.067,4)
box(front,silver,0,0,1.065,3.85,2.726,.079,.039)
box(front,bezel,0,0,1.10,3.793,2.68,.083,.041)
const sx=-.367
box(front,graph,sx,0,1.13,3.053,2.579,.102,.049)
box(front,black,sx,0,1.148,3.00,2.522,.083,.041)
for(let q of [-1,1]){
 for(let u=0;u<14;u++){
  let z=-.949+u*.068
  box(shell,bezel,q*2.07,.08,z,.013,1.74,.039,.006,1)
  box(shell,black,q*2.078,.08,z,.005,1.703,.028)
 }
 for(let z of [-.71,.69])box(z<0?shell:front,rubber,q*1.53,-1.534,z,.48,.139,.41,.05)
 for(let y of [-1,1]){let x=1.795*q
  cyl(bolts,steel,x,1.24*y,1.157,.041,.046,20)
  box(bolts,black,x,1.24*y,1.182,.056,.009,.005).rotation.z=y*.7
  cyl(bolts,silver,x,1.24*y,.996,.016,.28,12)
 }
 // strap pivots
 let p=group(shell,q*2.045,.93,-.068);p.rotation.y=q*PI/2
 cyl(p,rubber,0,0,0,.17,.12);cyl(p,silver,0,0,.064,.125,.054);cyl(p,steel,0,0,.1,.078,.032)
 bake(p)
}
wire(shell,graph,[[-2.15,.93,-.068],[-2.14,1.495,-.068],[-1.95,1.7,-.068],[0,1.72,-.068],[1.95,1.7,-.068],[2.14,1.495,-.068],[2.15,.93,-.068]],.051)
box(shell,bezel,0,1.726,-.068,2.1,.18,.23,.087)
for(let j=0;j<31;j++)box(shell,rubber,(j-15)*.061,1.727,-.068,.022,.185,.237,.01,1)
for(let j=0;j<28;j++)box(shell,bezel,(j-13.5)*.11,1.499,-.54,.06,.012,.708)
for(let q of [-1,1]){
 const p=group(shell,.60*q,1.5,-.88);cyl(p,steel,0,.012,0,.111,.135).rotation.x=0
 const arm=group(p);arm.rotation.z=-q*.84
 for(let j=0;j<3;j++){let o=cyl(arm,j%2?chrome:silver,0,.28+.54*j,0,.024-j*.005,.552,12);o.rotation.x=0}
 mesh(arm,bezel,new T.SphereGeometry(.044),0,1.64,0);bake(arm);bake(p)
}
let dials=[]
for(let j=0;j<2;j++){
 let y=.774-j*.683,x=1.508,R=j?.212:.263,p=group(knobs,x,y,1.164);dials.push(p)
 cyl(front,black,x,y,1.15,R+.036,.055)
 ring(front,steel,x,y,1.177,R+.012,.018)
 cyl(p,bezel,0,0,.114,R,.2)
 for(let i=0;i<48;i++){let a=tau*i/48;box(p,steel,R*cos(a),R*sin(a),.13,.018,.016,.152).rotation.z=a}
 cyl(p,silver,0,0,.219,R*.956,.034)
 cyl(p,graph,0,0,.241,R*.835,.025)
 ring(p,chrome,0,0,.25,R*.80,.009)
 box(p,hot,0,R*.567,.26,.022,R*.47,.012)
 box(p,bezel,0,-.016,.263,.083,R*1.25,.04,.019)
 bake(p)
 decal(front,x,y,1.153,.695,.695,(a,w,h)=>{a.translate(w/2,h/2);for(let i=0;i<49;i++){a.save();a.rotate((i-24)*.107);a.fillStyle=i%4?'#828588':'#fff4d7';a.fillRect(-6,-490,12,i%4?25:47);a.restore()}})
}
for(let j=0;j<13;j++){
 let y=-.34-j*.048
 box(front,black,1.509,y,1.145,.542,.031,.013,.006,1)
 box(front,steel,1.509,y-.018,1.147,.528,.006,.013)
}
cyl(front,rubber,1.28,-1.084,1.158,.065,.044)
cyl(front,red,1.28,-1.084,1.185,.039,.018)
decal(front,1.58,-1.09,1.158,.372,.113,(a,w,h)=>print(a,'POWER',w/2,h/2,207))
decal(front,1.50,-.232,1.158,.59,.109,(a,w,h)=>print(a,'U H F    /    V H F',w/2,h/2,117))
decal(front,sx,-1.252,1.19,.87,.104,(a,w,h)=>print(a,'F R E E F A L L    •    0 1',w/2,h/2,83))
// service panel, vents and raised badge on the reverse
let rear=group(shell,0,0,-1.322);rear.rotation.y=PI
for(let j=0;j<2;j++)for(let i=0;i<31;i++){
 let x=(i-15)*.096,y=j?.817:-.818
 box(rear,black,x,y,.005,.051,.451,.023,.011,1)
}
for(let x of [-1.57,1.57])for(let y of [-1,1]){
 cyl(rear,silver,x,y,.019,.049,.043)
 box(rear,black,x,y,.043,.074,.009,.009).rotation.z=x
}
box(rear,steel,0,0,.019,3.056,1.035,.051,.024)
box(rear,rubber,0,0,.053,2.971,.958,.028,.011)
decal(rear,0,0,.071,2.84,.858,(a,w,h)=>{
 a.save();a.fillStyle='#ffb045';a.translate(368,171);fitText(a,copy.studio[0],560,150,'Title');a.restore()
 for(let j=0;j<65;j++)a.fillRect(756+3.56*j,52,r()*3.24,131)
 print(a,'FF    •    0001',870,235,34)
})
bake(rear)
bake(shell);bake(front);bake(bolts)
// A curved CRT mask and a separate floating signal
const keyword=[].concat(copy.keyword),signals=[...copy.hook,...copy.gates.slice(0,3),copy.block||copy.gates[3],copy.core||'</>',...copy.studio.slice(1),copy.action,copy.action+'|'+keyword.join('')]
const cards=signals.map((str,i)=>canvas(1280,1024,(a,w,h)=>{
 let lines=str.split('|')
 const draw=(s,y,fw,fh,font='Title')=>{
  a.save();a.font='400px '+font;let e=a.measureText(s)
  a.translate(w/2,y);a.scale(fw/(e.actualBoundingBoxLeft+e.actualBoundingBoxRight),fh/(e.actualBoundingBoxAscent+e.actualBoundingBoxDescent));a.fillStyle='white'
  a.fillText(s,(e.actualBoundingBoxLeft-e.actualBoundingBoxRight)*.5,(e.actualBoundingBoxAscent-e.actualBoundingBoxDescent)*.5);a.restore()
 }
 const fit=(s,y,fw,fh,font='Title')=>{a.save();a.fillStyle='white';a.translate(w/2,y);fitText(a,s,fw,fh,font);a.restore()}
 if(i===14){fit(copy.action,233,878,141,'Bold');fit(keyword.join(''),605,907,511)}
 else if(i===5||i===6||i===7||i===8)fit(str,512,1000,str.includes('|')?600:440)
 else if(i===9)(kan(str)?fit(str,512,820,520):draw(str,512,870,441,'Bold'))
 else if(kan(str)||i<5)fit(str,i===12?444:512,([960,1000,960,960,1000,0,1052,1092,969,0,994,910,940,1060])[i],([560,540,560,560,580,0,407,358,541,0,446,488,438,380])[i])
 else draw(str,i===12?444:512,([869,990,841,506,933,0,1052,1092,969,0,994,910,940,1060])[i],([580,521,572,575,590,0,407,358,541,0,446,488,438,380])[i])
 // broadcast registration marks
 a.fillStyle='white'
 if(i!==14&&i!==12){
 for(let q of [-1,1])for(let b of [-1,1]){
  let x=640+q*480,y=512+b*363
  a.fillRect(x,y,-q*65,-b*6);a.fillRect(x,y,-q*6,-b*41)
 }
 print(a,i<5?'F F   /   0 '+(i+1):i<9?'C H   /   0 '+(i-4):'F F   /   0 1',640,146,34)
 for(let j=0;j<19;j++)a.fillRect(512+j*14,867,7,j%3?11:21)
 }
}))
let scr=new T.ShaderMaterial({
 uniforms:{card:{value:cards[0]},t:{value:0},ink:{value:V(1,.8,.55)},paper:{value:V()},gain:{value:1},glitch:{value:0},mode:{value:0},pulse:{value:0}},
 vertexShader:`varying vec2 v; varying vec3 eye,N;
 void main(){v=uv;vec4 p=modelViewMatrix*vec4(position,1.);eye=-p.xyz;N=normalMatrix*normal;gl_Position=projectionMatrix*p;}`,
 fragmentShader:`varying vec2 v;varying vec3 eye,N;uniform float t,gain,glitch,mode,pulse;
 uniform sampler2D card;uniform vec3 ink,paper;
 float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 void main(){
 vec2 u=(v-.5)*2.;float a=dot(u,u);
 float mask=1.-smoothstep(.963,1.,pow(pow(abs(u.x),4.)+pow(abs(u.y),4.),.25));
 vec2 st=(v-.5)*(.958+.057*a)+.5;
 float tick=floor(t*53.),noise=hash(floor(st*vec2(650.,420.))+tick);
 float band=hash(vec2(floor(st.y*19.),tick));
 st.x+=glitch*(step(.61,band)*(band-.77)*.42+(noise-.5)*.021);
 float shift=.001+glitch*.014;
 vec3 c=vec3(texture2D(card,st+vec2(shift,0.)).r,texture2D(card,st).r,texture2D(card,st-vec2(shift,0.)).r);
 if(mode==12.){
 float wave=.203+.084*sin(st.x*40.+t*35.)*sin(st.x*16.-t*19.)*(.35+pulse);
 c+=vec3(1.-smoothstep(.006,.011,abs(st.y-wave)))*step(abs(u.x),.74);
 }
 vec3 rgb=mix(paper,ink,c);
 if(mode==14.&&st.y>.66)rgb=mix(paper,vec3(1.32,1.23,.99),c);
 rgb+=ink*(.008*(1.-.52*a)+.002*noise);
 rgb=mix(rgb,vec3(.12,.22,.26)*noise*2.7,glitch*.61);
 float scan=sin(st.y*869.)*.14*(1.-smoothstep(.002,.005,fwidth(st.y)));
 rgb*=mask*(1.+scan+.04*noise+.046*sin(st.y*16.+t*14.))*(1.04-.30*a)*gain;
 vec3 ref=reflect(-normalize(eye),normalize(N));float soft=smoothstep(.35,.65,ref.y)*smoothstep(.9,.48,abs(ref.x+.22));
 float edge=pow(1.-max(0.,dot(normalize(N),normalize(eye))),3.);
 rgb+=vec3(.007,.012,.018)+vec3(.075,.111,.149)*(soft+edge*1.5)
 +vec3(.37,.54,.67)*smoothstep(.036,.0,abs(ref.x-.82))*smoothstep(-.36,.51,ref.y)
 +vec3(.116,.055,.024)*smoothstep(.038,.0,abs(ref.y+.84));
 gl_FragColor=vec4(rgb,1.);}`
})
let glass=new T.PlaneGeometry(2.954,2.426,80,68),pos=glass.attributes.position
for(let i=0;i<pos.count;i++){
 let x=pos.getX(i),y=pos.getY(i),u=x/1.477,v=y/1.213,l=(u**4+v**4)**.25
 pos.setZ(i,.186-.106*u*u-.088*v*v-.037*step(l,.91,1.04))
}
glass.computeVertexNormals()
mesh(face,scr,glass,sx,0,1.206)
box(face,rubber,sx,0,1.18,2.964,2.439,.068,.033)
box(tube,chrome,sx,0,.995,2.918,2.33,.342,.17,4)
box(tube,graph,sx,0,.831,2.73,2.16,.19,.09)
cyl(tube,steel,sx,0,.54,.997,.52,72,.307).scale.x=1.27
for(let i=0;i<8;i++)ring(tube,copper,sx,0,.286+i*.034,.345+i*.04,.025)
cyl(tube,silver,sx,0,.15,.198,.39)
bake(tube)
let board=pbr(0x0d423a,.41,.38)
box(pcb,board,0,0,.23,3.54,2.419,.08,.037)
for(let i=0;i<94;i++){
 let x=(i%14-6.5)*.239,y=(Math.floor(i/14)-3)*.338
 if(r()<.32){cyl(pcb,graph,x,y,.39,.074,.22,16);cyl(pcb,silver,x,y,.501,.068,.006,16)}
 else if(r()<.72){box(pcb,rubber,x,y,.308,.162,.22,.067);for(let j=0;j<5;j++)box(pcb,silver,x,y-.086+j*.043,.295,.212,.018,.033)}
 else {box(pcb,copper,x,y,.286,.018,.33,.011);cyl(pcb,r()<.5?red:blue,x,y,.32,.034,.075,12)}
}
for(let i=0;i<11;i++){let R=.57+.045*i;ring(coil,i%4?copper:hot,sx,0,.03+i*.034,R,.028)}
for(let i=0;i<8;i++){
 let x=1.42*(i%2?1:-1),y=(i%4>1?1:-1)*(.72+r()*.36)
 wire(coil,[hot,rubber,blue,silver][i%4],[[x,y,-.55],[x*1.16,y*1.38,-.2],[x*1.19,y*.99,.55],[x,y,.69]],.024)
}
// solder paths, through holes, capacitors
for(let i=0;i<42;i++){
 let x=(i-20.5)*.078,y=-.94+.28*(i%7)
 wire(pcb,i%6?copper:hot,[[x,-1.18,.18],[x,y-.08,.18],[x+.065,y+.07,.18],[x+.065,1.17,.18]],.007)
 for(let u=0;u<8;u++)cyl(pcb,silver,x,-1.08+u*.284,.164,.022,.035,8)
}
bake(coil);bake(pcb)
let sparks=[],trace=unlit(0x61dfff,5.1),core=unlit(0xffac4d,5.1)
for(let i=0;i<14;i++){
 let points=Array.from({length:22},(_,j)=>{
 let f=j/21,u=i*tau/18+f*2.7,R=(.075+.74*sin(f*PI)**1.85)*(.8+r()*.24)
 return [sx+R*cos(u),R*sin(u),.54-2.28*f]})
 sparks.push(wire(tv,i%3?trace:core,points,.008+r()*.009))
}
let plasma=obj(tv,new T.PointLight(0xff7626,0,3.6),-.15,.05,-.61)
let speakers=[]
for(let q of [-1,1]){
 let stack=group(tv),cone=group(stack)
 speakers.push({q,stack,cone})
 cyl(stack,paint,0,0,-.32,1.123,.843,80,.957)
 cyl(stack,bezel,0,0,.112,1.087,.133,80)
 ring(stack,silver,0,0,.209,1.038,.023)
 ring(stack,hot,0,0,.22,.961,.021)
 ring(stack,rubber,0,0,.234,.856,.082)
 for(let j=0;j<12;j++){let a=tau*j/12;cyl(stack,chrome,.998*cos(a),.998*sin(a),.22,.024,.038,12)}
 cyl(cone,graph,0,0,.173,.789,.19,80,.246)
 for(let j=0;j<9;j++)ring(cone,j%3?bezel:steel,0,0,.264,.337+j*.052,.023)
 cyl(cone,copper,0,0,.26,.309,.047)
 mesh(cone,rubber,new T.SphereGeometry(.287,36,22),0,0,.242)
 ring(cone,hot,0,0,.286,.294,.014)
 bake(stack);bake(cone)
}

// shaft lined with dark fluted steel, running lamps and rows of curved monitors
const shaft=group(scene),rail=pbr(0x17222d,.32,.71),trim=pbr(0x46525c,.29,.88)
const glow=unlit(0xff6216,3),arc=unlit(0xb7ecff,2),pin=unlit(0xfe5012,2)
let build=group(scene)
for(let j=0;j<24;j++){
 let ang=j*PI/12,q=group(build);q.rotation.y=ang
 box(q,rail,0,0,-10,2.6,100,.32)
 for(let x of [-1.23,1.23])box(q,trim,x,0,-9.65,.074,100,.21)
 if(j%3==0){
 box(q,rubber,0,0,-9.28,.732,100,.8)
 for(let x of [-.24,.24])box(q,arc,x,0,-8.859,.062,100,.035)
 for(let i=-16;i<=16;i++)box(q,trim,0,i*3,-8.79,.884,.21,.227)
 }
 for(let o of [...q.children])build.attach(o)
 build.remove(q)
}
bake(build)
let tier=group(scene)
for(let i=0;i<24;i++){
 let q=group(tier);q.rotation.y=i*tau/24
 box(q,steel,0,0,-8.97,2.32,.37,.45)
 box(q,glow,0,0,-8.721,2.14,.079,.062)
 box(q,rubber,0,-.32,-8.91,2.34,.14,.59)
 if(i%3){
 for(let y of [1.32,3.24]){
 box(q,graph,0,y,-9.4,2.26,1.81,.86,.121,1)
 box(q,black,0,y,-8.98,2.098,1.673,.129,.063,1)
 box(q,pin,.934,y-.66,-8.90,.064,.03,.021)
 }
 }else{
 for(let k=0;k<8;k++)box(q,k===7?pin:trim,.77,k*.14+.58,-9.59,k===7?.49:.309,.044,.127)
 }
 for(let o of [...q.children])tier.attach(o)
 tier.remove(q)
}
bake(tier)
let ranks=[]
for(let i=-8;i<=8;i++){let z=tier.clone();shaft.add(z);ranks.push(z)}
scene.remove(tier)
const tvshader=new T.ShaderMaterial({uniforms:{dim:{value:1},t:{value:0},drive:{value:0},flash:{value:0},wave:{value:0},signal:{value:cards[0]},echo:{value:0}},
vertexShader:`varying vec2 v;varying vec3 p;
void main(){v=uv;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
fragmentShader:`varying vec2 v;varying vec3 p;uniform float t,drive,flash,wave,echo,dim;uniform sampler2D signal;
void main(){
 vec2 u=abs(v-.5)*2.;float a=pow(u.x,5.)+pow(u.y,5.);float mask=1.-smoothstep(.81,1.,a);
 float j=floor(atan(p.x,-p.z)*3.8197+.5),i=floor((p.y-mod(t*5.74488189,4.56))/2.28);
 float lum=sin(j*3.7+floor((p.y-mod(t*5.74488189+4.56*smoothstep(1.7,2.54,t)+9.12*smoothstep(7.55,8.28,t),4.56))/2.28)*3.14159265+t*2.)*.5+.5;
 vec3 c=vec3(.05,.155,.202)*(.073+lum*.43)+vec3(.122,.032,.006)*smoothstep(.68,.85,lum);
 c=mix(c,vec3(1.,.276,.03)*.9,flash);
 c+=vec3(.64,.9,1.)*drive*pow(max(0.,cos(p.y*.75+j*.47-t*8.)),4.);
 float eq=step(abs(p.y),.9+wave*6.*(.61+.42*sin(j*13.+t*19.)));
 c+=mix(vec3(.12,.72,1.),vec3(1.,.21,.021),step(.4,abs(p.y)*.13))*eq*wave*1.34*step(.06,fract(v.y*7.));
 c=mix(c,vec3(.022,.013,.012)+texture2D(signal,v).rrr*vec3(.53,.113,.009),echo);
 gl_FragColor=vec4((vec3(.002)+mask*c*(.84+.16*sin(v.y*221.)))*dim*exp(-.014*abs(p.y)*abs(p.y)),1.);
}`})
const monitors=obj(shaft,new T.InstancedMesh(new T.PlaneGeometry(1.86,1.54),tvshader,17*32))
let mi=0
for(let j=0;j<17;j++)for(let i=0;i<24;i++)if(i%3)for(let y of [1.32,3.24]){
 let a=i*tau/24,m=new T.Matrix4().makeRotationY(a);m.setPosition(-8.90*sin(a),4.56*(j-8)+y,-8.90*cos(a));monitors.setMatrixAt(mi++,m)
}
ranks.forEach((v,i)=>v.position.y=(i-8)*4.56)
const flecks=group(scene),dust=[]
for(let i=0;i<321;i++){
 let a=r()*tau,R=2.8+r()*5.4,q=r()*.023+.004
 dust.push([mesh(flecks,i%4?pin:arc,new T.BoxGeometry(q,q*mix(1,7,r()),q),R*cos(a),0,R*sin(a)),r()*30,6+r()*7])
}

// shot score, times taken from the isolated voice
const beats=[.095,.546,.914,1.252,1.506,2.685,3.588,4.307,5.17,5.90,8.17,8.836,9.394,10.336,10.676]
let blink=[0xfff0cf,0xff842e,0xc0f4ff,0xffefcf,0xff7526,0xffedcc,0xff8526,0x93f1ff,0x130805,0x9fe5ff,0xd1f3fa,0x1d0d06,0x95edff,0xfff5dd,0xff912e]
let keys=[ // time, radius, azimuth, elevation, roll, look x,y,z
 [0,4.55,-.56,.31,.25,-.6,.18,.9],
 [.28,4.94,-.34,.16,.135,-.4,.08,.72],
 [.81,5.65,.21,-.12,-.08,-.24,.05,.63],
 [1.32,5.15,.45,-.18,-.18,-.17,.04,.68],
 [1.61,4.16,.17,-.03,-.05,-.36,0,1.04],
 [1.86,4.55,.04,.095,.03,-.36,0,1],
 [2.26,8.57,-.28,.714,.28,0,.1,0],
 [2.43,8.35,-.29,.65,.25,0,.1,.05],
 [2.747,4.54,.215,.1,-.04,.025,.02,.99],
 [3.39,4.87,.32,-.02,-.116,.01,.04,.96],
 [3.64,4.446,.19,-.12,-.05,-.12,.03,1],
 [4.1,4.91,-.14,-.197,.078,-.24,.08,.91],
 [4.36,4.68,-.24,-.05,.11,-.11,.02,.96],
 [4.89,5.02,-.375,.146,.14,-.21,.04,.95],
 [5.218,3.788,0,0,0,-.36,0,1.18],
 [5.59,3.945,.021,.027,.014,-.356,0,1.12],
 [6.06,7.27,.85,.39,-.27,0,.08,.015],
 [6.46,8.39,1.204,.31,-.183,0,.075,.026],
 [7.17,8.33,1.848,-.098,.114,0,.05,.05],
 [7.37,8.11,2.02,-.166,.21,0,.013,.11],
 [7.558,5.46,3.073,-.073,.155,0,.03,-.74],
 [7.808,5.42,3.247,-.068,.023,0,.024,-.70],
 [8.14,5.21,5.91,.191,.12,-.28,0,.69],
 [8.34,4.61,6.11,.09,.07,-.32,0,.723],
 [8.76,5.58,6.78,-.19,-.22,.01,0,.7],
 [8.98,5.14,6.61,-.159,-.13,-.14,0,.78],
 [9.31,5.73,6.13,.174,.075,-.11,.06,.65],
 [9.55,8.19,6.174,.37,.11,0,.07,-.12],
 [9.94,8.48,6.33,.63,.075,0,.08,-.06],
 [10.33,8.48,6.33,.63,.075,0,.08,-.06],
 [10.72,4.214,6.29,-.019,0,-.351,0,1.102],
 [11.4,5.37,6.04,.083,.086,-.191,0,.78],
 [11.69,4.717,6.176,.029,.042,-.303,0,.97],
 [12.26,4.537,6.314,-.036,-.018,-.313,0,.977],
 [12.7,4.55,tau-.56,.31,.25,-.6,.18,.9]]
function path(t){
 let i=0;while(i<keys.length-2&&keys[i+1][0]<t)i++
 let a=keys[Math.max(0,i-1)],b=keys[i],c=keys[i+1],d=keys[Math.min(i+2,keys.length-1)],u=sat((t-b[0])/(c[0]-b[0]))
 return b.map((val,k)=>{
  let m=.42*(c[k]-a[k]),n=.42*(d[k]-b[k])
  return mix(val,c[k],S(u))+u*(1-u)*((1-u)*m-u*n)
 })
}
function animate(t,dx,dy,jx,jy){
 let id=Math.max(0,beats.findLastIndex(k=>t>=k)),dt=t-beats[id],impact=dt>=0?exp(-dt*15):0,pre=g(dt,-.013,.044),shock=impact*sin(45*dt),open=step(t,5.75,6.31)-step(t,7.4,7.64),
 burst=g(t,7.547,.072),hit=g(t,8.869,.082),sound=step(t,9.38,9.49)-step(t,10.17,10.36),power=(.94-.81*step(t,5.45,5.81)+.62*step(t,5.81,6.255)+.19*step(t,7.4,7.6)),
 pulse=g(t,9.49,.117)+g(t,9.8,.107)+g(t,10.07,.088),bright=step(t,8.823,8.89)-step(t,9.15,9.54)
 let time=t/12.7*tau
 tv.position.set(.03*sin(3*time),.08*sin(4*time)-.087*shock-.127*burst,0)
 tv.rotation.set(.061*sin(4*time)+.021*shock,.065*sin(5*time),.091*sin(3*time)+.027*shock+.12*open)
 tv.scale.setScalar(1-.024*shock+.035*burst)
 front.position.z=1.29*open;face.position.z=2.39*open;tube.position.z=.42*open;knobs.position.z=2.014*open
 pcb.position.z=-2.03*open;coil.position.z=-.883*open;shell.position.z=-2.52*open;bolts.position.z=2.427*open
 for(let o of [tube,coil,pcb])o.visible=open>.002
 let electricity=step(t,6.065,6.354)-step(t,7.336,7.53)
 for(let [i,o] of sparks.entries()){
  o.visible=electricity>.018
  o.geometry.setDrawRange(0,42*Math.round(32*sat(electricity*1.4-(i%3)*.13)))
  o.rotation.z=.24*sin(t*16+i*2)
 }
 plasma.intensity=electricity*(2.1+.63*sin(t*32))
 for(let {stack,cone,q} of speakers){
  let on=step(t,9.248,9.541)-step(t,10.34,10.56)
  stack.visible=on>.02;stack.position.set(q*(1.11+2.271*on),0,-1.69+on*1.88)
  stack.rotation.y=-q*(.139+1.79*(1-on));stack.scale.setScalar(.78+on*.29)
  cone.position.z=.19*pulse-.024
 }
 let spin=0;for(let i=1;i<beats.length;i++)spin+=step(t,beats[i]-.073,beats[i]+.031)*.78
 dials[0].rotation.z=.34-spin+.054*shock;dials[1].rotation.z=-1.42+.41*spin+open*3.1
 let f=scr.uniforms;f.t.value=t;f.mode.value=id;f.card.value=cards[id]
 f.ink.value=new T.Color(blink[id]).multiplyScalar(id===8||id===11?.72:1.29)
 f.paper.value=new T.Color(id===8?0xff2a08:id===11?0xffcc79:0x080c0f).multiplyScalar(id===8?1.17:id===11?1.32:1)
 f.gain.value=(1+.28*impact+hit*.51)*power*(1-.69*g(t,5.68,.125));f.pulse.value=pulse
 f.glitch.value=(id>4&&id<=9?.81:.15)*impact*exp(-Math.max(0,dt)*13)+g(t,5.086,.034)*.94+g(t,5.72,.048)
 key.intensity=2.24*power+hit*6;rim.intensity=3.35*power+open*2.7+burst*11+bright*5+4*pulse
 fill.intensity=.71*power+.31*impact+hit*3.4;kick.intensity=2.1*power+2*impact
 scene.environmentIntensity=.66*power+hit*1.1
 let dim=1-.949*(step(t,5.36,5.885)-step(t,7.486,7.78))
 arc.visible=dim>.1
 arc.color.setScalar(dim)
 let wh=tvshader.uniforms;wh.dim.value=dim;wh.t.value=t;wh.wave.value=sound*(.56+.61*pulse);wh.flash.value=hit+.37*bright
 wh.signal.value=cards[t>10?4:id];wh.echo.value=(step(t,1.54,1.82)-step(t,2.4,2.69))*.95+step(t,10.69,11.67)*.65*(1-step(t,12.41,12.65))
 wh.drive.value=impact*.83+open*.29+burst*.8
 shaft.position.y=((t*5.74488189+step(t,1.7,2.54)*4.56+step(t,7.55,8.28)*9.12)%4.56)
 shaft.rotation.y=.065*sin(2*time)
 arc.color.set(0xa6eaff).multiplyScalar(power*(1.11+hit*8+pulse*3))
 glow.color.set(id===8?0xff2305:0xff6419).multiplyScalar((1.31+impact*1.7+pulse*5)*power)
 arc.color.multiplyScalar(dim*dim);glow.color.multiplyScalar(dim)
 pin.color.set(0xff4910).multiplyScalar(1.7*dim)
 for(let [o,y,v] of dust){o.position.y=(y+t*v)%30-15;o.visible=abs(o.position.z)<3.54}
 let [,R,az,el,bank,x,y,z]=path(t)
 R-=.105*impact+.069*pulse;bank+=.011*shock
 let target=V(x,y+.031*shock,z)
 cam.position.set(R*sin(az)*cos(el),R*sin(el),R*cos(az)*cos(el)).add(target)
 cam.lookAt(target);cam.rotateZ(bank)
 let ap=.052+open*.033
 cam.translateX(dx*ap);cam.translateY(dy*ap)
 cam.updateProjectionMatrix()
 let e=cam.projectionMatrix.elements,focus=R-.47*open
 e[8]+=-dx*ap*e[0]/focus+jx*2/W;e[9]+=-dy*ap*e[5]/focus+jy*2/H
 cam.updateMatrixWorld()
}

// ACT ONE. A storm of portable sets in a cloud canyon.
const sky=group(scene),city=group(scene),studio=group(scene),wall=group(scene)
function view(x,y,z,X,Y,Z,roll=0,fov=39){
 cam.position.set(x,y,z);cam.fov=fov;cam.up.set(0,1,0);cam.lookAt(X,Y,Z);cam.rotateZ(roll)
 return cam.position.distanceTo(V(X,Y,Z))
}
function textureLabel(s,w,h,fg='#fff3c9',bg='#121315',font='Title',fw=.88,fh=.8){
 return canvas(w,h,(a,w,h)=>{
 a.fillStyle=bg;a.fillRect(0,0,w,h);a.fillStyle=fg;a.translate(w/2,h/2);fitText(a,s,w*fw,h*fh,font)
 })
}
function plate(p,x,y,z,w,h,texture,power=1){
 return mesh(p,new T.MeshBasicMaterial({map:texture,color:new T.Color().setScalar(power)}),new T.PlaneGeometry(w,h),x,y,z)
}
const heavens=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{t:{value:0}},vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`varying vec3 dir;uniform float t;
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float cloud(vec2 p){float s=0.,a=.53;for(int i=0;i<6;i++){s+=a*n(p);p=mat2(1.63,1.21,-1.21,1.63)*p+5.;a*=.5;}return s;}
void main(){vec3 d=normalize(dir);vec2 p=d.xy/max(.33,-d.z);p.y+=.04;
vec3 c=mix(vec3(1.,.317,.124),vec3(.013,.218,.476),smoothstep(-.35,.19,p.y));
float dist=length(p-vec2(.285,-.062));
c+=vec3(1.,.42,.14)*(.032/max(.01,dist)+1.15*(1.-smoothstep(.133,.135,dist)));
vec2 q=p*vec2(3.2,5.3)+vec2(t*.06,-t*.042);float h=cloud(q);
float u=smoothstep(.27,.65,h-.75*p.y-.14);
vec3 mist=mix(vec3(.24,.072,.118),vec3(1.43,.813,.39),clamp(.65+(cloud(q+vec2(.068,.073))-h)*4.+.72*p.y,.0,1.));
c=mix(c,mist,u);gl_FragColor=vec4(c,1.);}`})
const dome=mesh(sky,heavens,new T.SphereGeometry(76,32,24))
dome.renderOrder=-5
const flight=[]
for(let i=0;i<5;i++){
 let plane=group(sky),tubeM=scr.clone(),lacquer=pbr([0xff5115,0xffdda3,0x0dcacc,0xffbd30,0xff4705][i],.23,.23)
 for(let part of [front,shell,face,knobs,bolts]){
 let o=part.clone();plane.add(o)
 o.traverse(v=>{if(v.material===paint)v.material=lacquer;if(v.material===scr)v.material=tubeM})
 }
 let f=tubeM.uniforms;f.mode.value=i;f.card.value=cards[i];f.ink.value=new T.Color(blink[i]).multiplyScalar(1.54)
 flight.push({plane,f})
}
function pile(p,proto,n){
 bake(proto);let batches=proto.children.map(o=>{let m=obj(p,new T.InstancedMesh(o.geometry,o.material,n));m.frustumCulled=false;return m})
 return (i,M)=>{for(let m of batches){if(i===null)m.instanceMatrix.needsUpdate=true;else m.setMatrixAt(i,M)}}
}
const airsets=[]
for(let i=0;i<3;i++){
 let proto=new T.Group(),m=pbr([0xf65418,0xedc584,0x096476][i],.27,.23)
 box(proto,m,0,0,0,3.8,2.77,2.14,.233,1);box(proto,bezel,0,0,1.06,3.55,2.57,.14,.07,1)
 box(proto,i===0?blue:i===1?bezel:hot,-.32,0,1.15,2.59,2.16,.22,.11,1)
 for(let q of [-1,1]){
 cyl(proto,silver,1.35,q*.5,1.27,.221,.28,12)
 box(proto,steel,q*.39,1.92,0,.033,1.37,.033).rotation.z=-q*.66
 }
 for(let j=0;j<8;j++)box(proto,graph,(j-3.5)*.24,.32,-1.071,.11,1.14,.035)
 let put=pile(sky,proto,52)
 for(let j=0;j<52;j++){
 let a=r()*tau,R=7.6+pow(r(),1.15)*32
 airsets.push({j,put,a,R,z:-9-r()*26,s:.18+r()*.99,k:r()*5.4,v:.25+r()*1.23})
 }
}
const dummy=new T.Object3D()
function intro(t){
 heavens.uniforms.t.value=t
 scene.fog.color.set(0xffaf7b);scene.fog.density=.018;scene.environmentIntensity=.73
 rim.color.set(0xffa55a);rim.intensity=4.9
 const land=[.099,.554,.923,1.239,1.493],reveal=step(t,1.629,2.047),rush=pow(sat((t-2.224)/.314),2.26)
 for(let [i,{plane:o,f}] of flight.entries()){
 let dt=t-land[i],q=i%2?-1:1,stay=i===4?0:step(t,land[i+1]-.159,land[i+1]+.045),arr=i===0?.134*sat(-dt/.099)**1.59:sat(-dt/.209)**1.38,bounce=dt<0?0:exp(-dt*13)*sin(dt*29),a=(i-2)*.185
 let x=arr*q*4.76+.157+.218*sin(t*4.46)-.145*bounce,y=arr*(i===0?1.12:i===3?4.8:-4.8)+bounce*.185,z=arr*-.58
 x=mix(x,-8.77+3.46*i,stay);y=mix(y,q*(2.85+.65*sin(4*t+i)),stay);z=mix(z,-5.7-i*.78,stay)
 o.position.set(mix(x,4.55*(i-2),reveal),mix(y,(i%2?.54:-.43)+.19*sin(i+5*t),reveal),mix(z,1.23*abs(i-2)-2,reveal))
 o.rotation.set(mix(.135*cos(t*4.7)+q*arr*.73,.065*sin(t*4+i),reveal),mix(q*(.225-.753*dt)+arr*q*.982-stay*q*dt*.61,-a,reveal),mix(q*(.136-.44*dt)+q*arr*.89+stay*(.26*i-.26),q*.034,reveal))
 f.t.value=t;f.gain.value=(1.03+.35*bounce)*(1-.59*stay*(1-reveal));f.glitch.value=.46*g(dt,-.042,.034)
 }
 for(let {put,j,a,R,z,s,k,v} of airsets){
 let u=a+t*.36*v;dummy.position.set(cos(u)*R,sin(u)*R*.638,z+t*3.4)
 dummy.rotation.set(k+t*v,k*.47-t*v,u+.58*t);dummy.scale.setScalar(s);dummy.updateMatrix();put(j,dummy.matrix);if(j===51)put(null)
 }
 let pivot=flight[4].plane.localToWorld(V(sx,0,1.388)),C=V(0,.57*cos(t*5),6.02+.56*sin(t*5)).lerp(V(0,1.36,21.12),reveal)
 let Tgt=V(0,0,.64).lerp(V(0,.19,-2),reveal)
 Tgt.lerp(pivot,step(t,2.195,2.528));C.lerp(pivot.clone().add(V(-.105,.02,.33)),rush)
 dome.position.copy(C)
 return view(...C,...Tgt,.055*cos(6*t)*(1-reveal)+.27*rush,39)
}


// ACT TWO. Copper traces are express lanes. The gates are flip-up destination boards.
const road=group(city),cases=group(city),posts=[],runlights=[]
let gold=pbr(0xc79240,.22,.774),asphalt=pbr(0x0b282c,.33,.41),aqua=unlit(0x28ddda,1.3),ivory=unlit(0xffde9b,1.95),tomato=unlit(0xff3911,2.25)
box(road,asphalt,0,-.116,-24,87,.21,116)
for(let q of [-1,1]){
 for(let i=0;i<17;i++){
 let x=q*(.32+.209*i)
 box(road,i%5===1?aqua:gold,x,.008,-24,i%4?.067:.11,.015,98)
 for(let j=0;j<15;j++){
 let z=10-j*5.61-.19*i
 box(road,gold,x,.023,z,.141,.02,.297)
 box(road,graph,x,.047,z,.104,.04,.166)
 }
 }
 for(let i=0;i<42;i++){
 let z=10-1.785*i
 box(road,rail,q*3.86,.159,z,.314,.344,1.71)
 box(road,i%2?hot:ivory,q*3.85,.352,z,.232,.033,1.516)
 for(let j=0;j<4;j++)box(road,chrome,q*(4.17+j*.38),.129,z+j*.28,.69,.254,.169)
 }
 for(let j=0;j<95;j++){
 let x=q*(4.56+12*r()),z=10-r()*73,H=.39+pow(r(),2.3)*10,R=.29+r()*.585
 if(j%3===0){
 let o=group(cases,x,0,z)
 cyl(o,bezel,0,H*.5,0,R,H,24).rotation.x=0
 cyl(o,silver,0,H+.019,0,R*.925,.047,24).rotation.x=0
 for(let k=0;k<4;k++)cyl(o,k===1?aqua:steel,0,H-.124-k*.106,0,R+.021,.055,24).rotation.x=0
 box(o,chrome,0,H+.059,0,R*1.65,.018,.036)
 box(o,chrome,0,H+.059,0,.036,.018,R*1.65)
 for(let v of [...o.children])cases.attach(v);cases.remove(o)
 }else{
 box(cases,j%4?graph:steel,x,H*.5,z,R*1.9,H,R*1.76,.054,1)
 for(let k=0;k<7;k++){
 box(cases,j%7===1?copper:chrome,x+q*.638*R,H*(.092+.125*k),z+.9*R,.143,.047,.31)
 box(cases,(j+k)%4?aqua:hot,x-.258*q*R,H*(.092+.125*k),z+.889*R,R*.70,.036,.024)
 }
 box(cases,steel,x,H+.1,z,.094,.36,.094)
 box(cases,red,x,H+.297,z,.089,.056,.091)
 }
 }
 for(let i=0;i<9;i++){
 let z=4-i*7.41,x=4.75*q
 box(cases,bezel,x,1.38,z,1.27,2.72,3.8,.082,1)
 for(let j=0;j<11;j++){
 box(cases,silver,x-.82*q,1.139,z-1.57+j*.302,.43,.139,.11)
 box(cases,copper,x-1.01*q,.615,z-1.57+j*.302,.12,1.056,.116)
 }
 for(let j=0;j<6;j++)box(cases,steel,x,2.82,z-1.47+j*.575,1.28,.162,.26)
 }
}
bake(road);bake(cases)
for(let j=0;j<60;j++){
 let q=j%2?1:-1,x=(.31+Math.floor(r()*14)*.209)*q
 let o=box(city,j%3?hot:core,x,.071,0,.047,.037,.39+r()*2.2);runlights.push({o,p:r()*66})
}
const signs=copy.gates
for(let [i,label] of signs.entries()){
 let z=-i*14,tower=group(city,0,0,z),panel=group(tower,0,3.04,0),m=[ivory,hot,aqua,tomato][i]
 for(let q of [-1,1]){
 let x=3.63*q
 box(tower,steel,x,3.94,0,.43,7.88,.59,.047)
 box(tower,bezel,x,1.03,0,.716,2.05,.82,.078)
 for(let j=0;j<14;j++)box(tower,j%3===1?m:chrome,x,.26+j*.53,.414,.359,.135,.071)
 cyl(tower,silver,x,6.45,0,.38,.76)
 cyl(tower,m,x,6.45,.411,.27,.12)
 }
 box(tower,bezel,0,7.37,0,7.53,.466,.47,.055)
 box(tower,m,0,7.338,.25,6.8,.085,.041)
 box(panel,steel,0,0,0,6.983,3.788,.51,.133,2)
 box(panel,m,0,0,.244,6.81,3.617,.121,.052)
 box(panel,bezel,0,0,.293,6.755,3.54,.118,.049)
 let ink=['#ffefcc','#ff8534','#82faff','#15100d'][i],bg=i===3?'#fe2706':'#090e11'
 plate(panel,0,0,.36,6.61,3.399,textureLabel(label,1600,820,ink,bg,'Title',i===3?.71:.925,[.486,.614,.565,.683][i]),1.325)
 plate(panel,0,1.38,.384,2.11,.214,textureLabel('G A T E    /    0 '+(i+1),620,68,ink,bg,'Bold',.81,.778))
 for(let q of [-1,1])for(let n=0;n<11;n++)
 box(panel,m,q*(1.89+.101*n),1.38,.372,.056,.178,.035).rotation.z=-.42
 for(let n=0;n<6;n++)box(panel,m,0,-1.47-n*.018,.355,4.58-.068*n,.014,.056)
 for(let n=0;n<9;n++)box(panel,m,(n-4)*.694,-1.79,0,.138,.047,.37)
 bake(panel);bake(tower);posts.push(panel)
}
let glide=obj(city,new T.PointLight(0xff6419,24,7),0,1,0)
const G=[2.685,3.588,4.307,5.17]
function street(t){
 let i=Math.max(0,G.findLastIndex(k=>t>k-.113)),at=G[i],dt=t-at,next=G[i+1]||5.58,
 s=sat((dt+.113)/(next-at)),a=pow(s,1.55),z=-i*14+10.14-14*(.219*s+.781*pow(s,4.82))
 let lean=sin((i+s)*PI),x=1.09*lean,y=2.76-.973*sin(s*PI)
 if(i===3){z=-42+9.74-4.1*step(t,5.085,5.445);x=.074;y=2.92}
 for(let [j,o] of posts.entries()){
 let k=step(t,G[j]+.29*(G[j+1]-G[j]||1),G[j]+.71*(G[j+1]-G[j]||1))
 o.visible=j<3||t>4.955
 o.position.y=3.04+(j===3?6.7*(1-step(t,4.953,5.163)):3.56*k)
 o.rotation.x=j===3?0:-.36*sin(PI*k)
 }
 for(let {o,p} of runlights)o.position.z=12-(p+32*t)%66
 scene.fog.color.set(0x175e6b);scene.fog.density=.039;scene.environmentIntensity=.408;scene.background.set(0x0d3342)
 rim.color.set(0x37edff);rim.intensity=2.4;key.intensity=1.34;fill.intensity=.36
 glide.position.set(x,1.15,z-4.25)
 let aim=(i===3?0:step(s,.51,.96))
 let Y=mix(3.009,2.59+.42*step(s,.82,1),aim)
 let focus=view(x,y,z,0,Y,-14*i-aim*14,-.132*lean,43)
 return Math.max(4,focus)
}


// ACT THREE. The coil resolves into the iris of a twin-reel camera.
const theater=group(studio),movie=group(studio),reels=[],lights=[],cameraLens=group(movie,1.598,-.213,0)
const cranberry=pbr(0x940d17,.549,.0),brass=pbr(0xffaf45,.26,.789),jade=pbr(0x147e7f,.28,.295),banana=pbr(0xffb534,.243,.23)
for(let i=-38;i<=38;i++){
 let x=i*.594
 let o=cyl(theater,cranberry,x,0,-6+.144*cos(i),.445,25,24);o.rotation.x=0
}
for(let j of [-3.6,3.8]){
 box(theater,chrome,0,j,-3,31,.119,.23)
 for(let i=-25;i<26;i++)box(theater,ivory,i*.633,j,-2.83,.455,.049,.112)
}
bake(theater)
box(movie,graph,-.41,-.32,0,3.989,2.4,1.659,.253,4)
box(movie,banana,-.41,-.32,.56,3.984,2.389,.684,.194,3)
box(movie,steel,-.41,-.32,.852,3.79,2.166,.216,.104)
box(movie,rubber,-.41,-.32,.968,3.706,2.084,.098,.046)
box(movie,silver,-.37,-1.522,.02,3.497,.253,1.03,.099)
box(movie,bezel,-.46,-1.684,.05,2.823,.216,1.02,.079)
cyl(movie,graph,-.49,-1.99,0,.475,.812).rotation.x=0
for(let i of [-1,0,1]){
 let o=cyl(movie,steel,-.456+i*.693,-3,-.05,.136,3.2);o.rotation.set(0,0,i*.456)
}
for(let j of [-1,1]){
 let x=j*1.106-.458
 box(movie,steel,x,1.11,0,.613,1.019,.69,.129)
 let h=group(movie,x,1.63,.127)
 reels.push(h)
 cyl(h,graph,0,0,-.013,1.079,.54,72)
 cyl(h,brass,0,0,.292,1.036,.096,72)
 ring(h,silver,0,0,.34,1.037,.044)
 ring(h,chrome,0,0,.344,.983,.016)
 for(let k=0;k<6;k++){
 let a=k*tau/6,x=.652*sin(a),y=.652*cos(a)
 cyl(h,rubber,x,y,.349,.257,.027,36)
 ring(h,steel,x,y,.365,.249,.016)
 cyl(h,silver,x*.51,y*.51,.359,.032,.048,16)
 }
 cyl(h,bezel,0,0,.43,.239,.21);cyl(h,silver,0,0,.512,.17,.126,8)
 box(h,rubber,0,0,.583,.211,.037,.021)
 bake(h)
}
for(let i=0;i<13;i++)box(movie,steel,-1.952+i*.156,-1.123,1.028,.09,.13,.048,.023)
for(let x of [-2.114,.56])for(let y of [-1.235,.595])cyl(movie,silver,x,y,1.027,.049,.042,12)
cyl(movie,red,-1.89,.438,1.063,.078,.099)
plate(movie,-.882,.426,1.049,1.614,.223,textureLabel('R E C   /   3 5 M M',960,133,'#ffb545','#0a0a0a','Bold'))
let titles=copy.studio.slice(0,2).map((s,i)=>plate(movie,-1.012,-.344,1.065,2.351,1.064,textureLabel(s,960,388,i?'#ffe9c2':'#ffaf3d','#08090b','Title',.926,.838),1.39))
for(let o of titles)o.material.transparent=true
bake(movie)
for(let j=0;j<4;j++)cyl(cameraLens,[graph,chrome,bezel,steel][j],0,0,.25+.54*j,.706+.085*j,.553,72)
for(let j=0;j<44;j++){
 let a=j*tau/44
 box(cameraLens,bezel,.894*cos(a),.894*sin(a),1.452,.061,.052,.629).rotation.z=a
 box(cameraLens,brass,.937*cos(a),.937*sin(a),2.153,.076,.018,.036).rotation.z=a
}
ring(cameraLens,chrome,0,0,2.134,.932,.044)
ring(cameraLens,brass,0,0,2.17,.799,.034)
cyl(cameraLens,rubber,0,0,2.158,.747,.106)
for(let i=0;i<8;i++)ring(cameraLens,i===0?red:steel,0,0,2.216,.706-i*.023,.009)
const glassM=pbr(0x103953,.091,.77)
mesh(cameraLens,glassM,new T.SphereGeometry(.559,48,32),0,0,2.205).scale.z=.34
ring(cameraLens,aqua,0,0,2.351,.294,.009)
cyl(cameraLens,black,0,0,2.392,.18,.013)
bake(cameraLens)
let head=group(studio),bulbs=[]
for(let j of [-1,1])for(let k=0;k<3;k++){
 let fixture=group(studio,j*(3.74+.68*(k%2)),2.73*(k-1),-1.42),lamp=unlit(0xffcb70,1)
 let lampbox=group(fixture)
 cyl(lampbox,paint,0,0,0,1.138,1.545,48,.862)
 for(let z of [-.72,-.409,-.09,.21,.56,.766])ring(lampbox,graph,0,0,z,1.067+.102*z,.061)
 cyl(lampbox,rubber,0,0,.799,1.146,.212)
 cyl(lampbox,lamp,0,0,.924,.944,.099)
 for(let u=0;u<11;u++)ring(lampbox,steel,0,0,.98,.917-.079*u,.015)
 for(let v=0;v<4;v++){
 let pivot=group(fixture);pivot.rotation.z=PI*.5*v
 box(pivot,graph,0,1.222,1.232,1.311,.079,.967,.031).rotation.x=-.418
 }
 bake(lampbox);lights.push({j,k,fixture,lamp})
}
box(head,banana,0,0,0,5.25,2.501,.43,.144)
box(head,rubber,0,0,.204,4.84,2.153,.128,.06)
plate(head,0,0,.285,4.61,2.083,textureLabel(copy.studio[2],1170,525,'#ffdf97','#120c09','Title',.85,.803),1.445)
for(let q of [-1,1])for(let i=0;i<17;i++){
 let p=cyl(head,ivory,(i-8)*.287,1.151*q,.24,.059,.06,18);bulbs.push(p)
}
bake(head)
function show(t){
 let u=step(t,7.328,7.804),tilt=step(t,7.49,8.7),v=step(t,8.557,8.88),z=step(t,9.12,9.331)
 movie.position.set(.101,-.241-6.46*v,.06)
 movie.rotation.set(.044,-.123+.093*tilt,-.08+.168*tilt)
 reels.forEach(o=>o.rotation.z=8.91*t)
 let flip=step(t,8.035,8.153)
 titles.forEach((o,i)=>{o.visible=i===0?flip<.5:flip>=.5;o.scale.y=.035+.965*abs(2*flip-1)})
 for(let {fixture,j,k,lamp} of lights){
 let heat=step(t,8.66+k*.05,8.82+k*.051)
 fixture.rotation.y=-j*(.61-.49*heat);fixture.position.x=j*(4.179+.404*(k%2)-.14*heat)
 fixture.position.z=-1.98+1.494*heat
 lamp.color.set(0xffbf5d).multiplyScalar(.03+heat*(1.843+z*5))
 }
 head.position.set(0,6.99*(1-v),.86);head.rotation.z=-.048*(1-v)
 scene.fog.color.set(0x390913);scene.fog.density=.027
 rim.color.set(0xffb047);rim.intensity=4;key.intensity=2.58+v*1.24
 let pin=movie.localToWorld(V(1.598,-.213,2.383))
 let start=movie.localToWorld(V(1.598,-.213,2.857))
 let target=pin.clone().lerp(V(-.125,.274-.68*tilt+.45*v,.681),u)
 let C=start.clone().lerp(V(-3.63+3.99*tilt-.36*v,1.26-2.043*tilt+1.02*v,9.39-1.79*tilt+1.66*v),u)
 let end=lights[4].fixture.localToWorld(V(0,0,1.037))
 target.lerp(end,z);C.lerp(end.clone().add(V(0,0,.61)),z*z)
 return view(...C,...target,-.41*(1-u)+.102-.209*tilt+.104*v,41)
}


// ACT FOUR. Four separate cabinets hit the rack in time with the last four clicks.
const bank=group(wall),endcards=[],racks=[],lamps=[]
for(let j=0;j<4;j++){
 let casing=group(wall),signal=scr.clone(),lacquer=[paint,banana,jade,paint][j]
 for(let p of [front,shell,face,knobs,bolts]){
 let q=p.clone();casing.add(q)
 q.traverse(o=>{if(o.material===paint)o.material=lacquer;if(o.material===scr)o.material=signal})
 }
 let f=signal.uniforms
 f.ink.value=new T.Color([0xffdd9d,0xffcb53,0xabfeff,0xffdca2][j]).multiplyScalar(1.44)
 f.card.value=textureLabel(keyword[j],840,690,'#fff','#000','Title',.445,.671)
 endcards.push({casing,f})
}
let header=group(wall)
box(header,graph,0,0,0,13.87,2.447,.77,.194)
box(header,brass,0,0,.389,13.699,2.328,.125,.061)
box(header,rubber,0,0,.471,13.264,1.92,.166,.074)
let call=plate(header,0,0,.564,10.43,1.896,textureLabel(copy.action,1600,320,'#ffecce','#060605','Bold',.878,.757),1.376)
for(let q of [-1,1]){
 for(let i=0;i<36;i++)cyl(header,ivory,(i-17.5)*.371,q*1.042,.483,.064,.089,16)
 for(let i=0;i<3;i++)for(let k of [-1,1])
 box(header,tomato,q*(5.14+i*.451),k*.272,.589,.154,.76,.062).rotation.z=q*k*-.65
}
bake(header)
const tiny=group(wall),wallsets=[]
for(let j=-4;j<=4;j++)for(let i=-9;i<=9;i++){
 let n=(i+9)*9+(j+4),x=i*2.88,y=j*2.155,z=-6.66+.0095*x*x
 if(i===0&&j===0)continue
 box(tiny,graph,x,y,z,2.876,2.142,1.927,.138,1)
 box(tiny,steel,x,y,z+.946,2.702,2.026,.218,.088,1)
 box(tiny,black,x,y,z+1.062,2.62,1.948,.117,.047,1)
 let mat=unlit(0x43daf5,1.3),o=box(wall,mat,x-.093,y,z+1.129,2.231,1.793,.217,.108,2)
 wallsets.push({mat,i,j})
 cyl(tiny,silver,x+1.144,y+.513,z+1.146,.089,.148,12)
 cyl(tiny,red,x+1.144,y-.704,z+1.155,.044,.075,8)
}
bake(tiny)
for(let q of [-1,1]){
 for(let j=0;j<3;j++){
 box(bank,steel,q*(9.668+j*.28),0,-1.23,.246,22,.323)
 box(bank,j===1?ivory:hot,q*(9.668+j*.28),0,-1.031,.076,22,.067)
 }
}
for(let j=0;j<3;j++){
 box(bank,graph,0,-2.61-j*.412,0,21.227,.387,3.713,.122)
 box(bank,j===0?ivory:tomato,0,-2.668-j*.412,1.86,19.445,.046,.039)
}
for(let i=0;i<91;i++){
 let y=-3.021
 box(bank,i%4?steel:hot,(i-45)*.212,y,1.89,.086,.128,.072)
}
bake(bank)
function outro(t){
 let u=step(t,10.299,10.613),d=step(t,10.594,10.921),pan=step(t,10.644,11.601),parade=step(t,11.284,11.638)
 header.position.set(0,2.443+.091*sin(4*t),1.14);header.rotation.z=-.017+.018*pan
 call.material.color.setScalar(1.23+.527*g(t,10.422,.089))
 for(let [i,{casing,f}] of endcards.entries()){
 let lag=[10.676,10.948,11.205,11.477][i],s=step(t,lag-.299,lag),dt=Math.max(0,t-lag)
 let knock=abs(sin(dt*18))*exp(-dt*12)
 casing.position.set((i-1.5)*4.57,-.864-6.843*(1-s)+.446*knock,.133+3.348*step(1-s,.001,.243)+.42*g(dt,.018,.14)*s)
 casing.rotation.set(.83*(1-s),-.106*(i-1.5)+.39*(1-s),.42*sin(i+1)*(1-s)+.032*sin(i*3+t*4))
 f.t.value=t;f.gain.value=(1+.407*knock)*s;f.glitch.value=.78*g(t,lag-.048,.041)
 }
 for(let {mat,i,j} of wallsets){
 let u=t-10.57-.044*abs(i)-.042*abs(j)
 let level=sin(j*3.9+i*.65+t*9.38)
 mat.color.set((i+11)%4<2?0xff651a:0x39ccdf).multiplyScalar((.024+.11*(1+level))*(.21+step(u,0,.24))+g(u,.14,.093)*.99)
 }
 let c=V(-2.87,2.47,2.029).lerp(V(0,2.88,13.59),u)
 let target=V(-2.87*(1-u),2.47,1.63)
 c.lerp(V(-4.42+pan*8.84,1.1-.749*pan,16.32),d)
 target.lerp(V(-1.144+pan*2.288,.228,.63),d)
 c.lerp(V(.517*sin(t*4),1.66,18.48-1.154*(t-12)),parade)
 target.lerp(V(0,.424,.743),parade)
 return view(...c,...target,.161*(1-u)+.064*(1-parade)*(1-2*pan),39)
}


// Match the phosphor, coil and speaker to the next set.
function direct(t,dx,dy,jx,jy){
 let N=t<2.539?0:t<5.432?1:t<7.321?2:t<9.316?3:t<10.306?2:4
 for(let [i,list] of [[0,[sky]],[1,[city]],[2,[shaft,build,tv,flecks]],[3,[studio]],[4,[wall]]])for(let o of list)o.visible=i===N
 scene.background.set(0x070b12);scene.fog.color.set(0x0e1821);scene.fog.density=.035
 key.intensity=2.21;fill.intensity=.719;rim.intensity=3.85;rim.color.set(0x9fe5ff);kick.intensity=2.07;scene.environmentIntensity=.66
 cam.fov=39;plasma.intensity=0
 let R,ap=.045
 if(N===2){
 animate(t,0,0,0,0)
 if(t<8){
 let s=step(t,6.744,7.355),q=pow(sat((t-6.75)/.58),2.22)
 let aim=tv.localToWorld(V(sx,0,-.669))
 let eye=cam.position.clone().lerp(aim.clone().add(V(.133,0,.079)),q)
 let target=V(0,.075,.026).lerp(aim,s)
 R=view(...eye,...target,mix(path(t)[4],-.68,q));ap=.046*(1-q)
 }else{
 let s=step(t,9.89,10.31),q=pow(sat((t-9.905)/.414),2.2)
 let o=speakers[1];let aim=o.cone.localToWorld(V(0,0,.507))
 let eye=cam.position.clone().lerp(aim.clone().add(V(-.014,0,.053)),q)
 let target=V(...path(t).slice(5)).lerp(aim,s)
 R=view(...eye,...target,mix(path(t)[4],.444,s));ap=.044*(1-q)
 }
 }else if(N===0){R=intro(t);ap=.064*(1-step(t,2.18,2.52))}
 else if(N===1){R=street(t);ap=.057}
 else if(N===3)R=show(t)
 else R=outro(t)
 cam.translateX(dx*ap);cam.translateY(dy*ap)
 cam.updateProjectionMatrix()
 let e=cam.projectionMatrix.elements,focus=Math.max(.15,R)
 e[8]+=-dx*ap*e[0]/focus+jx*2/W;e[9]+=-dy*ap*e[5]/focus+jy*2/H
 cam.updateMatrixWorld()
}

const isSignal=true;

// Preserve the original cues. Frame the tube at reading distance and let its
// sections travel up the long axis of the phone as the case comes apart.
function frameTube(t){
 animate(t,0,0,0,0)
 let [,R,az,el,bank,x,y,z]=path(t)
 // SIGNAL RUN cuts away at 7.32 and returns to the same TV at 9.316 for SOUND:
 // stand it back up at that cut so the screen and speakers face the camera.
 const back=isSignal?(t>=9.316?1:0):0
 const parts=step(t,5.721,6.247)-(isSignal?back:step(t,7.173,7.54))
 const turn=step(t,5.716,6.293)-(isSignal?back:step(t,7.131,7.555))
 const rise=step(t,9.201,9.548)-(isSignal?0:step(t,10.05,10.367))
 const first=step(t,1.861,2.218)-step(t,2.417,2.75)
 const click=Math.max(0,beats.findLastIndex(k=>t>=k)),dt=t-beats[click]
 const impact=dt>=0?exp(-dt*15):0,shake=sin(44*dt)*impact
 R-=.107*impact+.057*(g(t,9.49,.117)+g(t,9.8,.107)+g(t,10.07,.088))
 bank+=.011*shake
 // Keep the tunnel level while the cabinet pitches forward.
 tv.rotateOnWorldAxis(V(1,0,0),-1.36*turn-.314*rise-.256*first)
 for(let {stack,q} of speakers){
  stack.position.x-=q*.478*rise
  stack.position.z-=.945*rise
  stack.position.y-=.03*rise
 }
 el*=1-.76*turn
 bank=bank*(1-turn)+turn*(.027+.047*(t-6.57))
 az-=.021*rise
 const centre=1-step(t,5.04,5.31)+step(t,5.62,5.89)-step(t,5.90,6.17)+step(t,8.05,8.25)
 x+=.021*first+.137*centre*(1-rise)
 x-=.068*g(t,3.98,.61)+.133*g(t,1.278,.273)+.094*g(t,8.962,.196)
 x+=.044*g(t,.282,.277)
 
 let target=V(x,y+.031*shake,z)
 let eye=V(R*sin(az)*cos(el),R*sin(el),R*cos(az)*cos(el)).add(target)
 let angle=80.3-7.81*first+.28*rise+centre*(1-rise)*(4.7+1.6*g(t,2.966,.52)-.91*g(t,.78,.344)-2.15*g(t,11.876,1.46))
 angle+=4.4*g(t,6.121,.181)
 angle=mix(angle,74.4+7.61*g(t,6.11,.221)+4.8*g(t,7.27,.14),parts)
 angle+=5.84*g(t,7.969,.153)
 let ap=.039+parts*.021,focus=R-.426-.161*parts
 let offset=.076-.073*parts-.032*rise
 if(isSignal&&t>6.70&&t<7.4){
   let s=step(t,6.73,7.322),q=pow(sat((t-6.745)/.582),2.20)
   let aim=tv.localToWorld(V(sx,0,-.669))
   eye.lerp(aim.clone().add(V(.133,0,.079)),q)
   target.lerp(aim,s);bank=mix(bank,-.594,q)
   ap*=1-q;offset*=1-s;focus=eye.distanceTo(target)
 }else if(isSignal&&t>=9.85){
   let s=step(t,9.878,10.309),q=pow(sat((t-9.889)/.425),2.19)
   let aim=speakers[1].cone.localToWorld(V(0,0,.501))
   eye.lerp(aim.clone().add(V(-.014,0,.053)),q)
   target.lerp(aim,s);bank=mix(bank,.443,s)
   ap*=1-q;offset*=1-s;focus=eye.distanceTo(target)
 }
 return {eye,target,bank,angle,ap,focus,offset}
}


// Portrait blocking for Signal Run. The 3D assets, timing and screen cards
// live in the original production. Everything here is local to this edition.
const destination=[
 [-1.479,2.638,-.644,.656,.049,.142,.082],
 [1.451,2.714,-.63,.661,.057,-.167,-.085],
 [-1.377,.345,-.169,.651,.006,.134,-.081],
 [1.429,.46,-.281,.602,.037,-.162,.078],
 [.08,-1.968,.738,.836,-.032,-.182,.061]]
function swarm(t){
 intro(t)
 const join=step(t,1.628,1.982), dive=pow(sat((t-2.195)/.351),2.356)
 const land=[.099,.554,.923,1.239,1.493]
 for(let [i,{plane:o,f}] of flight.entries()){
   const [X,Y,Z,scale,A,B,C]=destination[i],dt=t-land[i],q=i%2?-1:1
   const incoming=i===0?.077*(1-step(t,-.024,.091)):sat(-dt/.216)**1.37
   const cleared=i===4?0:step(t,land[i+1]-.144,land[i+1]+.119)
   const bounce=dt<0?0:exp(-dt*13)*sin(dt*29),landed=step(t,1.618-(4-i)*.024,1.966+(i%2)*.043)
   let x=.066+incoming*q*5.679+.093*sin(t*4.46)-.097*bounce
   let y=incoming*(i===0?1.06:i===3?6.24:-5.659)+bounce*.185+.17
   let z=.313-incoming*.619
   let prev=V(x,y,z).lerp(V(3.63*(i%2?1:-1),i<2?3.18:-2.718,-3.836-.55*i),cleared)
   prev.lerp(V(X,Y+.058*sin(i+t*5),Z),landed)
   o.position.copy(prev);o.scale.setScalar(mix(1-.175*cleared,scale,landed))
   let free=1-cleared
   o.rotation.set(mix(.119*cos(4.72*t)+q*.77*incoming-.212*cleared,A,landed),
       mix(q*(.26-.84*dt)*free+.894*q*incoming+.57*q*cleared,B,landed),
       mix(q*(.154-.482*dt)*free+.779*q*incoming+q*.415*cleared,C,landed))
   f.gain.value=(1+.284*bounce)*(1-.54*cleared*(1-landed));f.glitch.value=.256*g(dt,-.042,.034)
 }
 for(let {put,j,a,R,z,s,k,v} of airsets){
   let u=a+t*.36*v
   dummy.position.set(cos(u)*R*.794,sin(u)*R*.757,z+t*3.1)
   dummy.rotation.set(k+t*v,k*.47-t*v,u+.58*t)
   dummy.scale.setScalar(.8*s);dummy.updateMatrix();put(j,dummy.matrix);if(j===51)put(null)
 }
 let pivot=flight[4].plane.localToWorld(V(sx,0,1.388))
 let eye=V(.107*sin(6*t),.782*cos(t*4.88),7.844+.376*sin(t*4.75)).lerp(V(0,.71,9.117),join)
 let target=V(0,.209,.704).lerp(V(0,.069,0),join)
 target.lerp(pivot,step(t,2.212,2.53))
 eye.lerp(pivot.clone().add(V(-.078,.011,.233)),dive)
 dome.position.copy(eye)
 let focus=eye.distanceTo(target)-.944*(1-dive)
 return {eye,target,focus,bank:.044*cos(6*t)*(1-join)+.164*dive,angle:68.9,offset:(.08-.034*join)*(1-dive),ap:.057*(1-dive)}
}
// Two high rails of signal lights cross the top of the taller frame.
const canopy=group(city)
for(let q of [-1,1]){
 for(let k=0;k<12;k++){
  let z=12-6.998*k
  box(canopy,steel,4.163*q,8.805,z,.214,.296,6.936)
  box(canopy,k%2?aqua:ivory,4.158*q,8.664,z,.098,.056,5.652)
  box(canopy,rail,4.081*q,6.902,z,.225,4.095,.177)
  box(canopy,chrome,2.952*q,8.054,z,2.852,.115,.115).rotation.z=q*.494
  box(canopy,k%2?hot:aqua,2.936*q,8.002,z+.085,2.808,.059,.046).rotation.z=q*.494
 }
}
bake(canopy)
function circuit(t){
 street(t)
 const i=Math.max(0,G.findLastIndex(k=>t>k-.113)),at=G[i],dt=t-at,next=G[i+1]||5.58
 const s=sat((dt+.113)/(next-at)),a=sin((i+s)*PI)
 let z=-i*14+10.194-14*(.173*s+.827*pow(s,4.496))
 let x=.744*a,y=2.613-1.026*sin(s*PI)
 let pull=step(s,.48,.96),angle=80.3+3.01*sin(s*PI)
 if(i===3){z=-42+10.19-3.994*step(t,5.074,5.456);x=.053;y=2.632;pull=0;angle=80.3}
 let eye=V(x,y,z),target=V(0,mix(2.932,2.574+.358*step(s,.82,1),pull),-14*(i+pull))
 glide.position.set(x,1.126,z-4.25)
 for(let [j,o] of posts.entries()){
  let k=step(t,G[j]+.265*(G[j+1]-G[j]||1),G[j]+.68*(G[j+1]-G[j]||1))
  o.position.y=3.04+(j===3?9.13*(1-step(t,4.903,5.163)):3.56*k)
  if(j===3)o.visible=t>4.882
 }
 return {eye,target,bank:-.089*a,angle,offset:.082,ap:.046,focus:Math.max(4,eye.distanceTo(target))}
}
function soundstage(t){
 show(t)
 let u=step(t,7.327,7.75),tilt=step(t,7.53,8.653),v=step(t,8.565,8.862),z=step(t,9.107,9.329)
 movie.position.set(.007,-.091-8.52*v,.06)
 movie.rotation.set(.028,-.096+.082*tilt,-.08+.142*tilt)
 head.position.set(0,7.865*(1-v),.86)
 for(let {fixture,j,k,lamp} of lights){
    let h=step(t,8.358+.037*k,8.798+.027*k)
    fixture.position.set(mix(j*3.482,(k-1)*2.12,h),mix(2.921*(k-1),j*2.628,h),-2.319+2.318*h)
    fixture.rotation.set(.193*j*h,-j*(.61-.49*h)-h*(k-1)*.172,.075*j*(k-1))
    fixture.scale.setScalar(.794)
    lamp.color.set(0xffc363).multiplyScalar(.042+step(t,8.665+k*.05,8.825+k*.052)*(1.943+z*4.324))
 }
 let start=movie.localToWorld(V(1.598,-.213,2.828))
 let target=movie.localToWorld(V(1.598,-.213,2.383)).lerp(V(-.138,.244-.51*tilt+.24*v,.708),u)
 let eye=start.clone().lerp(V(-2.526+2.798*tilt-.28*v,.867-1.589*tilt+1.079*v,8.664-1.547*tilt+1.849*v),u)
 let end=lights[4].fixture.localToWorld(V(0,0,1.047))
 target.lerp(end,z);eye.lerp(end.clone().add(V(0,.061,.49)),z*z)
 return {eye,target,bank:-.41*(1-u)+.094-.182*tilt+.081*v,angle:73+3*v,offset:.045*u*(1-z),ap:.032*u*(1-z)}
}
bank.scale.x=.523
bank.position.y=-1.52
header.scale.set(.657,.984,1)
for(let {casing} of endcards){
 // The aerials fold down inside the two-tier rack.
 for(let o of casing.children[1].children) if(o.isGroup&&o.position.y===1.5) o.scale.y=.148
}
const brackets=group(wall)
for(let q of [-1,1]){
 box(brackets,graph,q*4.745,-.43,-.878,.42,7.697,1.582,.097)
 box(brackets,hot,q*4.761,-.45,.086,.092,7.225,.083)
}
box(brackets,steel,0,-.669,0,9.54,.164,2.112,.052)
box(brackets,ivory,0,-.676,1.079,8.771,.04,.05)
bake(brackets)
function rack(t){
 outro(t)
 const u=step(t,10.299,10.562),rackIn=step(t,10.534,10.962),pan=step(t,10.683,11.535),settle=step(t,11.332,11.698)
 header.position.set(0,4.321+.062*sin(t*4),.894)
 for(let [i,{casing:o,f}] of endcards.entries()){
  let lag=[10.676,10.948,11.205,11.477][i],s=step(t,lag-.234,lag),dt=Math.max(0,t-lag)
  let q=i%2?1:-1,knock=sin(dt*24)*exp(-dt*11)
  let y=i<2?1.025:-2.416
  o.position.set(q*(2.236+6.384*(1-s)-.162*knock),y+.469*(1-s)+.074*knock,.291+3.118*(1-s)+.236*knock)
  o.rotation.set(.371*(1-s),-.059*q-.787*q*(1-s),q*(.313*(1-s)+.037*knock))
  f.gain.value=(1+.344*knock)*s
  f.glitch.value=.524*g(t,lag-.046,.043)
 }
 let eye=V(-1.884,4.34,1.688).lerp(V(-.281,4.38,11.312),u)
 let target=V(-1.884*(1-u),4.34,1.472)
 eye.lerp(V(-1.459+pan*3.042,2.174-1.909*pan,13.691),rackIn)
 target.lerp(V(-.409+.798*pan,1.645-1.165*pan,.501),rackIn)
 eye.lerp(V(.483*sin(t*4),1.349,14.313-1.071*(t-12)),settle)
 target.lerp(V(0,.726,.514),settle)
 return {eye,target,bank:.14*(1-u)+.029*(1-settle)*(1-2*pan),angle:77.123,offset:.051*u,ap:.034*u}
}
function signalShot(t){
 const N=t<2.539?0:t<5.432?1:t<7.321?2:t<9.316?3:t<10.306?2:4
 for(let [i,list] of [[0,[sky]],[1,[city]],[2,[shaft,build,tv,flecks]],[3,[studio]],[4,[wall]]])for(let o of list)o.visible=i===N
 scene.background.set(0x070b12);scene.fog.color.set(0x0e1821);scene.fog.density=.035
 key.intensity=2.21;fill.intensity=.719;rim.intensity=3.85;rim.color.set(0x9fe5ff);kick.intensity=2.07;scene.environmentIntensity=.66
 cam.fov=39;plasma.intensity=0
 return [swarm,circuit,frameTube,soundstage,rack][N](t)
}


function vertical(t,dx,dy,jx,jy){
 let shot=isSignal?signalShot(t):frameTube(t)
 let {eye,target,bank,angle,ap,focus,offset}=shot
 cam.position.copy(eye);cam.up.set(0,1,0)
 cam.fov=angle;cam.aspect=9/16;cam.lookAt(target);cam.rotateZ(bank)
 let d=Math.max(.16,focus??eye.distanceTo(target))
 cam.translateX(dx*ap);cam.translateY(dy*ap)
 cam.updateProjectionMatrix()
 let e=cam.projectionMatrix.elements
 e[8]+=-dx*ap*e[0]/d+jx*2/W
 e[9]+=-dy*ap*e[5]/d+jy*2/H-(offset||0)
 cam.updateMatrixWorld()
}

let rt=()=>new T.WebGLRenderTarget(W,H,{type:T.HalfFloatType}),raw=rt(),acc=rt(),
 bloom=new UnrealBloomPass(new T.Vector2(W*.6,H*.6),.105,.17,1.04),flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
function pass(body,tex,extra={}){
 let mat=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{img:{value:tex},k:{value:1}},vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`varying vec2 v;uniform sampler2D img;uniform float k;`+body,...extra})
 return new T.Mesh(new T.PlaneGeometry(2,2),mat)
}
let add=pass('void main(){gl_FragColor=vec4(k*texture2D(img,v).rgb,1.);}',raw.texture,{transparent:true,blending:T.AdditiveBlending})
let finish=pass(`
float noise(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
void main(){
 vec2 u=v-.5;float r=dot(u,u);
 vec2 p=u*(.982+.051*r)+.5,d=u*r*.003;
 vec3 c=vec3(texture2D(img,p+d).r,texture2D(img,p).g,texture2D(img,p-d).b);
 c=max(vec3(0.),c-.012)*(1.-1.21*r);
 c=c*(2.14*c+.089)/(c*(2.05*c+.65)+.199);
 c=pow(clamp(c,0.,1.),vec3(.4545));
 c=c*vec3(1.,.992,.974)+vec3(.015,.021,.032);
 float shutter=1.-smoothstep(.0,.051,abs(k-8.401));
 c*=1.-.86*shutter*smoothstep(.22,.38,abs(u.y)+shutter*.24);
 c+=.019*(noise(gl_FragCoord.xy+k*39.)-.5);
 float flash=pow(max(0.,1.-abs(k-7.321)*14.),2.)+.54*pow(max(0.,1.-abs(k-9.314)*15.),2.);
 c=mix(c,vec3(1.,.945,.84),flash);
 gl_FragColor=vec4(c,1.);
}`,acc.texture)
gl.autoClear=false
// Output time -> film time. Monotone cubic through timing.json keys, so holds slow down and dives keep their pace.
const K=timing.keys,KT=K.map(k=>k[0]),KV=K.map(k=>k[1]),dur=timing.duration
const KS=(()=>{let d=KT.slice(1).map((x,i)=>(KV[i+1]-KV[i])/(x-KT[i])),m=KT.map((_,i)=>i===0?d[0]:i===KT.length-1?d[i-1]:(d[i-1]*d[i]<=0?0:(d[i-1]+d[i])/2))
 for(let i=0;i<d.length;i++){if(!d[i]){m[i]=m[i+1]=0;continue}let a=m[i]/d[i],b=m[i+1]/d[i],h=a*a+b*b;if(h>9){let k=3/Math.sqrt(h);m[i]=k*a*d[i];m[i+1]=k*b*d[i]}}return m})()
function warp(T){
 T=Math.min(dur,Math.max(0,T));let i=Math.max(0,Math.min(KT.length-2,KT.findLastIndex(x=>x<=T)))
 let h=KT[i+1]-KT[i],s=(T-KT[i])/h,s2=s*s,s3=s2*s
 return (2*s3-3*s2+1)*KV[i]+(s3-2*s2+s)*h*KS[i]+(-2*s3+3*s2)*KV[i+1]+(s3-s2)*h*KS[i+1]
}
window.filmDuration=dur;window.warp=warp
window.frame=(T,n,video)=>{
 const t=warp(T),speed=Math.max(.05,(warp(T+.005)-warp(T-.005))/.01)
 gl.setRenderTarget(acc);gl.clear()
 for(let i=0;i<n;i++){
 let h=(i+.5)/n-.5,a=i*2.39996+.61,l=n===1?0:sqrt((i+.5)/n)
 vertical(t+h*speed*((t<1.6||t>10.33||t>2.417&&t<2.6)?.009:.013),l*cos(a),l*sin(a),h,n===1?0:((i*.618+.5)%1)-.5)
 gl.setRenderTarget(raw);gl.clear();gl.render(scene,cam)
 gl.setRenderTarget(acc);add.material.uniforms.k.value=1/n;gl.render(add,flat)
 }
 bloom.render(gl,null,acc)
 gl.setRenderTarget(null);gl.clear();finish.material.uniforms.k.value=t;gl.render(finish,flat)
 if(video==='live')return
 return gl.domElement.toDataURL(video?'image/jpeg':'image/png',.985).split(',')[1]
}
window.ready=true
window.dispatchEvent(new Event('filmready'))

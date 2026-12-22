/* 3D touches for the planner: progress ring, 20 -> 25 staircase, app icons and fly-through transitions.
   Plain WebGL, no libraries. index.html works without this file; it only adds to it. */
(function(){
'use strict';
let gl,cv,prog,U={},dead=false,views=[],raf=0,last=0,flying=null,io=null;
const PI=Math.PI,sin=Math.sin,cos=Math.cos,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const easeOut=t=>1-Math.pow(1-t,3),easeIO=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- matrices (column major) ---- */
const I=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const mul=(a,b)=>{const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;};
const T=(x,y,z)=>[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1],Sc=(x,y=x,z=x)=>[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1];
const RX=a=>[1,0,0,0,0,cos(a),sin(a),0,0,-sin(a),cos(a),0,0,0,0,1],RY=a=>[cos(a),0,-sin(a),0,0,1,0,0,sin(a),0,cos(a),0,0,0,0,1],RZ=a=>[cos(a),sin(a),0,0,-sin(a),cos(a),0,0,0,0,1,0,0,0,0,1];
const M=(...m)=>m.reduce(mul);
const persp=(fov,asp,n,f)=>{const t=1/Math.tan(fov/2);return[t/asp,0,0,0,0,t,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0];};

/* ---- shader: metal, wood and rubber lit by a made-up photo studio ---- */
const VS=`attribute vec3 p,n;uniform mat4 P,M;varying vec3 vn,vp,op,on;void main(){vec4 w=M*vec4(p,1.);vp=w.xyz;vn=mat3(M)*n;op=p;on=n;gl_Position=P*w;}`;
const FS=`precision highp float;varying vec3 vn,vp,op,on;uniform vec3 C;uniform vec4 Q;uniform vec4 X;uniform sampler2D S;uniform float A;
float lamp(vec3 d,vec3 l,float c,float k){return smoothstep(c-k,c+k*.6,dot(d,normalize(l)));}
vec3 env(vec3 d,float r){float k=.03+r*.55;
 vec3 c=mix(vec3(.015,.018,.02),vec3(.17,.17,.18),smoothstep(-.7,1.,d.y));
 c+=vec3(2.6,2.45,2.15)*lamp(d,vec3(-.45,.85,.5),.86,k);
 c+=vec3(1.1,1.2,1.4)*lamp(d,vec3(-1.,.05,.25),.93,k*.8);
 c+=vec3(1.7,1.4,1.)*lamp(d,vec3(.95,.3,.3),.92,k*.8);
 c+=vec3(.55,.53,.5)*lamp(d,vec3(.15,.2,1.),.8,k+.15);
 c+=vec3(.5,.42,.3)*lamp(d,vec3(.2,-.9,.4),.9,k);
 return c;}
void main(){vec3 n=normalize(vn),v=normalize(-vp),b=C;if(dot(n,v)<0.)n=-n;
 float metal=Q.x,rough=Q.y,coat=Q.z;
 if(Q.w>0.){float a=atan(op.y,op.z)*14.,x=op.x*42.;n=normalize(n+Q.w*vec3(sin(x+a)*.5,cos(x-a)*.4,sin(x-a)*.4));}
 if(X.x>0.&&abs(on.z)>.5){vec4 t=texture2D(S,op.xy*X.xy+X.zw);b=t.rgb*t.rgb;}
 vec3 r=reflect(-v,n);float f=pow(1.-max(dot(n,v),0.),5.);
 vec3 dif=b*(vec3(.16,.17,.19)+vec3(1.25,1.2,1.1)*max(dot(n,normalize(vec3(-.45,.85,.6))),0.)+vec3(.35)*max(dot(n,normalize(vec3(.4,.1,1.))),0.));
 vec3 c=mix(dif,env(r,rough)*mix(b,vec3(1.),f),metal);
 c+=(1.-metal)*coat*env(r,rough)*(.05+.95*f);
 c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
 c=pow(clamp(c,0.,1.),vec3(1./2.2));gl_FragColor=vec4(c*A,A);}`;

function init(){
  if(gl)return !dead;
  cv=document.createElement('canvas');
  const o={alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:false};
  try{gl=cv.getContext('webgl',o)||cv.getContext('experimental-webgl',o);}catch(e){}
  if(!gl){dead=true;return false;}
  const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(x)||'shader');return x;};
  try{
    prog=gl.createProgram();gl.attachShader(prog,sh(gl.VERTEX_SHADER,VS));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,FS));
    gl.bindAttribLocation(prog,0,'p');gl.bindAttribLocation(prog,1,'n');gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error('link');
  }catch(e){dead=true;return false;}
  gl.useProgram(prog);['P','M','C','Q','X','S','A'].forEach(k=>U[k]=gl.getUniformLocation(prog,k));
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);
  // If the phone takes the graphics memory back, fall back to the flat version.
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();dead=true;if(flying)flying.end();off();document.documentElement.classList.remove('g3on');});
  return true;
}

/* ---- meshes: flat arrays of x,y,z,nx,ny,nz ---- */
const mesh=a=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.STATIC_DRAW);return{b,n:a.length/6};};
const quad=(o,a,b,c,d)=>{o.push(...a,...b,...c,...a,...c,...d);};
function grid(nu,nv,f){const o=[],R=[];for(let i=0;i<=nu;i++){R[i]=[];for(let j=0;j<=nv;j++)R[i][j]=f(i/nu,j/nv);}for(let i=0;i<nu;i++)for(let j=0;j<nv;j++)quad(o,R[i][j],R[i+1][j],R[i+1][j+1],R[i][j+1]);return o;}
function arc(R,r,a0,sweep,seg){ // part of a torus, clockwise from a0, round ends
  const at=(a,b)=>{const n=[cos(b)*cos(a),cos(b)*sin(a),sin(b)];return[cos(a)*R+n[0]*r,sin(a)*R+n[1]*r,n[2]*r,...n];};
  let o=grid(seg,16,(u,v)=>at(a0-u*sweep,v*2*PI));
  if(sweep<2*PI-.01)[[a0,1],[a0-sweep,-1]].forEach(([a,s])=>{const c=[cos(a)*R,sin(a)*R,0],t=[-sin(a)*s,cos(a)*s,0];
    o=o.concat(grid(6,16,(u,v)=>{const q=u*PI/2,b=v*2*PI,e=[cos(b)*cos(a),cos(b)*sin(a),sin(b)],n=[0,1,2].map(i=>e[i]*cos(q)+t[i]*sin(q));return[...n.map((x,i)=>c[i]+x*r),...n];}));});
  return o;
}
function lathe(pts,seg,axis){ // pts: [along, radius]; axis 'x' or 'z'
  let o=[];
  for(let i=0;i<pts.length-1;i++){const[a,b]=[pts[i],pts[i+1]],dx=b[0]-a[0],dr=b[1]-a[1],l=Math.hypot(dx,dr)||1,nx=-dr/l,nr=dx/l;
    o=o.concat(grid(1,seg,(u,v)=>{const x=mix(a[0],b[0],u),r=mix(a[1],b[1],u),t=v*2*PI,c=cos(t),s=sin(t);return axis==='x'?[x,r*c,r*s,nx,nr*c,nr*s]:[r*c,r*s,x,nr*c,nr*s,nx];}));}
  return o;
}
function rbox(w,h,d,b){ // box with rounded edges, centred
  const H=[w/2,h/2,d/2];b=Math.min(b,...H);let o=[];
  const line=x=>[-x,-x+b*.25,-x+b*.6,-x+b,x-b,x-b*.6,x-b*.25,x];
  [[0,1,2],[1,2,0],[2,0,1]].forEach(([i,j,k])=>[-1,1].forEach(s=>{const A=line(H[i]),B=line(H[j]);
    const pt=(u,v)=>{const p=[];p[i]=u;p[j]=v;p[k]=s*H[k];const q=p.map((x,m)=>clamp(x,-(H[m]-b),H[m]-b)),e=p.map((x,m)=>x-q[m]),l=Math.hypot(...e)||1,n=e.map(x=>x/l);return[...q.map((x,m)=>x+n[m]*b),...n];};
    for(let x=0;x<7;x++)for(let y=0;y<7;y++)quad(o,pt(A[x],B[y]),pt(A[x+1],B[y]),pt(A[x+1],B[y+1]),pt(A[x],B[y+1]));}));
  return o;
}
function star(R,r,d){const o=[],P=[];for(let i=0;i<10;i++){const a=PI/2+i*PI/5,q=i%2?r:R;P.push([cos(a)*q,sin(a)*q,0]);}
  for(let i=0;i<10;i++)[1,-1].forEach(s=>{const a=P[i],b=P[(i+1)%10],c=[0,0,d*s],u=b.map((x,k)=>x-a[k]),v=c.map((x,k)=>x-a[k]);let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];const l=Math.hypot(...n)*(n[2]*s<0?-1:1);n=n.map(x=>x/l);o.push(...a,...n,...b,...n,...c,...n);});return o;}
const G={},geo=(k,f)=>G[k]||(G[k]=mesh(f()));
const ball=()=>geo('ball',()=>grid(18,24,(u,v)=>{const a=u*PI,b=v*2*PI,n=[sin(a)*cos(b),cos(a),sin(a)*sin(b)];return[...n,...n];}));
const cube=()=>geo('cube',()=>rbox(1,1,1,.02));

/* ---- textures drawn once on a hidden canvas ---- */
const TX={};
function tex(k,size,paint){
  if(TX[k])return TX[k];
  const c=document.createElement('canvas');c.width=c.height=size;paint(c.getContext('2d'),size);
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);
  gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  return TX[k]=t;
}
const plateTex=()=>tex('plate',1024,(g,s)=>{
  const m=s/2;g.fillStyle='#123c9e';g.fillRect(0,0,s,s);
  let z=5;const rnd=()=>(z=z*16807%2147483647)/2147483647;
  for(let r=s*.13;r<s*.5;r+=2.2){g.strokeStyle=rnd()<.5?`rgba(0,8,40,${rnd()*.32})`:`rgba(120,170,255,${rnd()*.13})`;g.lineWidth=1.4;g.beginPath();g.arc(m,m,r,0,7);g.stroke();}
  for(let i=0;i<90;i++){const a=rnd()*7,r=s*(.17+rnd()*.3);g.strokeStyle=`rgba(200,220,255,${rnd()*.16})`;g.lineWidth=.8+rnd();g.beginPath();g.arc(m,m,r,a,a+.05+rnd()*.25);g.stroke();}
  g.strokeStyle='#c9d8f6';g.lineWidth=6;g.beginPath();g.arc(m,m,s*.462,0,7);g.stroke();
  g.fillStyle='#f4f8ff';g.textAlign='center';g.textBaseline='middle';
  const round=(t,r,a0,step,flip,f)=>{g.font=f;[...t].forEach((c,i)=>{const a=a0+(i-(t.length-1)/2)*step*(flip?-1:1);g.save();g.translate(m+cos(a)*r,m+sin(a)*r);g.rotate(a+(flip?-PI/2:PI/2));g.fillText(c,0,0);g.restore();});};
  round('COMEBACK',s*.335,-PI/2,.225,false,'900 104px Arial,sans-serif');round('45 LB',s*.335,PI/2,.2,true,'900 104px Arial,sans-serif');
});
const woodTex=()=>tex('wood',1024,(g,s)=>{
  // covers x -2.6..2.6, y -2.6..2.6 with the sound hole in the middle (body is shifted by -0.45)
  const u=s/6.4,X=s/2,Y=s*.42;let q=g.createRadialGradient(X,Y+u*.5,u*.4,X,Y+u*.7,u*2.75);
  q.addColorStop(0,'#b2612c');q.addColorStop(.42,'#8e4019');q.addColorStop(.74,'#4d190c');q.addColorStop(1,'#140504');g.fillStyle=q;g.fillRect(0,0,s,s);
  let z=9;const rnd=()=>(z=z*16807%2147483647)/2147483647;
  for(let i=0;i<420;i++){const x=rnd()*s,w=rnd()*16-4,a=rnd()*.2;g.strokeStyle=rnd()<.6?`rgba(40,10,4,${a+.03})`:`rgba(255,190,110,${a})`;g.lineWidth=.8+rnd()*3;g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+w,s*.3,x-w*2,s*.6,x+w,s);g.stroke();}
  for(let i=0;i<360;i++){const a=i*PI/180,h=178+34*sin(i*.21)+46*sin(i*.083+1);g.strokeStyle=`hsl(${h},${42+16*sin(i*.9)}%,${36+13*sin(i*1.3)+9*sin(i*.37)}%)`;g.lineWidth=u*.13;g.beginPath();g.arc(X,Y,u*.67,a,a+.022);g.stroke();}
  [[.585,.016,'#f3e6c8'],[.755,.016,'#f3e6c8'],[.8,.03,'#170604'],[.55,.03,'#170604']].forEach(([r,w,c])=>{g.strokeStyle=c;g.lineWidth=u*w;g.beginPath();g.arc(X,Y,u*r,0,7);g.stroke();});
});

/* ---- drawing ---- */
const GOLD={c:[1,.71,.24],m:1,r:.16},SGOLD={c:[1,.71,.24],m:.75,r:.5,k:.6},PINE={c:[.006,.062,.03],m:0,r:.14,k:1.1},CHROME={c:[.86,.88,.92],m:1,r:.1},STEEL={c:[.62,.65,.7],m:1,r:.28},INK={c:[.022,.03,.03],m:0,r:.12,k:1},RUBBER={c:[.028,.03,.036],m:0,r:.45,k:.7},EBONY={c:[.03,.017,.012],m:0,r:.3,k:.6},CREAM={c:[.8,.72,.55],m:0,r:.4,k:.4},BLUE={c:[.03,.15,.78],m:0,r:.25,k:1};
let cam;
function draw(g,m,q){
  gl.bindBuffer(gl.ARRAY_BUFFER,g.b);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
  gl.uniformMatrix4fv(U.M,false,cam?mul(cam,m):m);gl.uniform3fv(U.C,q.c);gl.uniform4f(U.Q,q.m,q.r,q.k||0,q.bump||0);gl.uniform1f(U.A,q.a==null?1:q.a);
  if(q.t){gl.bindTexture(gl.TEXTURE_2D,q.t);gl.uniform4fv(U.X,q.x);}else gl.uniform4f(U.X,0,0,0,0);
  gl.drawArrays(gl.TRIANGLES,0,g.n);
}
function begin(w,h,fov){
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix4fv(U.P,false,persp(fov,w/h,.04,60));cam=null;
}

/* ---- models ---- */
function drawPlate(m,discA){
  const g=geo('plate',()=>lathe([[-.2,.3],[-.2,.62],[-.13,.68],[-.13,1.86],[-.2,1.94],[-.2,2.2],[-.14,2.28],[.14,2.28],[.2,2.2],[.2,1.94],[.13,1.86],[.13,.68],[.2,.62],[.2,.3]].map(([z,r])=>[z,r]).reverse(),120,'z'));
  draw(g,m,{c:[.008,.05,.3],m:0,r:.34,k:.8,t:plateTex(),x:[1/4.6,1/4.6,.5,.5]});
  draw(geo('sleeve',()=>lathe([[.24,.4],[.24,.3],[-.24,.3],[-.24,.4],[.24,.4]],72,'z')),m,CHROME);
  if(discA>0)draw(geo('disc',()=>lathe([[0,0],[0,.31]].reverse(),48,'z')),m,{c:[.004,.006,.014],m:0,r:1,a:discA});
}
function outline(){ // acoustic body, right side bottom to top, then mirrored; origin is the sound hole
  const R=[[0,-3],[.95,-2.9],[1.68,-2.42],[1.95,-1.65],[1.74,-.88],[1.27,-.28],[1.18,.02],[1.36,.5],[1.38,.95],[1.02,1.4],[.46,1.54],[0,1.56]],P=[];
  const pts=R.concat(R.slice(1,-1).reverse().map(([x,y])=>[-x,y])),n=pts.length,at=i=>pts[(i+n)%n];
  for(let i=0;i<n;i++)for(let s=0;s<8;s++){const t=s/8,[a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)];P.push([0,1].map(k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t)));}
  return P;
}
function bodyMesh(){
  const P=outline(),n=P.length,o=[],D=-.95,hole=.5;
  const N=P.map((p,i)=>{const a=P[(i-1+n)%n],b=P[(i+1)%n],l=Math.hypot(b[0]-a[0],b[1]-a[1]);return[(b[1]-a[1])/l,-(b[0]-a[0])/l];});
  for(let i=0;i<n;i++){const j=(i+1)%n,r=(k,e,z,nz)=>{const s=Math.sqrt(1-nz*nz);return[P[k][0]-N[k][0]*e,P[k][1]-N[k][1]*e,z,N[k][0]*s,N[k][1]*s,nz];};
    const h=(k,z,nn)=>{const l=Math.hypot(...P[k]);return[P[k][0]/l*hole,P[k][1]/l*hole,z,...nn(P[k][0]/l,P[k][1]/l)];};
    quad(o,h(i,0,()=>[0,0,1]),r(i,.06,0,1),r(j,.06,0,1),h(j,0,()=>[0,0,1]));
    quad(o,r(i,.06,0,1),r(i,.018,-.018,.7),r(j,.018,-.018,.7),r(j,.06,0,1));
    quad(o,r(i,.018,-.018,.7),r(i,0,-.06,0),r(j,0,-.06,0),r(j,.018,-.018,.7));
    quad(o,r(i,0,-.06,0),r(i,0,D,0),r(j,0,D,0),r(j,0,-.06,0));
    quad(o,h(i,0,(x,y)=>[-x,-y,0]),h(j,0,(x,y)=>[-x,-y,0]),h(j,-.1,(x,y)=>[-x,-y,0]),h(i,-.1,(x,y)=>[-x,-y,0]));}
  return o;
}
function backMesh(){const P=outline(),o=[];for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];o.push(0,0,-.95,0,0,-1,b[0],b[1],-.95,0,0,-1,a[0],a[1],-.95,0,0,-1);}return o;}
function drawGuitar(m,discA,back,sa=1){
  draw(geo('body',bodyMesh),m,{c:[.13,.03,.015],m:0,r:.14,k:1.2,t:woodTex(),x:[1/6.4,1/6.4,.5,.58]});
  if(back)draw(geo('back',backMesh),m,{c:[.13,.03,.015],m:0,r:.16,k:1.2});
  const B=(x,y,z,w,h,d,q)=>draw(cube(),M(m,T(x,y,z),Sc(w,h,d)),q),nut=5.3,br=-1.75,len=nut-br;
  B(0,3.1,-.05,.46,5.1,.3,{c:[.09,.025,.013],m:0,r:.2,k:1});B(0,2.98,.09,.47,4.66,.08,EBONY);
  for(let i=1;i<=17;i++){const y=nut-len*(1-Math.pow(2,-i/12));if(y>.72)B(0,y,.135,.46,.022,.02,STEEL);}
  [3,5,7,9,12,15].forEach(i=>{const y=nut-len*(1-Math.pow(2,-(i-.5)/12));draw(ball(),M(m,T(0,y,.125),Sc(.045,.045,.012)),CREAM);});
  B(0,nut,.14,.47,.05,.06,CREAM);
  B(0,5.98,-.08,.66,1.3,.16,{c:[.05,.013,.008],m:0,r:.16,k:1.2});
  for(let i=0;i<6;i++){const s=i<3?-1:1,y=5.6+(i%3)*.38;draw(ball(),M(m,T(s*.46,y,-.08),Sc(.1,.075,.06)),GOLD);draw(ball(),M(m,T(s*.2,y,.03),Sc(.04,.04,.07)),GOLD);}
  B(0,br,.05,1.25,.24,.12,EBONY);B(0,br+.02,.13,.62,.035,.07,CREAM);
  if(discA>0)draw(geo('gdisc',()=>lathe([[0,0],[0,.51]].reverse(),48,'z')),M(m,T(0,0,-.09)),{c:[.006,.003,.002],m:0,r:1,a:discA});
  if(sa>0)for(let i=0;i<6;i++){const x=(i-2.5)*.082,w=.018-.0019*i;B(x,(nut+br)/2,.185,w,len,w,Object.assign({a:sa},i<4?{c:[.85,.55,.28],m:1,r:.25}:CHROME));}
}
function drawDumb(m){
  draw(geo('bar',()=>lathe([[-.75,.15],[-.6,.17],[0,.185],[.6,.17],[.75,.15]].reverse(),48,'x')),m,{c:[.8,.82,.86],m:1,r:.22,bump:.35});
  const head=geo('head',()=>lathe([[0,.0],[0,.62],[.05,.72],[.1,.76],[.42,.76],[.47,.72],[.52,.6],[.52,.44],[.47,.4],[.47,.0]].reverse(),64,'x')),ringG=geo('hring',()=>lathe([[.2,.77],[.2,.785],[.32,.785],[.32,.77]].reverse(),64,'x')),cap=geo('hcap',()=>lathe([[.46,.0],[.46,.38],[.5,.36],[.5,0]],48,'x')),col=geo('col',()=>lathe([[-.12,.15],[-.12,.27],[0,.3],[0,.15]].reverse(),48,'x'));
  [0,PI].forEach(a=>{const k=M(m,RY(a),T(.72,0,0));draw(head,k,RUBBER);draw(ringG,k,BLUE);draw(cap,k,CHROME);draw(col,k,CHROME);});
}

/* ---- the small views that live in the page ---- */
const VIEW={
  ring(v,w,h){
    begin(w,h,.5);
    v.val=v.val==null?0:v.val+(v.p-v.val)*(1-Math.exp(-v.dt*4.5));if(Math.abs(v.p-v.val)<.05)v.val=v.p;
    if(v.flip>0)v.flip=Math.max(0,v.flip-v.dt/.95);
    const fl=v.flip>0?2*PI*easeIO(1-v.flip):0;
    cam=M(T(0,0,-5),RX(-.3+.13*sin(v.t*.9)+v.my*.35),RY(.36*sin(v.t*.62+.6)+v.mx*.5+fl));
    draw(geo('track',()=>arc(1,.115,0,2*PI,90)),I(),INK);
    if(v.val>.4){const k=v.val.toFixed(1);if(v.gk!==k){if(v.g)gl.deleteBuffer(v.g.b);v.g=mesh(arc(1,.15,PI/2,Math.min(v.val,99.99)/100*2*PI,Math.max(6,Math.round(v.val*.9))));v.gk=k;}draw(v.g,I(),GOLD);}
  },
  stairs(v,w,h){
    begin(w,h,.36);
    const asp=w/h,W=.98,z=Math.max(9.2,17.4/asp),red=document.documentElement.dataset.theme==='christmas';
    cam=M(T(0,-.12,-z),RX(.36+v.my*.1),RY(-.34+.09*sin(v.t*.5)+v.mx*.25),T(0,-1.18,0));
    const pos=clamp(v.p/100)*5,cur=Math.min(4,Math.floor(pos)),H=i=>.34+i*.33;
    for(let i=0;i<5;i++)draw(geo('st'+i,()=>rbox(W-.05,H(i),1.35,.07)),T((i-2)*W,H(i)/2,0),i<cur||pos>=5?SGOLD:red?PINE:INK);
    // gold runner: how far through this year
    const f=pos-cur;if(pos<5&&f>.02){const L=(W-.05)*f;draw(cube(),M(T((cur-2.5)*W+.025+L/2,H(cur)+.012,0),Sc(L,.03,.5)),GOLD);}
    // the ball hops up from the first step to where you are
    const s=v.hop=Math.min(cur+1,(v.hop||0)+v.dt/.42),n=Math.min(cur,Math.floor(s)),q=s>=cur+1?1:s-Math.floor(s);
    let x,y;if(s>=cur+1||s<1){const e=s<1?s:1;x=(cur===0||s>=1?pos:.35);x=s<1&&cur>0?.35:pos;y=H(s<1?0:cur)+(s<1?2.2*(1-e)*(1-e)*Math.abs(cos(e*PI*1.5)):0);}
    else{const a=n-1===0?.35:n-.5,b=n===cur?pos:n+.5;x=mix(a,b,q);y=mix(H(n-1),H(n),q)+.55*sin(q*PI);}
    draw(ball(),M(T((clamp(x,.2,4.8)-2.5)*W,y+.21,.28),Sc(.2)),red?{c:[.85,.05,.07],m:.75,r:.12,k:1}:{c:[.9,.9,.95],m:1,r:.08});
    draw(geo('star',()=>star(.4,.17,.13)),M(T(2*W,H(4)+.62+.05*sin(v.t*1.4),0),RY(v.t*.9)),GOLD);
  },
  dumb(v,w,h){begin(w,h,.5);cam=M(T(0,0,-6.1),RX(.28+v.my*.3),RZ(.42),RY(.62+.5*sin(v.t*.8)+v.mx));drawDumb(I());},
  guitar(v,w,h){begin(w,h,.5);cam=M(T(0,0,-17.5),RX(-.12+v.my*.3),RZ(-.5),RY(.75*sin(v.t*.8)+v.mx),T(0,-1.7,.4));drawGuitar(I(),1,true);}
};
/* ---- trophies: one dark stand, one object, four metals ---- */
const TIER=[INK,{c:[.62,.27,.11],m:1,r:.2},{c:[.84,.87,.92],m:1,r:.13},GOLD,{c:[.42,.8,1],m:1,r:.05}];
const moonMesh=()=>grid(40,16,(u,v)=>{const a=-1.95+u*3.9+PI,r=.3*Math.pow(sin(PI*clamp(u,.004,.996)),.8)+.004,b=v*2*PI,n=[cos(b)*cos(a),cos(b)*sin(a),sin(b)];return[cos(a)*.62+n[0]*r,sin(a)*.62+n[1]*r,n[2]*r*.75,...n];});
const flameMesh=()=>{const f=(u,v)=>{const y=u*1.9,r=.56*Math.pow(sin(PI*Math.pow(clamp(u,.001,.999),.62)),.9)*(1-.25*u),a=v*2*PI,s=.2*sin(u*3.4)*u;return[cos(a)*r+s,y-.85,sin(a)*r*.8];};
  return grid(28,28,(u,v)=>{const p=f(u,v),e=.004,q=f(Math.min(1,u+e),v),w=f(u,v+e),A=q.map((x,i)=>x-p[i]),B=w.map((x,i)=>x-p[i]);let n=[A[1]*B[2]-A[2]*B[1],A[2]*B[0]-A[0]*B[2],A[0]*B[1]-A[1]*B[0]];const l=Math.hypot(...n);n=l>1e-9?n.map(x=>x/l):[0,u<.5?-1:1,0];if(n[0]*cos(v*2*PI)+n[2]*sin(v*2*PI)<-.01)n=n.map(x=>-x);return[...p,...n];});};
const flat=q=>q===INK?q:{c:q.c,m:.7,r:.5,k:.7}; // flat faces need a softer metal, or they mirror the dark
const upY=RZ(PI/2); // turns a shape made along x so that it stands up
const MODEL={
  bar(m,q,n){draw(geo('tbar',()=>lathe([[-1.35,0],[-1.35,.05],[1.35,.05],[1.35,0]].reverse(),24,'x')),M(m,T(0,.12,0)),q===INK?INK:CHROME);
    for(let i=0;i<n;i++)[-1,1].forEach(s=>draw(geo('tpl',()=>lathe([[-.07,.05],[-.07,.6],[-.04,.64],[.04,.64],[.07,.6],[.07,.05]].reverse(),56,'x')),M(m,T(s*(.72+i*.17),.12,0),Sc(1,1-i*.1,1-i*.1)),flat(q)));
    [-.42,.42].forEach(x=>draw(cube(),M(m,T(x,-.42,0),Sc(.09,1.02,.09)),INK));},
  bar1:(m,q)=>MODEL.bar(m,q,1),bar2:(m,q)=>MODEL.bar(m,q,2),bar3:(m,q)=>MODEL.bar(m,q,3),
  dumb(m,q){const k=M(m,T(0,-.05,0),RZ(.5),Sc(.62));draw(geo('bar',()=>lathe([[-.75,.15],[-.6,.17],[0,.185],[.6,.17],[.75,.15]].reverse(),48,'x')),k,q===INK?INK:CHROME);[0,PI].forEach(a=>draw(geo('thead',()=>lathe([[0,0],[0,.62],[.05,.72],[.1,.76],[.42,.76],[.47,.72],[.52,.6],[.52,.0]].reverse(),6,'x')),M(k,RY(a),T(.68,0,0)),q));},
  glove(m,q){draw(ball(),M(m,T(.04,.3,0),Sc(.62,.6,.5)),q);draw(ball(),M(m,T(-.42,.16,.22),RZ(.5),Sc(.2,.38,.22)),q);draw(geo('cuff',()=>lathe([[-.5,0],[-.5,.42],[-.4,.46],[0,.4],[.1,.36],[.1,0]].reverse(),48,'x')),M(m,T(.03,-.35,0),upY),q);draw(geo('cuffb',()=>lathe([[-.06,.44],[-.06,.475],[.06,.475],[.06,.44]].reverse(),48,'x')),M(m,T(.03,-.6,0),upY),q===INK?INK:EBONY);},
  plate(m,q){const f=flat(q);draw(geo('plate2',()=>lathe([[-.09,.13],[-.09,.3],[-.06,.33],[-.06,.7],[-.1,.74],[-.1,.88],[-.06,.92],[.06,.92],[.1,.88],[.1,.74],[.06,.7],[.06,.33],[.09,.3],[.09,.13],[-.09,.13]].reverse(),72,'z')),m,f);},
  flame(m,q){draw(geo('flame',flameMesh),m,q);},moon(m,q){draw(geo('moon',moonMesh),M(m,RZ(-.35)),q);},
  steps(m,q){const f=flat(q);for(let i=0;i<3;i++)draw(cube(),M(m,T(-.52+i*.52,-.92+(.45+i*.42)/2,0),Sc(.5,.45+i*.42,.72)),f);draw(ball(),M(m,T(.52,.53,0),Sc(.16)),q===INK?INK:CHROME);},
  coins(m,q){[[-.36,5],[.4,3],[.02,2]].forEach(([x,n],k)=>{for(let i=0;i<n;i++)draw(geo('coin',()=>lathe([[-.07,0],[-.07,.36],[-.05,.39],[.05,.39],[.07,.36],[.07,.3],[.05,.28],[.05,0]].reverse(),48,'x')),M(m,T(x+.03*sin(i*2.3+k),-.85+i*.15,(k===2?.45:-.12)+.03*cos(i*3.1)),upY),q);});},
  gem(m,q){draw(geo('gem',()=>lathe([[-.95,0],[-.05,.8],[.12,.8],[.42,.48],[.42,0]].reverse(),8,'x')),M(m,T(0,.12,0),upY),q);},
  cap(m,q){const f=flat(q);draw(geo('capb',()=>lathe([[-.42,0],[-.42,.48],[0,.52],[0,0]].reverse(),40,'x')),M(m,T(0,-.1,0),upY),f);draw(cube(),M(m,T(0,.16,0),RY(PI/4),Sc(1.35,.07,1.35)),f);draw(cube(),M(m,T(.72,-.14,.18),Sc(.035,.6,.035)),q===INK?INK:GOLD);draw(ball(),M(m,T(.72,-.46,.18),Sc(.07,.12,.07)),q===INK?INK:GOLD);},
  note(m,q){[[-.42,-.55],[.46,-.38]].forEach(([x,y])=>{draw(ball(),M(m,T(x,y,0),RZ(.4),Sc(.3,.21,.2)),q);draw(cube(),M(m,T(x+.25,y+.62,0),Sc(.08,1.2,.1)),q);});draw(cube(),M(m,T(.27,.74,0),RZ(.19),Sc(.98,.2,.12)),q);},
  guitar(m,q){const f=flat(q);const k=M(m,T(-.1,-.32,.1),RZ(-.22),Sc(.235));draw(geo('body',bodyMesh),k,f);draw(geo('back',backMesh),k,f);draw(geo('gdisc',()=>lathe([[0,0],[0,.51]].reverse(),48,'z')),M(k,T(0,0,-.09)),INK);draw(cube(),M(k,T(0,3,0),Sc(.5,5.1,.34)),q===INK?INK:EBONY);draw(cube(),M(k,T(0,5.98,-.05),Sc(.75,1.3,.25)),f);draw(cube(),M(k,T(0,-1.75,.06),Sc(1.25,.28,.16)),q===INK?INK:EBONY);},
  star(m,q){draw(geo('tstar',()=>star(.92,.4,.3)),M(m,T(0,.06,0)),q);},
  cup(m,q,top){draw(geo('cup',()=>lathe([[-.95,0],[-.95,.42],[-.86,.42],[-.8,.16],[-.5,.1],[-.36,.2],[-.2,.44],[.1,.6],[.62,.68],[.66,.7],[.66,.62],[.1,.52],[-.16,.3],[-.2,0]].reverse(),64,'x')),M(m,upY),q);[-1,1].forEach(s=>draw(geo('hand',()=>arc(.3,.055,PI*.62,PI*1.24,30)),M(m,T(s*.66,.22,0),s>0?I():RY(PI)),q));if(top)draw(geo('tstar',()=>star(.92,.4,.3)),M(m,T(0,.98,0),Sc(.42)),q);},
  crown:(m,q)=>MODEL.cup(M(m,T(0,-.1,0),Sc(.92)),q,true)
};
VIEW.tro=(v,w,h)=>{
  const q=TIER[+v.el.dataset.tier||0];if(v.spin>0)v.spin=Math.max(0,v.spin-v.dt/1.7);
  begin(w,h,.42);cam=M(T(0,.02,-7.6),RX(.2));const r=M(RY(-.42+(v.spin>0?2*PI*easeIO(1-v.spin):0)));
  draw(geo('stand',()=>lathe([[-.2,0],[-.2,.95],[-.14,1],[.08,.92],[.14,.84],[.14,0]].reverse(),64,'x')),M(T(0,-1.17,0),upY),INK);
  draw(geo('band',()=>lathe([[-.1,.985],[-.1,1.012],[0,.985],[0,.95]].reverse(),64,'x')),M(T(0,-1.17,0),upY),q);
  (MODEL[v.el.dataset.m]||MODEL.star)(M(r,T(0,-.02,0)),q);
};
const spin=el=>{const v=views.find(x=>x.el===el);if(v&&!calm()){v.spin=1;v.awake=2;kick();}};
const AWAKE=7;
function scan(root){
  if(dead||!gl)return;
  views=views.filter(v=>{if(v.el.isConnected)return true;if(io)io.unobserve(v.el);if(v.g)gl.deleteBuffer(v.g.b);return false;});
  (root||document).querySelectorAll('[data-g3]').forEach(el=>{
    let v=views.find(x=>x.el===el);const p=Number(el.dataset.p)||0,face=el.dataset.face||'';
    if(!v){
      const c=document.createElement('canvas');c.setAttribute('aria-hidden','true');el.appendChild(c);
      v={el,c,x:c.getContext('2d'),type:el.dataset.g3,p,face,t:Math.random()*2,mx:0,my:0,tx:0,ty:0,dt:0,awake:AWAKE,see:true};
      if(v.type==='tro'){v.still=true;v.awake=0;}
      if(calm()){v.val=p;v.hop=99;v.t=.8;}
      views.push(v);if(io)io.observe(el);v.dirty=true;
    }else if(v.p!==p||v.face!==face){if(v.face!==face&&!calm())v.flip=1;v.p=p;v.face=face;if(!v.still)v.awake=AWAKE;v.dirty=true;if(calm())v.val=p;}
  });
  kick();
}
function kick(){if(!raf&&!dead&&!flying&&views.length&&!document.hidden){last=performance.now();raf=requestAnimationFrame(tick);}}
function tick(now){
  raf=0;if(dead||flying)return;
  if(now-last<30){raf=requestAnimationFrame(tick);return;} // 30 a second is smooth enough for something this small
  const dt=Math.min(.05,(now-last)/1000);last=now;let any=false;
  for(const v of views){
    if(!v.el.isConnected||!v.see)continue;
    if(!v.dirty&&v.awake<=0)continue;
    const r=v.el.getBoundingClientRect();if(!r.width)continue;v.cx=r.left+r.width/2;v.cy=r.top+r.height/2;v.w=r.width;v.h=r.height;
    v.dt=dt;v.awake-=dt;if(v.still&&!(v.spin>0))v.awake=0;if(!calm()){v.t+=dt*clamp(v.awake/1.5,0,1);v.mx+=(v.tx-v.mx)*Math.min(1,dt*6);v.my+=(v.ty-v.my)*Math.min(1,dt*6);}
    const d=Math.min(2,devicePixelRatio||1),w=Math.max(8,Math.round(v.c.clientWidth*d)),h=Math.max(8,Math.round(v.c.clientHeight*d));
    if(v.c.width!==w||v.c.height!==h){v.c.width=w;v.c.height=h;}
    VIEW[v.type](v,w,h);v.x.clearRect(0,0,w,h);v.x.drawImage(cv,0,0);v.dirty=false;
    if(v.awake>0&&!calm())any=true;
  }
  if(any)raf=requestAnimationFrame(tick);
}
function wake(f){let n=0;views.forEach(v=>{if(!v.still&&(!f||f(v))){v.awake=Math.max(v.awake,AWAKE*.5);n++;}});if(n)kick();}
function start(){
  if(!init())return false;
  if('IntersectionObserver' in window&&!io)io=new IntersectionObserver(es=>{es.forEach(e=>{const v=views.find(x=>x.el===e.target);if(v){if(e.isIntersecting&&!v.see){if(!v.still)v.awake=Math.max(v.awake,AWAKE*.6);v.dirty=true;}v.see=e.isIntersecting;}});kick();},{rootMargin:'40px'});
  if(!start.on){start.on=true;
    addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||calm())return;const near=v=>v.see&&Math.abs(e.clientX-v.cx)<v.w/2+140&&Math.abs(e.clientY-v.cy)<v.h/2+140;views.forEach(v=>{if(near(v)){v.tx=clamp((e.clientX-v.cx)/v.w,-1,1);v.ty=clamp((e.clientY-v.cy)/v.h,-1,1);}});wake(near);},{passive:true});
    addEventListener('scroll',()=>{if(calm())return;views.forEach(v=>{const r=v.el.getBoundingClientRect();if(!matchMedia('(hover:hover)').matches)v.ty=clamp((r.top+r.height/2)/innerHeight*2-1,-1,1)*-.7;});wake();},{passive:true});
    addEventListener('resize',()=>{views.forEach(v=>v.dirty=true);kick();});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){views.forEach(v=>v.dirty=true);wake();}});
  }
  return true;
}
function off(){cancelAnimationFrame(raf);raf=0;views.forEach(v=>{v.c.remove();if(io)io.unobserve(v.el);if(v.g&&!dead)gl.deleteBuffer(v.g.b);});views=[];}

/* ---- fly through a weight plate (Gym Log) or the sound hole of a guitar (Rosette) ----
   o.back: play it backwards. o.ready(): has the app loaded. o.cover(): the object fills the screen, swap what is behind. o.done() */
function fly(kind,o){
  if(dead||!gl||calm()||flying||document.hidden)return false;
  const gtr=kind==='rosette',box=document.createElement('div'),bg=document.createElement('div');
  box.className='fly';box.setAttribute('aria-hidden','true');bg.className='flybg '+(gtr?'g':'p');box.append(bg,cv);
  cancelAnimationFrame(raf);raf=0;
  let w,h;const size=()=>{const W=innerWidth,H=innerHeight,d=Math.min(devicePixelRatio||1,Math.sqrt((W>900?1.25e6:1.7e6)/(W*H)));w=Math.round(W*d);h=Math.round(H*d);};size();
  const fov=.62,asp=w/h,tan=Math.tan(fov/2),wide=asp>1;
  // how near the object must be to hide everything behind it, and to have its hole hide it
  const near=gtr?Math.min(wide?1.42/(tan*asp):1.5/tan,wide?1.1/tan:1.1/(tan*asp)):2.2/(tan*Math.hypot(1,asp)),rh=gtr?.5:.3,pass=.8*rh/(tan*Math.hypot(1,asp)),far=gtr?26:19;
  const A=o.back?430:620,B=o.back?430:560;let t0=performance.now(),phase=0,held=0,over=false,spin=0,prev=t0;
  const cover=()=>{if(!over){over=true;o.cover&&o.cover();}};
  const end=()=>{if(!flying)return;cover();flying=null;clearTimeout(guard);cv.style.cssText='';box.remove();o.done&&o.done();views.forEach(v=>v.dirty=true);wake();kick();};
  const guard=setTimeout(end,4200);flying={end};
  box.addEventListener('pointerdown',end);document.body.appendChild(box);
  // k: 0 far away, 1 fills the screen, 2 passed through the hole
  const frame=k=>{
    begin(w,h,fov);
    if(k<=1){const e=easeOut(k),d=mix(far,near*.92,e),r=1-e;bg.style.opacity=clamp(k*1.7);
      const m=gtr?M(T(r*3.2,r*-5,-d),RX(-.75*r),RY(1.5*r),RZ((wide?PI/2:0)+.9*r)):M(T(r*-2.4,r*6.5,-d),RX(1.15*r),RY(-1.25*r),RZ(2.6*r-spin));
      gtr?drawGuitar(m,1):drawPlate(m,1);
    }else{const e=k-1,q=Math.pow(e,1.25),d=near*.92*Math.pow(pass/(near*.92),q);bg.style.opacity=0;
      const m=M(T(0,0,-d),RZ((gtr?(wide?PI/2:0):-spin)+(gtr?-.35:-1.1)*q)),a=1-clamp(e*3.2);
      gtr?drawGuitar(m,a,false,1-clamp((e-.45)*2.6)):drawPlate(m,a);}
  };
  const step=now=>{
    if(!flying)return;const dt=now-prev;prev=now;
    let k;
    if(!o.back){
      if(phase===0){k=(now-t0)/A;if(k>=1){k=1;phase=1;cover();}}
      if(phase===1){k=1;held+=dt;spin+=dt*.0012;if((o.ready?o.ready():true)||held>1100){phase=2;t0=now;}}
      else if(phase===2){k=1+(now-t0)/B;if(k>=2)return end();}
    }else{
      k=2-(now-t0)/B;if(k<=1){cover();k=1-(now-t0-B)/A;if(k<=0)return end();}
    }
    frame(k);requestAnimationFrame(step);
  };
  size();frame(o.back?1.999:0);requestAnimationFrame(step);
  return true;
}
window.FX3D={start,spin,scan,off,fly,wake,stop:()=>{if(flying)flying.end();},get flying(){return !!flying;},get views(){return views.length;},_frame:null};
})();

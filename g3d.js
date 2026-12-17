'use strict';
// GOW 3D – wspólny silnik plansz bonusowych w czystym WebGL2 (bez bibliotek, działa z file://).
// Udostępnia: macierze, shadery, siatki, materiały, budowanie poziomu (box/pillar/torch), postacie (charDraws),
// fizykę (hit/moveEnt/groundAt), dźwięk (sfx) i render(draws, lights, view). Poziom ładuje go przed własnym skryptem.
const cv = document.getElementById('c');
const gl = cv.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
if (!gl) document.getElementById('err').style.display = 'flex';
const HDR = !!gl.getExtension('EXT_color_buffer_float');

// ---------- macierze (kolumnowe) ----------
const M4 = {
  id: () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]),
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k*4+r] * b[c*4+k]; o[c*4+r] = s; } return o; },
  T(x, y, z) { const m = M4.id(); m[12] = x; m[13] = y; m[14] = z; return m; },
  S(x, y, z) { const m = M4.id(); m[0] = x; m[5] = y; m[10] = z; return m; },
  RX(a) { const m = M4.id(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
  RY(a) { const m = M4.id(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
  RZ(a) { const m = M4.id(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2), m = new Float32Array(16); m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; },
  ortho(l, r, b, t, n, f) { const m = M4.id(); m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n); m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n); return m; },
  look(e, c, u) {
    let z = norm([e[0]-c[0], e[1]-c[1], e[2]-c[2]]), x = norm(cross(u, z)), y = cross(z, x);
    return new Float32Array([x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -dot(x,e),-dot(y,e),-dot(z,e),1]);
  },
  inv(m) {
    const a = m, o = new Float32Array(16);
    const b00=a[0]*a[5]-a[1]*a[4], b01=a[0]*a[6]-a[2]*a[4], b02=a[0]*a[7]-a[3]*a[4], b03=a[1]*a[6]-a[2]*a[5],
      b04=a[1]*a[7]-a[3]*a[5], b05=a[2]*a[7]-a[3]*a[6], b06=a[8]*a[13]-a[9]*a[12], b07=a[8]*a[14]-a[10]*a[12],
      b08=a[8]*a[15]-a[11]*a[12], b09=a[9]*a[14]-a[10]*a[13], b10=a[9]*a[15]-a[11]*a[13], b11=a[10]*a[15]-a[11]*a[14];
    const d = 1 / (b00*b11 - b01*b10 + b02*b09 + b03*b08 - b04*b07 + b05*b06);
    o[0]=(a[5]*b11-a[6]*b10+a[7]*b09)*d; o[1]=(a[2]*b10-a[1]*b11-a[3]*b09)*d; o[2]=(a[13]*b05-a[14]*b04+a[15]*b03)*d; o[3]=(a[10]*b04-a[9]*b05-a[11]*b03)*d;
    o[4]=(a[6]*b08-a[4]*b11-a[7]*b07)*d; o[5]=(a[0]*b11-a[2]*b08+a[3]*b07)*d; o[6]=(a[14]*b02-a[12]*b05-a[15]*b01)*d; o[7]=(a[8]*b05-a[10]*b02+a[11]*b01)*d;
    o[8]=(a[4]*b10-a[5]*b08+a[7]*b06)*d; o[9]=(a[1]*b08-a[0]*b10-a[3]*b06)*d; o[10]=(a[12]*b04-a[13]*b02+a[15]*b00)*d; o[11]=(a[9]*b02-a[8]*b04-a[11]*b00)*d;
    o[12]=(a[5]*b07-a[4]*b09-a[6]*b06)*d; o[13]=(a[0]*b09-a[1]*b07+a[2]*b06)*d; o[14]=(a[13]*b01-a[12]*b03-a[14]*b00)*d; o[15]=(a[8]*b03-a[9]*b01+a[10]*b00)*d;
    return o;
  },
};
const C = (...ms) => ms.reduce((a, b) => M4.mul(a, b));
function dot(a, b) { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }
function cross(a, b) { return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }
function xf(m, p) { return [m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12], m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13], m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]]; }

// ---------- shadery ----------
const NOISE = `
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+17.1;a*=.5;}return s;}
uniform vec3 uSunDir, uSunCol; uniform float uInd;
vec3 sky(vec3 d){
 if(uInd>.5) return vec3(.045,.036,.03)+vec3(.05,.035,.022)*clamp(d.y+.3,0.,1.); // wnętrze: ciepły półmrok
 float y=d.y; vec3 hor=vec3(.95,.46,.27), zen=vec3(.05,.09,.24);
 vec3 c=mix(hor,zen,pow(clamp(y,0.,1.),.42));
 if(y<0.) c=mix(hor*.7,vec3(.22,.15,.18),clamp(-y*2.5,0.,1.));
 float s=max(dot(d,uSunDir),0.);
 c+=uSunCol*(pow(s,6.)*.22+pow(s,48.)*.55);
 return c;}
`;
const VS_MAIN = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
uniform mat4 uVP,uM,uLVP; out vec3 vW,vN; out vec4 vL;
void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vN=transpose(inverse(mat3(uM)))*aN;vL=uLVP*w;gl_Position=uVP*w;}`;
const FS_MAIN = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW,vN; in vec4 vL; out vec4 o;
uniform vec3 uCol,uEmis,uCam; uniform float uRough,uMetal,uTime; uniform int uTex;
uniform highp sampler2DShadow uSh; uniform vec3 uPL[12],uPC[12]; uniform int uNPL; uniform float uAmb,uFogK,uShOut;
${NOISE}
struct Sf{vec3 c;float h;float r;};
Sf surf(int t,vec2 uv){
 Sf s; s.c=vec3(1); s.h=0.; s.r=1.;
 if(t==1){ // mur z cegieł kamiennych
  vec2 b=uv/vec2(.9,.42); float row=floor(b.y); b.x+=mod(row,2.)*.5; vec2 id=floor(b),f=fract(b);
  vec2 dd=min(f,1.-f)*vec2(.9,.42); float m=min(dd.x,dd.y); float g=fbm(uv*3.1);
  float mort=smoothstep(.008,.035,m+(g-.5)*.02);
  float v=h21(id+row*7.);
  s.c=mix(vec3(.40,.35,.30),vec3(.60,.53,.44),v)*(.7+.55*g);
  s.c=mix(vec3(.16,.14,.12),s.c,mort);
  s.h=mort*(.75+.25*fbm(uv*9.+id))-.2*smoothstep(.62,.8,fbm(uv*14.));
  s.r=mix(1.,.85,v);
 } else if(t==2){ // płyty posadzki
  vec2 b=uv/1.4; vec2 id=floor(b),f=fract(b); vec2 dd=min(f,1.-f)*1.4; float m=min(dd.x,dd.y);
  float g=fbm(uv*2.3); float mort=smoothstep(.01,.04,m);
  float v=h21(id);
  s.c=mix(vec3(.36,.32,.28),vec3(.52,.47,.40),v)*(.75+.45*g);
  float crack=smoothstep(.006,0.,abs(fbm(uv*1.3+id*3.)-.5))*step(.8,v)*smoothstep(.3,.6,fbm(uv*.8+id));
  s.c*=1.-crack*.6; s.c=mix(vec3(.13,.12,.11),s.c,mort);
  s.h=mort*(.8+.2*fbm(uv*7.))-crack*.4;
  float wet=smoothstep(.58,.68,fbm(uv*.35+5.)+fbm(uv*3.)*.08);
  s.r=mix(1.,.22,wet); s.c*=mix(1.,.65,wet);
 } else if(t==3){ // skała klifu
  float g=fbm(uv*.6), g2=fbm(uv*2.5+g*2.);
  s.c=mix(vec3(.30,.24,.20),vec3(.55,.47,.40),g2)*(.8+.3*sin(uv.y*3.+g*6.));
  s.h=g2*1.5+g*.8;
 } else if(t==4){ // metal zbroi
  float g=fbm(uv*18.); s.c=vec3(.85+.15*g); s.h=g*.1; s.r=.8+.4*g;
 } else if(t==5){ // tkanina
  float w=sin(uv.x*420.)*sin(uv.y*420.); float g=fbm(uv*6.);
  s.c=vec3(.85+.15*g); s.h=w*.05+g*.25;
 } else if(t==6){ // morze chmur
  float g=fbm(uv*.025+vec2(uTime*.004,0.)), g2=fbm(uv*.09-vec2(uTime*.01,uTime*.003));
  s.c=vec3(.9)*(.55+.6*g*g2*1.6); s.h=0.;
 }
 return s;}
vec3 brdf(vec3 N,vec3 V,vec3 L,vec3 alb,float r,float m){
 vec3 H=normalize(V+L); float NL=max(dot(N,L),0.),NV=max(dot(N,V),1e-3),NH=max(dot(N,H),0.),VH=max(dot(V,H),0.);
 float a=r*r,a2=a*a,d=NH*NH*(a2-1.)+1.,D=a2/(3.14159*d*d);
 float k=(r+1.)*(r+1.)/8.,G=NV/(NV*(1.-k)+k)*NL/(NL*(1.-k)+k);
 vec3 F0=mix(vec3(.04),alb,m),F=F0+(1.-F0)*pow(1.-VH,5.);
 vec3 sp=D*G*F/(4.*NV*NL+1e-4); vec3 kd=(1.-F)*(1.-m);
 return (kd*alb/3.14159+sp)*NL;}
float shadow(vec3 N){
 vec3 p=vL.xyz/vL.w*.5+.5; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.)return uShOut;
 float NL=max(dot(N,uSunDir),0.); float b=.0008+.002*(1.-NL);
 vec2 ts=1./vec2(textureSize(uSh,0)); float s=0.;
 for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++)s+=texture(uSh,vec3(p.xy+vec2(x,y)*ts*1.2,p.z-b));
 return s/25.;}
void main(){
 vec3 N=normalize(vN), V=normalize(uCam-vW);
 if(!gl_FrontFacing) N=-N;
 vec3 alb=uCol; float r=uRough;
 if(uTex==7){ // pole siłowe w bramie
  float g=fbm(vW.xy*2.5+vec2(0.,uTime*.8)); float l=.35+.9*g*g+.5*pow(abs(sin(vW.y*6.-uTime*3.)),20.);
  o=vec4(uEmis*l,1.); return; }
 float NVe=abs(dot(N,V));
 if(uTex==8){ o=vec4(uEmis*(.25+2.2*pow(1.-NVe,2.5))*(.85+.15*sin(vW.y*9.+uTime*6.)),1.); return; } // poświata (tarcza, fala)
 if(uTex==9){ o=vec4(uEmis,1.); return; }                                                         // czyste światło
 if(uTex==10){ o=vec4(uEmis*NVe*NVe,1.); return; }                                                 // snop światła
 if(uTex>0){
  vec3 an=abs(N); vec2 uv; vec3 T,B;
  if(an.y>an.x&&an.y>an.z){uv=vW.xz;T=vec3(1,0,0);B=vec3(0,0,1);}
  else if(an.x>an.z){uv=vW.zy;T=vec3(0,0,1);B=vec3(0,1,0);}
  else {uv=vW.xy;T=vec3(1,0,0);B=vec3(0,1,0);}
  Sf s=surf(uTex,uv); float e=.015;
  float hx=surf(uTex,uv+vec2(e,0)).h, hy=surf(uTex,uv+vec2(0,e)).h;
  float str=uTex==6?0.:(uTex==4?.6:(uTex==5?.4:1.2));
  N=normalize(N-str*((hx-s.h)/e*T+(hy-s.h)/e*B)*.06);
  alb*=s.c; r=clamp(r*s.r,.05,1.);
  alb*=mix(.55,1.,clamp(s.h*1.5,0.,1.)); // zagłębienia ciemniejsze
 }
 float sh=shadow(normalize(vN));
 vec3 col=brdf(N,V,uSunDir,alb,r,uMetal)*uSunCol*sh;
 for(int i=0;i<12;i++){ if(i>=uNPL)break; vec3 lv=uPL[i]-vW; float d2=dot(lv,lv);
  float att=1./(1.+d2)*clamp(1.-d2/300.,0.,1.); col+=brdf(N,V,lv*inversesqrt(d2),alb,r,uMetal)*uPC[i]*att; }
 vec3 hemi=mix(vec3(.17,.11,.10),vec3(.22,.26,.40),N.y*.5+.5);
 float ao=.55+.45*clamp((vW.y+1.)*.6,0.,1.);
 vec3 F0=mix(vec3(.04),alb,uMetal); float NV=max(dot(N,V),0.);
 vec3 Fr=F0+(max(vec3(1.-r),F0)-F0)*pow(1.-NV,5.);
 col+=(hemi*alb*(1.-uMetal)*ao + sky(reflect(-V,N))*Fr*(1.-r*.85)*ao*.7)*uAmb;
 col+=uEmis;
 float dist=length(vW-uCam); vec3 vd=(vW-uCam)/dist;
 float fog=1.-exp(-dist*uFogK); fog*=mix(1.,.5,clamp((vW.y+10.)/30.,0.,1.));
 fog=max(fog,clamp((-vW.y-8.)/30.,0.,1.)*.55);
 col=mix(col,sky(vd),clamp(fog,0.,1.));
 o=vec4(col,1.);}`;
const VS_DEPTH = `#version 300 es
layout(location=0) in vec3 aP; uniform mat4 uLVP,uM; void main(){gl_Position=uLVP*uM*vec4(aP,1.);}`;
const FS_DEPTH = `#version 300 es
precision mediump float; out vec4 o; void main(){o=vec4(1);}`;
const VS_FULL = `#version 300 es
out vec2 vUv; void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,0,1);}`;
const FS_SKY = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform mat4 uIVP; uniform float uTime;
${NOISE}
void main(){
 vec4 a=uIVP*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(a.xyz/a.w-(uIVP*vec4(vUv*2.-1.,-1.,1.)).xyz/(uIVP*vec4(vUv*2.-1.,-1.,1.)).w);
 vec3 c=sky(d);
 float s=dot(d,uSunDir); c+=uSunCol*smoothstep(.9994,.9997,s)*12.;
 // gwiazdy
 vec3 q=floor(d*420.); float st=step(.9985,h31(q))*smoothstep(.15,.5,d.y); c+=vec3(.9,.95,1.)*st*(.5+.5*sin(uTime*2.+h31(q+1.)*30.));
 // planeta-olbrzym z pierścieniem
 vec3 P=normalize(vec3(-.55,.32,-.78)); float R=.16; float cp=dot(d,P);
 vec3 off=(d-P*cp)/R; float r=length(off);
 vec3 up=normalize(vec3(0,1,0)-P*P.y), rt=cross(P,up);
 float rx=dot(off,rt), ry=dot(off,up);
 float ring=abs(ry*3.2+rx*.9); float rd=length(vec2(rx,(ry*3.2+rx*.9)/3.2*1.)); 
 if(cp>0.&&r<1.){
  vec3 n=normalize(off.x*rt*0.+rt*rx+up*ry+P*sqrt(1.-r*r));
  float lit=smoothstep(-.1,.4,dot(n,uSunDir));
  float band=fbm(vec2(ry*6.+fbm(vec2(rx*3.,ry*20.))*.6,1.));
  vec3 pc=mix(vec3(.55,.38,.30),vec3(.85,.72,.55),band)*lit*1.1+vec3(.05,.06,.1);
  c=mix(c,pc,smoothstep(1.,.97,r)*.92);
 }
 float rr=length(vec2(rx,ry*3.4));
 if(cp>0.&&rr>1.25&&rr<1.9&&!(r<1.&&ry*3.4<0.&&false)){
  float behind=(r<1.&&ry>0.)?0.:1.;
  float rb=.35+.4*fbm(vec2(rr*25.,0.));
  c=mix(c,vec3(.95,.8,.6)*.9,rb*behind*smoothstep(1.25,1.32,rr)*smoothstep(1.9,1.8,rr)*.7);
 }
 // daleka linia gór
 float az=atan(d.z,d.x); float mh=-.02+.07*fbm(vec2(az*4.,0.))+.05*fbm(vec2(az*13.,3.));
 if(d.y<mh){ c=mix(c,mix(vec3(.42,.24,.26),sky(vec3(d.x,.0,d.z)),.55),.85); }
 o=vec4(c,1.);}`;
const FS_BRIGHT = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uT;
void main(){vec3 c=texture(uT,vUv).rgb; float l=max(c.r,max(c.g,c.b)); o=vec4(c*max(l-1.,0.)/max(l,1e-3),1.);}`;
const FS_BLUR = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uD;
void main(){vec3 s=texture(uT,vUv).rgb*.227; float w[4]=float[](.194,.121,.054,.016);
 for(int i=1;i<5;i++){s+=(texture(uT,vUv+uD*float(i)).rgb+texture(uT,vUv-uD*float(i)).rgb)*w[i-1];} o=vec4(s,1.);}`;
const FS_COMP = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uT,uB; uniform float uTime;
vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec3 c=texture(uT,vUv).rgb+texture(uB,vUv).rgb*.9;
 c=aces(c*1.05); c=pow(c,vec3(1./2.2));
 c=mix(c,c*vec3(1.02,1.,.97)+vec3(0.,.01,.025)*(1.-c),.8);
 vec2 q=vUv-.5; c*=1.-dot(q,q)*.9;
 c+=(fract(sin(dot(vUv*1000.+uTime,vec2(12.9898,78.233)))*43758.5)-.5)*.025;
 o=vec4(c,1.);}`;

function prog(vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); u[nm] = gl.getUniformLocation(p, nm); }
  return { p, u };
}
const P = {
  main: prog(VS_MAIN, FS_MAIN), depth: prog(VS_DEPTH, FS_DEPTH), sky: prog(VS_FULL, FS_SKY),
  bright: prog(VS_FULL, FS_BRIGHT), blur: prog(VS_FULL, FS_BLUR), comp: prog(VS_FULL, FS_COMP),
};

// ---------- siatki ----------
function mesh(pos, nor, idx) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const put = (loc, data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0); };
  put(0, pos); put(1, nor);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, n: idx.length };
}
function boxMesh() {
  const P = [], N = [], I = [];
  const F = [[[1,0,0],[0,0,-1],[0,1,0]], [[-1,0,0],[0,0,1],[0,1,0]], [[0,1,0],[1,0,0],[0,0,-1]], [[0,-1,0],[1,0,0],[0,0,1]], [[0,0,1],[1,0,0],[0,1,0]], [[0,0,-1],[-1,0,0],[0,1,0]]];
  for (const [n, u, v] of F) {
    const b = P.length / 3;
    for (const [a, c] of [[-1,-1],[1,-1],[1,1],[-1,1]]) { for (let k = 0; k < 3; k++) { P.push(n[k]*.5 + u[k]*a*.5 + v[k]*c*.5); N.push(n[k]); } }
    I.push(b, b+1, b+2, b, b+2, b+3);
  }
  return mesh(P, N, I);
}
function frustumMesh(rt, rb, seg, caps) {
  const P = [], N = [], I = [], sl = rb - rt;
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), n = norm([c, sl, s]);
    P.push(c*rb, -.5, s*rb, c*rt, .5, s*rt); N.push(...n, ...n);
    if (i < seg) { const b = i * 2; I.push(b, b+1, b+3, b, b+3, b+2); }
  }
  if (caps) for (const [y, r, ny] of [[.5, rt, 1], [-.5, rb, -1]]) {
    if (r <= 0) continue;
    const c0 = P.length / 3; P.push(0, y, 0); N.push(0, ny, 0);
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; P.push(Math.cos(a)*r, y, Math.sin(a)*r); N.push(0, ny, 0); if (i < seg) ny > 0 ? I.push(c0, c0+i+2, c0+i+1) : I.push(c0, c0+i+1, c0+i+2); }
  }
  return mesh(P, N, I);
}
function sphereMesh(seg) {
  const P = [], N = [], I = [];
  for (let y = 0; y <= seg; y++) for (let x = 0; x <= seg * 2; x++) {
    const t = y / seg * Math.PI, p = x / (seg * 2) * Math.PI * 2, n = [Math.sin(t)*Math.cos(p), Math.cos(t), Math.sin(t)*Math.sin(p)];
    P.push(n[0]*.5, n[1]*.5, n[2]*.5); N.push(...n);
    if (y < seg && x < seg * 2) { const a = y * (seg*2+1) + x, b = a + seg*2 + 1; I.push(a, b, a+1, a+1, b, b+1); }
  }
  return mesh(P, N, I);
}
const MS = { box: boxMesh(), cyl: frustumMesh(.5, .5, 20, true), sph: sphereMesh(12), cone: frustumMesh(0, .5, 20, true),
  cloak: frustumMesh(.32, .5, 20, false), hood: frustumMesh(.3, .5, 16, true) };

// ---------- materiały ----------
const mat = (c, r, m, t = 0, e = [0,0,0]) => ({ c, r, m, t, e });
const MAT = {
  wall: mat([1,1,1], .9, 0, 1), floor: mat([1,1,1], .8, 0, 2), rock: mat([1,1,1], .95, 0, 3),
  trim: mat([.62,.55,.47], .75, 0, 1), dark: mat([.5,.45,.4], .85, 0, 1), cloud: mat([1,1,1], 1, 0, 6),
  field: mat([0,0,0], 1, 0, 7, [.25,.7,2.2]), iron: mat([.3,.3,.32], .45, 1, 4), bronze: mat([.75,.5,.28], .35, 1, 4),
  flame: mat([0,0,0], 1, 0, 0, [9,3.6,.9]), glow: mat([0,0,0], 1, 0, 0, [.4,1.4,4]),
  robe: mat([.62,.52,.38], .95, 0, 5), cloak: mat([.30,.20,.14], .95, 0, 5), skin: mat([.72,.52,.42], .6, 0),
  boot: mat([.12,.09,.07], .55, 0, 5), belt: mat([.25,.16,.1], .5, 0, 5), hilt: mat([.75,.75,.78], .25, 1, 4),
  armor: mat([.18,.18,.2], .35, 1, 4), armorR: mat([.55,.08,.06], .4, .2, 4), statue: mat([.8,.76,.7], .9, 0, 2),
  visor: mat([.02,.02,.03], .15, .6), white: mat([.82,.82,.8], .35, 0, 4), gray: mat([.32,.33,.36], .6, 0, 5),
  basalt: mat([.42,.40,.42], .85, 0, 3), gold: mat([1,.75,.38], .3, 1, 4),
};
const BLADE = { blue: [2.5, 6, 18], red: [18, 2.2, 1.6] };
const BLIGHT = { blue: [.6, 1.6, 5], red: [5, .7, .45] };

// ---------- poziom ----------
const statics = [], solids = [];
function add(mesh, M, m) { statics.push({ mesh, M, m }); }
function box(x0, y0, z0, x1, y1, z1, m, solid = true) {
  add(MS.box, C(M4.T((x0+x1)/2, (y0+y1)/2, (z0+z1)/2), M4.S(x1-x0, y1-y0, z1-z0)), m);
  if (solid) solids.push([x0, y0, z0, x1, y1, z1]);
}
function pillar(x, z, y0, h, r) {
  box(x-r-.15, y0, z-r-.15, x+r+.15, y0+.35, z+r+.15, MAT.trim);
  add(MS.cyl, C(M4.T(x, y0+.35+h/2, z), M4.S(r*2, h, r*2)), MAT.wall);
  box(x-r-.2, y0+.35+h, z-r-.2, x+r+.2, y0+.75+h, z+r+.2, MAT.trim);
  solids.push([x-r, y0, z-r, x+r, y0+h+.75, z+r]);
}
const torches = [];
function torch(x, y, z, dz) {
  box(x-.06, y-.5, z, x+.06, y, z+dz*.35, MAT.iron, false);
  add(MS.cone, C(M4.T(x, y+.08, z+dz*.38), M4.RX(Math.PI), M4.S(.26, .22, .26)), MAT.iron);
  torches.push([x, y+.32, z+dz*.38]);
}

// ---------- postacie ----------
function charDraws(ch, out, lights) {
  const yw = ch.yaw + (ch.spin || 0);
  const R = C(M4.T(ch.x, ch.y, ch.z), M4.RY(yw), M4.RX(-(ch.fall || 0)));
  const ph = ch.walk, sw = Math.sin(ph) * .55 * ch.move;
  const m = ch.mat || {};
  const part = (mesh, M, mt) => out.push({ mesh, M, m: m.all || mt });
  for (const s of [-1, 1]) {
    const L = C(R, M4.T(s*.12, .9, 0), M4.RX(sw * s));
    part(MS.cyl, C(L, M4.T(0, -.25, 0), M4.S(.17, .5, .17)), m.robe || MAT.robe);
    part(MS.cyl, C(L, M4.T(0, -.66, .02), M4.S(.15, .45, .16)), m.boot || MAT.boot);
    part(MS.box, C(L, M4.T(0, -.86, .06), M4.S(.15, .08, .28)), m.boot || MAT.boot);
  }
  const Tor = C(R, M4.T(0, 0, 0), M4.RX(.08));
  part(MS.cyl, C(Tor, M4.T(0, 1.22, 0), M4.S(.44, .62, .28)), m.robe || MAT.robe);
  part(MS.cyl, C(Tor, M4.T(0, 1.32, .02), M4.S(.46, .32, .3)), m.armor || MAT.armor);
  part(MS.cyl, C(Tor, M4.T(0, .96, 0), M4.S(.47, .09, .31)), m.belt || MAT.belt);
  part(MS.box, C(Tor, M4.T(0, .96, .155), M4.S(.09, .07, .03)), MAT.bronze);
  part(MS.sph, C(Tor, M4.T(0, 1.5, 0), M4.S(.5, .2, .32)), m.armor || MAT.armor);
  const tr = ch.kind === 'trooper';
  if (!tr) part(MS.cloak, C(Tor, M4.T(0, .98, -.04), M4.S(.66, 1.1, .5)), m.cloak || MAT.cloak);
  part(MS.cyl, C(Tor, M4.T(0, 1.61, 0), M4.S(.12, .1, .12)), m.skin || MAT.skin);
  const Hd = C(Tor, M4.T(0, 1.76, .01));
  if (tr) { // hełm żołnierza z wizjerem
    part(MS.sph, C(Hd, M4.T(0, .02, 0), M4.S(.27, .3, .29)), m.armor || MAT.armor);
    part(MS.box, C(Hd, M4.T(0, .03, .12), M4.S(.2, .06, .08)), MAT.visor);
    part(MS.box, C(Hd, M4.T(0, -.1, .11), M4.S(.1, .08, .08)), m.robe || MAT.robe);
  } else {
    part(MS.sph, C(Hd, M4.T(0, -.01, .05), M4.S(.2, .25, .22)), m.skin || MAT.skin);
    part(MS.sph, C(Hd, M4.T(0, .03, -.04), M4.S(.29, .31, .3)), m.cloak || MAT.cloak);
    part(MS.sph, C(Hd, M4.T(0, .05, .085), M4.RX(-.3), M4.S(.26, .1, .12)), m.cloak || MAT.cloak);
  }
  // ręce trzymające rękojeść
  const arm = ch.arm, hands = [];
  for (const s of [-1, 1]) {
    const A = C(Tor, M4.T(s*.27, 1.47, 0), M4.RY(-s*.35), M4.RX(arm), M4.RZ(s*.12));
    part(MS.cyl, C(A, M4.T(0, -.15, 0), M4.S(.12, .32, .12)), m.robe || MAT.robe);
    const F = C(A, M4.T(0, -.3, 0), M4.RX(-.9));
    part(MS.cyl, C(F, M4.T(0, -.13, 0), M4.S(.1, .28, .1)), m.robe || MAT.robe);
    const H = C(F, M4.T(0, -.29, 0));
    part(MS.sph, C(H, M4.S(.09, .1, .09)), m.boot || MAT.boot);
    hands.push(xf(H, [0, 0, 0]));
  }
  if (ch.gun) { // karabin blasterowy w obu dłoniach
    const hp = [(hands[0][0]+hands[1][0])/2, (hands[0][1]+hands[1][1])/2, (hands[0][2]+hands[1][2])/2];
    const B = C(M4.T(...hp), M4.RY(yw), M4.RX(ch.gunTilt || 0));
    part(MS.box, C(B, M4.T(0, .02, .22), M4.S(.08, .11, .62)), MAT.iron);
    part(MS.box, C(B, M4.T(0, -.1, .05), M4.S(.06, .16, .07)), MAT.iron);
    part(MS.cyl, C(B, M4.T(0, .05, .55), M4.RX(Math.PI / 2), M4.S(.045, .14, .045)), MAT.armor);
    if (ch.muzzle > 0) out.push({ mesh: MS.sph, M: C(B, M4.T(0, .05, .66), M4.S(.14, .14, .14)), m: mat([0,0,0], 1, 0, 0, [18, 3, 2]), glow: 1 });
  }
  if (ch.blade) {
    const hp = [(hands[0][0]+hands[1][0])/2, (hands[0][1]+hands[1][1])/2, (hands[0][2]+hands[1][2])/2];
    const B = C(M4.T(...hp), M4.RY(yw), M4.RX(ch.bladeTilt), M4.RZ(ch.bladeRoll || 0));
    part(MS.cyl, C(B, M4.S(.05, .3, .05)), MAT.hilt);
    part(MS.cyl, C(B, M4.T(0, -.1, 0), M4.S(.058, .06, .058)), MAT.armor);
    const e = BLADE[ch.blade];
    out.push({ mesh: MS.cyl, M: C(B, M4.T(0, .74, 0), M4.S(.034, 1.18, .034)), m: mat([0,0,0], 1, 0, 0, e.map(v => v * (.92 + .08 * Math.sin(T * 40)))), glow: 1 });
    out.push({ mesh: MS.sph, M: C(B, M4.T(0, 1.33, 0), M4.S(.034, .05, .034)), m: mat([0,0,0], 1, 0, 0, e), glow: 1 });
    lights.push({ p: xf(B, [0, .7, 0]), c: BLIGHT[ch.blade] });
  }
}

const lerp = (a, b, k) => a + (b - a) * k;
const $ = id => document.getElementById(id);

// ---------- dźwięk (WebAudio, bez plików) ----------
let AC = null;
function sfx(k) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const t = AC.currentTime, g = AC.createGain(); g.connect(AC.destination);
    const noise = (dur, f) => { const b = AC.createBuffer(1, AC.sampleRate * dur, AC.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const s = AC.createBufferSource(), fl = AC.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; s.buffer = b; s.connect(fl); fl.connect(g); s.start(t); };
    const osc = (type, f0, f1, dur) => { const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(g); o.start(t); o.stop(t + dur); };
    if (k === 'swing') { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + .06); g.gain.exponentialRampToValueAtTime(.0001, t + .3); osc('sawtooth', 140, 70, .3); }
    else if (k === 'clash') { g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.0001, t + .35); noise(.3, 2400); osc('square', 1900, 900, .2); }
    else if (k === 'hit') { g.gain.setValueAtTime(.4, t); g.gain.exponentialRampToValueAtTime(.0001, t + .3); noise(.25, 700); osc('sine', 160, 50, .3); }
    else if (k === 'win') { g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.0001, t + 1.6); osc('triangle', 392, 784, 1.5); }
    else if (k === 'shot') { g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.0001, t + .22); osc('square', 1400, 200, .2); }
    else if (k === 'force') { g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.0001, t + .6); noise(.55, 220); osc('sine', 90, 40, .5); }
    else if (k === 'zap') { g.gain.setValueAtTime(.2, t); g.gain.exponentialRampToValueAtTime(.0001, t + .5); noise(.45, 3800); osc('sawtooth', 600, 2400, .4); }
    else if (k === 'heal') { g.gain.setValueAtTime(.14, t); g.gain.exponentialRampToValueAtTime(.0001, t + .9); osc('sine', 523, 1046, .8); }
    else if (k === 'jump') { g.gain.setValueAtTime(.1, t); g.gain.exponentialRampToValueAtTime(.0001, t + .25); osc('sine', 220, 520, .2); }
    else if (k === 'lever') { g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.0001, t + .8); noise(.7, 400); osc('square', 120, 60, .5); }
    else if (k === 'deny') { g.gain.setValueAtTime(.1, t); g.gain.exponentialRampToValueAtTime(.0001, t + .2); osc('square', 200, 150, .18); }
  } catch (e) { /* brak dźwięku */ }
}

// ---------- fizyka i walka ----------
const PR = .3, PH = 1.85;
function hit(p) { for (const b of solids) if (p.x+PR > b[0] && p.x-PR < b[3] && p.y+PH > b[1] && p.y < b[4] && p.z+PR > b[2] && p.z-PR < b[5]) return b; return null; }
function moveEnt(e, mx, mz, dt) {
  for (const [ax, v] of [['x', mx * dt], ['z', mz * dt]]) {
    if (!v) continue; e[ax] += v; const b = hit(e);
    if (b) { if (e.g && b[4] - e.y < .4) e.y = b[4]; else e[ax] = v > 0 ? (ax === 'x' ? b[0] : b[2]) - PR - 1e-3 : (ax === 'x' ? b[3] : b[5]) + PR + 1e-3; }
  }
  e.vy -= 20 * dt; e.y += e.vy * dt; e.g = false;
  const b = hit(e);
  if (b) { if (e.vy < 0) { e.y = b[4]; e.g = true; } else e.y = b[1] - PH - 1e-3; e.vy = 0; }
}
function groundAt(x, z, y) { for (const b of solids) if (x > b[0] && x < b[3] && z > b[2] && z < b[5] && b[4] <= y + .05 && b[4] > y - 1) return true; return false; }
function turnTo(e, ty, k) { let d = ty - e.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); e.yaw += d * Math.min(1, k); }
function facing(a, b, c = .35) { return Math.cos(Math.atan2(b.x - a.x, b.z - a.z) - a.yaw) > c; }

// ---------- bufory renderu ----------
function tex(w, h, fmt) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  if (fmt === 'depth') { gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  else if (HDR) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
function fbo(color, depthTex, w, h) {
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  if (color) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
  if (depthTex) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
  else if (w) { const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); }
  if (!color) { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
  return f;
}
const SHS = 2048, shTex = tex(SHS, SHS, 'depth'), shFB = fbo(null, shTex);
let W, H, scTex, scFB, bA, bB, fA, fB;
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  W = Math.round(innerWidth * dpr); H = Math.round(innerHeight * dpr); cv.width = W; cv.height = H;
  scTex = tex(W, H); scFB = fbo(scTex, null, W, H);
  bA = tex(W >> 1, H >> 1); fA = fbo(bA); bB = tex(W >> 1, H >> 1); fB = fbo(bB);
}
resize(); addEventListener('resize', resize);

// ---------- rysowanie ----------
const emptyVao = gl.createVertexArray();
function full(pr) { gl.useProgram(pr.p); gl.bindVertexArray(emptyVao); }
let T = 0;
// render(draws, lights, view): view = { eye, tgt, sun, sunCol, indoor, shadowCtr, shadowHalf, fogK, amb, focus }
// Rysunki z add:true idą osobnym przebiegiem addytywnym (poświaty, pioruny, snopy światła).
function render(draws, lights, v) {
  const SUN = v.sun, SUNC = v.sunCol, ind = v.indoor ? 1 : 0, ctr = v.shadowCtr, hs = v.shadowHalf || 30;
  const LV = M4.look([ctr[0] + SUN[0]*70, ctr[1] + SUN[1]*70, ctr[2] + SUN[2]*70], ctr, [0, 1, 0]);
  const LVP = M4.mul(M4.ortho(-hs, hs, -hs * .8, hs * .8, 10, 160), LV);
  gl.bindFramebuffer(gl.FRAMEBUFFER, shFB); gl.viewport(0, 0, SHS, SHS);
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
  gl.useProgram(P.depth.p); gl.uniformMatrix4fv(P.depth.u.uLVP, false, LVP);
  for (const d of draws) { if (d.glow || d.add || d.noShadow || d.m === MAT.cloud || d.m === MAT.field) continue; gl.uniformMatrix4fv(P.depth.u.uM, false, d.M); gl.bindVertexArray(d.mesh.vao); gl.drawElements(gl.TRIANGLES, d.mesh.n, gl.UNSIGNED_SHORT, 0); }
  gl.disable(gl.POLYGON_OFFSET_FILL);

  const eye = v.eye, tgt = v.tgt;
  const VP = M4.mul(M4.persp(v.fov || 1.0, W / H, .1, 900), M4.look(eye, tgt, [0, 1, 0]));

  gl.bindFramebuffer(gl.FRAMEBUFFER, scFB); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.DEPTH_TEST); full(P.sky);
  gl.uniformMatrix4fv(P.sky.u.uIVP, false, M4.inv(VP)); gl.uniform3fv(P.sky.u.uSunDir, SUN); gl.uniform3fv(P.sky.u.uSunCol, SUNC); gl.uniform1f(P.sky.u.uTime, T);
  if (P.sky.u.uInd) gl.uniform1f(P.sky.u.uInd, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
  const u = P.main.u; gl.useProgram(P.main.p);
  gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uLVP, false, LVP);
  gl.uniform3fv(u.uCam, eye); gl.uniform3fv(u.uSunDir, SUN); gl.uniform3fv(u.uSunCol, SUNC); gl.uniform1f(u.uTime, T);
  gl.uniform1f(u.uInd, ind); gl.uniform1f(u.uAmb, v.amb == null ? 1 : v.amb); gl.uniform1f(u.uFogK, v.fogK || .0045); gl.uniform1f(u.uShOut, ind ? 0 : 1);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.uniform1i(u.uSh, 0);
  // najważniejsze światła: priorytet, potem odległość od punktu uwagi
  const f = v.focus || tgt;
  const L = lights.map(l => ({ l, k: (l.prio || 0) * 1000 - Math.hypot(l.p[0] - f[0], l.p[1] - f[1], l.p[2] - f[2]) })).sort((a, b) => b.k - a.k);
  const nl = Math.min(12, L.length), lp = new Float32Array(36), lc = new Float32Array(36);
  for (let i = 0; i < nl; i++) { lp.set(L[i].l.p, i*3); lc.set(L[i].l.c, i*3); }
  gl.uniform3fv(u.uPL, lp); gl.uniform3fv(u.uPC, lc); gl.uniform1i(u.uNPL, nl);
  const drawOne = d => {
    const m = d.m;
    gl.uniformMatrix4fv(u.uM, false, d.M); gl.uniform3fv(u.uCol, m.c); gl.uniform1f(u.uRough, m.r); gl.uniform1f(u.uMetal, m.m);
    gl.uniform3fv(u.uEmis, m.e); gl.uniform1i(u.uTex, m.t);
    gl.bindVertexArray(d.mesh.vao); gl.drawElements(gl.TRIANGLES, d.mesh.n, gl.UNSIGNED_SHORT, 0);
  };
  const adds = [];
  for (const d of draws) {
    if (d.add) { adds.push(d); continue; }
    if (d.mesh === MS.cloak || d.twoSided) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE);
    drawOne(d);
  }
  if (adds.length) {
    gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    for (const d of adds) drawOne(d);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
  gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST);

  gl.viewport(0, 0, W >> 1, H >> 1);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fA); full(P.bright); gl.bindTexture(gl.TEXTURE_2D, scTex); gl.uniform1i(P.bright.u.uT, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  full(P.blur); gl.uniform1i(P.blur.u.uT, 0);
  for (let i = 0; i < 3; i++) {
    const k = 1 + i * 1.5;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fB); gl.bindTexture(gl.TEXTURE_2D, bA); gl.uniform2f(P.blur.u.uD, k * 2 / W, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fA); gl.bindTexture(gl.TEXTURE_2D, bB); gl.uniform2f(P.blur.u.uD, 0, k * 2 / H); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); full(P.comp);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, scTex); gl.uniform1i(P.comp.u.uT, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bA); gl.uniform1i(P.comp.u.uB, 1); gl.uniform1f(P.comp.u.uTime, T);
  gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE0);
}
// odcinek od a do b (oś Y siatki wzdłuż odcinka), grubość th – pioruny, łańcuchy, snopy
function seg(a, b, th) {
  const dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2], len = Math.hypot(dx, dy, dz) || 1e-3;
  return C(M4.T((a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2), M4.RY(Math.atan2(dx, dz)), M4.RX(Math.acos(Math.max(-1, Math.min(1, dy / len)))), M4.S(th, len, th));
}

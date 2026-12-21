// A camera travels along +Z through luminous planes in a mist field.
function space(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false})
 if(!gl)return
 const program=gl.createProgram()
 function attach(type,src){
  const s=gl.createShader(type)
  gl.shaderSource(s,'#version 300 es\n'+src);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(program,s)
 }
 attach(gl.VERTEX_SHADER,`void main(){
 vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(v*2.-1.,0.,1.);}`)
 attach(gl.FRAGMENT_SHADER,`precision highp float;
 uniform vec4 view,cam,light;
 out vec4 color;
 float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float noise(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);}
 void main(){
 vec2 uv=(gl_FragCoord.xy-.5*view.xy)/view.y;
 float t=view.z,z=view.w,portal=cam.z,beat=cam.w;
 vec2 p=uv+vec2(0.,-.02)+cam.xy*.028;
 float r=length(p),angle=atan(p.y,p.x);
 vec2 f=p*4.+vec2(.09*t,.06*t+z*.035);
 float fog=noise(f)+.52*noise(f*2.7)+.27*noise(f*6.)+.12*noise(f*15.);
 vec3 red=vec3(1.,.046,.14),blue=vec3(.05,.4,1.);
 vec3 tint=mix(red,blue,smoothstep(-.1,.35,p.x)*.75);
 vec3 c=vec3(.008,.006,.02)+tint*.08*fog;
 float radius=min(.327,view.x/view.y*.385)*(1.+portal*1.6);
 float d=r-radius;
 float flame=noise(vec2(12.*angle,9.*r-t*.22))*.5+fog*.45;
 float edge=abs(d);
 c*=.14+.86*smoothstep(-.02,.04,d);
 c+=light.x*(red+vec3(.02,.04,.05))*(.36+beat*.24)*flame*exp(-edge*(d<0.?64.:11.));
 c+=light.x*(vec3(1.,.27,.13)*exp(-edge*155.)*1.7+vec3(1.,.9,.65)*exp(-edge*650.))*flame;
 float flare=length(vec2(p.x-radius*.82,(p.y-radius*.572)*5.));
 c+=light.x*vec3(1.,.51,.23)*2.*exp(-flare*14.);
 if(portal>.001){
 for(int i=1;i<=12;i++){
 float plane=floor(z)+float(i),dist=plane-z;
 vec2 pt=p*dist+cam.xy*.34+vec2(sin(plane*.66)*.24,cos(plane*.4)*.13);
 float a=plane*.14+t*.04;
 pt=mat2(cos(a),sin(a),-sin(a),cos(a))*pt;
 float line=abs(max(abs(pt.y),abs(pt.x)*.866+abs(pt.y)*.5)-1.12);
 float blur=.005+.009*abs(dist-4.);
 vec3 beam=mix(red,blue,step(.67,fract(plane*.33333)));
 c+=portal*beam*(exp(-line/blur)*.94+exp(-line*8.)*.26*fog)*smoothstep(0.,1.,dist)*(1.-smoothstep(6.,12.,dist))*(.85+beat*.4);
 }}
 c+=.018*hash(gl_FragCoord.xy);
 color=vec4(c,1.);}`)
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program)
 const [v,c,l]=['view','cam','light'].map(n=>gl.getUniformLocation(program,n))
 return (t,z,x,y,tunnel,pulse,ring)=>{
 gl.viewport(0,0,canvas.width,canvas.height)
 gl.uniform4f(v,canvas.width,canvas.height,t,z)
 gl.uniform4f(c,x,y,tunnel,pulse)
 gl.uniform4f(l,ring,0,0,0);gl.drawArrays(gl.TRIANGLES,0,3)
 }
}
function portable(canvas){
 const g=canvas.getContext('2d')
 return (t,z,x,y,tunnel,pulse,ring)=>{
 const W=canvas.width,H=canvas.height,R=Math.min(W*.385,H*.327)*(1+1.6*tunnel)
 g.fillStyle='#04030b';g.fillRect(0,0,W,H)
 g.save();g.translate(W*.5-x*H*.028,H*.48+y*H*.028)
 if(ring>0){
 const halo=g.createRadialGradient(0,0,R*.8,0,0,R*1.72)
 ;['#02020a','#210009','#ff1636','#ffdbb1','#f20a25','#720721','#250215','#04030b'].forEach((col,i)=>halo.addColorStop([0,.16,.212,.217,.224,.30,.55,1][i],col))
 g.globalAlpha=ring;g.fillStyle=halo;g.fillRect(-W,-H,2*W,2*H)
 g.translate(.82*R,-.572*R);g.scale(1,.15)
 const glint=g.createRadialGradient(0,0,0,0,0,R)
 glint.addColorStop(0,'#fff');glint.addColorStop(.12,'#ff9944a0');glint.addColorStop(1,'#ff000000')
 g.fillStyle=glint;g.fillRect(-R,-R,2*R,2*R)
 }
 g.restore()
 if(tunnel<=0)return
 g.save();g.globalCompositeOperation='lighter'
 for(let i=12;i>0;i--){
 const plane=Math.floor(z)+i,d=plane-z,s=H/d
 g.save()
 g.translate(W*.5-s*(x*.34+Math.sin(plane*.66)*.24),H*.48+s*(y*.34+Math.cos(plane*.4)*.13))
 g.rotate(plane*.14+t*.04);g.beginPath()
 for(let j=0;j<6;j++)g.lineTo(Math.cos(j*Math.PI/3)*s*1.29,Math.sin(j*Math.PI/3)*s*1.29)
 g.closePath();g.strokeStyle=plane%3?'#ff123a':'#137aff'
 for(const width of [22,6,1]){
 g.globalAlpha=Math.min(1,tunnel*(1+pulse)*Math.min(1,d,(12-d)/5)/width)
 g.lineWidth=width*Math.max(1,s*.009);g.stroke()
 }
 g.restore()
 }
 g.restore()
 }
}

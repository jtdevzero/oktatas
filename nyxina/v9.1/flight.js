import * as T from './three.js'
export function createFlight(canvas){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,46)
 scene.fog=new T.FogExp2(0x02030a,.052)
 const lamps=[]
 const cone=new T.CylinderGeometry(.032,1.8,13,28,1,true)
 cone.translate(0,-6.5,0)
 const clock={value:0},beat={value:0}
 for(let i=0;i<16;i++){
  const side=i%2?1:-1,k=i>>1
  const mat=new T.ShaderMaterial({
   transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
   uniforms:{clock,beat,tint:{value:new T.Color(k%3===0?0xff234a:0x438eff)}},
   vertexShader:`varying vec3 point,normalEye;varying float strength;
   void main(){
    vec4 v=modelViewMatrix*vec4(position,1.);
    point=v.xyz;normalEye=normalMatrix*normal;strength=uv.y;
    gl_Position=projectionMatrix*v;
   }`,
   fragmentShader:`uniform float clock,beat;uniform vec3 tint;varying vec3 point,normalEye;varying float strength;
   void main(){
    float haze=.81+.11*sin(point.x*3.+clock+sin(point.y*4.))+.08*sin(point.y*6.-clock);
    float edge=abs(dot(normalize(normalEye),normalize(point)));
    float a=pow(strength,1.6)*edge*haze*(.24+.14*beat)*smoothstep(.2,4.,-point.z);
    gl_FragColor=vec4(tint,a);
   }`
  })
  const lamp=new T.Mesh(cone,mat)
  lamp.position.set(side*(3+k*.32),3.7,-k*3.1)
  scene.add(lamp);lamps.push(lamp)
 }
 const dust=new T.BufferGeometry(),pos=[]
 for(let i=0;i<1350;i++)pos.push(Math.random()*17-8.5,Math.random()*10-5,4-Math.random()*36)
 dust.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 const stars=new T.Points(dust,new T.PointsMaterial({color:0xb0cbff,size:.026,transparent:true,opacity:.76,blending:T.AdditiveBlending}))
 scene.add(stars)
 let width,height
 canvas.addEventListener('webglcontextlost',()=>{canvas.hidden=true;flight=null})
 return (w,h,q,p,x,y,t,bass,opacity)=>{
  canvas.style.opacity=opacity
  if(opacity<.003)return
  const scale=Math.min(1,1150*q/Math.max(w,h))
  if(width!==w*scale||height!==h*scale){
   width=w*scale;height=h*scale
   renderer.setSize(width,height,false)
   camera.aspect=w/h;camera.fov=w<h?75:60;camera.updateProjectionMatrix()
  }
  camera.position.set(x*.9+Math.sin(p*6)*.4,y*-.5+.5*Math.cos(p*6),6-19*p)
  camera.lookAt(0,0,camera.position.z-9)
  lamps.forEach((lamp,i)=>{
   lamp.rotation.z=(i%2?-1:1)*(.36+.24*Math.cos(t*.8+i*.56))
   lamp.rotation.x=-.24+.33*Math.sin(t*.6+i*.24)
  })
  beat.value=bass;clock.value=t
  stars.material.size=.024+.024*bass
  stars.rotation.z=t*.013
  renderer.render(scene,camera)
 }
}

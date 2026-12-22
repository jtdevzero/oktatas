import * as T from './three.js'
export function createFlight(canvas){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(62,1,.08,52)
 scene.fog=new T.FogExp2(0x03020b,.066)
 const rig=new T.Group()
 scene.add(rig)
 const colors=[0xff174d,0x327bff,0xa855ff]
 // Three additive layers per arch, with a bright core inside a wider halo.
 const shapes=[.015,.057,.22].map(r=>new T.TorusGeometry(3.4,r,5,72))
 const mats=colors.map(color=>[.94,.26,.055].map(opacity=>new T.MeshBasicMaterial({color,opacity,transparent:true,blending:T.AdditiveBlending,depthWrite:false})))
 for(let i=0;i<21;i++){
  const arch=new T.Group()
  shapes.forEach((geo,j)=>arch.add(new T.Mesh(geo,mats[i%3][j])))
  arch.position.set(Math.sin(i*.5)*.8,Math.cos(i*.37)*.42,-i*2.7)
  arch.rotation.z=i*.28;arch.scale.y=.74
  rig.add(arch)
 }
 const beams=[]
 for(const side of [-1,1]){
  const fan=new T.Group()
  const geo=new T.CylinderGeometry(.006,.012,30,4)
  for(let i=0;i<12;i++){
   const ray=new T.Mesh(geo,mats[side===1?1:0][0])
   ray.rotation.x=Math.PI/2;ray.rotation.y=0
   const aim=new T.Group()
   ray.position.z=15;aim.add(ray)
   aim.rotation.x=-.19+i*.038;aim.rotation.y=-side*(.04+i*.017)
   fan.add(aim)
  }
  scene.add(fan);beams.push(fan)
 }
 const points=new T.BufferGeometry(),pos=[]
 for(let i=0;i<1450;i++)pos.push(Math.random()*14-7,Math.random()*10-5,-Math.random()*54)
 points.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 scene.add(new T.Points(points,new T.PointsMaterial({color:0xb3ceff,size:.024,transparent:true,opacity:.76})))
 let width,height
 canvas.addEventListener('webglcontextlost',()=>{canvas.hidden=true;flight=null})
 return (w,h,q,p,x,y,t,bass,opacity)=>{
  canvas.style.opacity=opacity
  if(opacity<.003)return
  const scale=Math.min(1,1150*q/Math.max(w,h))
  if(width!==w*scale||height!==h*scale){
   width=w*scale;height=h*scale
   renderer.setSize(width,height,false)
   camera.aspect=w/h;camera.fov=w<h?78:62;camera.updateProjectionMatrix()
  }
  camera.position.set(x*.9+Math.sin(p*8)*.5,-y*.8+.3*Math.cos(p*9),4-32*p)
  camera.lookAt(Math.sin(8*p+.6)*.6,0,camera.position.z-7)
  camera.rotateZ(.16*Math.sin(p*7)+x*.11)
  rig.rotation.z=.08*t+p*1.3
  beams.forEach((fan,i)=>{
   fan.position.set(i?3:-3,.8,camera.position.z-15)
   fan.rotation.x=.14*Math.sin(t*.72+i)+.1*bass
  })
  for(const m of mats)m[2].opacity=.055+bass*.18
  renderer.render(scene,camera)
 }
}

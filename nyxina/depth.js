// Camera-space projection shared by the glass ribs, light rails and the photo planes.
function createDepth(canvas,wall){
 const g=canvas.getContext('2d'),tau=Math.PI*2
 const {sin,cos,min,max,abs}=Math
 const clamp=v=>min(1,max(0,v))
 const ease=v=>{v=clamp(v);return v*v*(3-2*v)}
 const cards=Array.from(wall.children)
 let W,H,f,ox,oy,time,beat,previous=-1,lastP=-1
 function line(points,color,alpha,width=1,closed=false){
  if(alpha<.005)return
  g.beginPath()
  for(const a of points)g.lineTo(a[0],a[1])
  if(closed)g.closePath()
  g.globalAlpha=clamp(alpha);g.strokeStyle=color;g.lineWidth=width;g.stroke()
 }
 function wave(side,level,shift){
  const n=W<750?17:25
  const hue=side>0?'#649aff':'#ff2856'
  const seg=W<750?54:78
  for(let j=0;j<=n;j++){
   const path=[],k=j/n
   for(let i=0;i<=seg;i++){
    const u=i/seg,z=1.28+u*3.2+k*.45
    const a=5*u+time*.29+side*1.6+k*2.15
    const X=side*(1-u)*W*.83*z/f
    const Y=(.22+.25*sin(a)+.11*cos(a*2.3)+.09*(k-.5))*z+side*shift
    path.push([ox+X*f/z,oy+(Y*f/z)*(1.12-.56*u)])
   }
   line(path,hue,level*(.11+.28*(1-k))*(1+beat*.38),.75)
   if(j===0||j===n)line(path,hue,level*.07,7)
  }
 }
 function corridor(p,amount,dx,dy){
  const z=24*p,roll=.15*sin(z*.45)+dx*.12
  const radius=min(W*.97,H*.82)
  const sections=[],strands=36
  for(let j=0;j<=27;j++){
   const id=Math.floor(z)+j+1,d=id-z
   const scale=radius/d
   const twist=roll+id*.103+time*.03
   const cx=ox+scale*(sin(id*.32)*.19-dx*.29)
   const cy=oy+scale*(cos(id*.24)*.16+dy*.2)
   const pts=[]
   for(let i=0;i<strands;i++){
    const a=i*tau/strands+twist
    const r=scale*(1+.10*cos(6*a-twist*8)+beat*.033)
    pts.push([cx+r*cos(a),cy+r*sin(a)])
   }
   sections.push({id,d,pts})
  }
  g.save()
  const bloom=g.createRadialGradient(ox,oy,0,ox,oy,radius*.58)
  bloom.addColorStop(0,'#939eff');bloom.addColorStop(.09,'#5016b1');bloom.addColorStop(1,'#13061600')
  g.globalAlpha=amount*.48;g.fillStyle=bloom;g.fillRect(0,0,W,H)
  for(let i=0;i<strands;i++){
   const path=sections.slice(1).map(s=>s.pts[i])
   const hue=i%6===0?'#ff8baf':'#6aaaff'
   line(path,hue,amount*(i%3===0?.37:.11),i%3===0?1.4:.75)
  }
  for(const {id,d,pts} of sections.slice().reverse()){
   const strength=amount*ease((d-.55)/1.8)*ease((27-d)/19)
   const hue=id%4<2?'#ff144d':'#266dff'
   const w=min(4,6/d)
   line(pts,hue,strength*.065,22*w,true)
   line(pts,hue,strength*.21,5*w,true)
   line(pts,hue,strength*.85,w*1.8,true)
   for(let j=0;j<6;j++){
    const i=(j*6+id)%strands
    line([pts[i],pts[(i+1)%strands]],'#fbefff',strength,w*.73)
   }
  }
  g.restore()
 }
 function photos(p,dx,dy,still){
  const small=W/H<.85
  for(let i=0;i<cards.length;i++){
   const delta=(p-.34-i*.071)*4.6
   const node=cards[i],side=i%2?1:-1
   const visible=!still&&delta>-.71&&delta<.87
   node.hidden=!visible
   if(!visible)continue
   const opacity=ease((delta+.71)/.5)*ease((.87-delta)/.53)
   const distance=1-delta*.77
   const x=(small?24:29)*side/distance+dx*3
   const y=((i%3-1)*7+dy*5)/distance
   node.style.opacity=opacity
   node.style.transform='translate3d(calc(-50% + '+x+'vw),calc(-50% + '+y+'vh),0) scale('+(1/distance)+') perspective(760px) rotateY('+(-side*(34+delta*8))+'deg) rotateZ('+(side*3)+'deg)'
  }
 }
 return (t,p,x,y,power,ring,tunnel,still)=>{
  photos(p,x,y,still)
  if(!still&&abs(lastP-p)<.00015&&t-previous<1/30)return
  previous=t;lastP=p
  W=canvas.width;H=canvas.height;f=min(W,H)*.65
  ox=W*.5-x*H*.028;oy=H*.48+y*H*.028;time=t;beat=power
  g.clearRect(0,0,W,H)
  g.globalCompositeOperation='lighter'
  if(ring>.005){
   const level=ring*(W/H<.85?.64:.91)
   wave(-1,level,x*.11);wave(1,level,x*.11)
  }
  if(tunnel>.004&&!still)corridor(p,tunnel,x,y)
 }
}

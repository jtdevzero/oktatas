// Camera-space projection shared by the glass ribs, light rails and the photo planes.
function createDepth(canvas,wall){
 const g=canvas.getContext('2d'),tau=Math.PI*2
 const {sin,cos,min,max,abs}=Math
 const clamp=v=>min(1,max(0,v))
 const ease=v=>{v=clamp(v);return v*v*(3-2*v)}
 const cards=Array.from(wall.children)
 cards.forEach((card,i)=>card.style.zIndex=String(7-i))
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
 // Sample a curving centreline ahead of the camera in world coordinates.
 let distance=0
 function corridor(amount,dx,dy){
  const z=distance+time*1.35
  const n=lightMode?32:48,count=lightMode?24:32
  const size=min(W,H),radius=size*1.22
  const pathX=v=>sin(v*.19)*.14+sin(v*.074)*.12
  const pathY=v=>cos(v*.145)*.12
  const rings=[]
  for(let j=0;j<count;j++){
   const id=Math.floor(z)+1+j,d=id-z,r=radius/d
   const x=ox+size*(pathX(id)-pathX(z)+dx*.12)*min(1,d/6)
   const y=oy+size*(pathY(id)-pathY(z)+dy*.09)*min(1,d/6)
   const angle=id*.13+time*.16+.17*sin(z*.23)
   const pts=[]
   for(let i=0;i<n;i++){
    const a=tau*i/n+angle,k=r*(1+.061*sin(4*a-id*.46)+.042*cos(3*a+id*.25)+beat*.025)
    pts.push([x+k*cos(a),y+k*sin(a)])
   }
   rings.push({id,d,x,y,pts})
  }
  const end={x:ox+size*(pathX(z+count)-pathX(z)+dx*.12),y:oy+size*(pathY(z+count)-pathY(z)+dy*.09)}
  const glow=g.createRadialGradient(end.x,end.y,0,end.x,end.y,size*.38)
  glow.addColorStop(0,'#03020d');glow.addColorStop(.2,'#4833bf');glow.addColorStop(1,'#13061600')
  g.globalAlpha=amount*.48;g.fillStyle=glow;g.fillRect(0,0,W,H)
  for(let i=0;i<n;i++){
   const hue=i%8<4?'#ff3465':'#519fff'
   const thread=rings.map(r=>r.pts[i])
   line(thread,hue,amount*(i%4?.19:.63),i%4?.8:1.55)
   if(i%4===0)line(thread,hue,amount*.09,9)
   const j=((i*7-Math.floor(z))%count+count)%count
   if(j>0&&j<count-1)line([thread[j],thread[j+1]],'#d3eaff',amount*.72*min(1,j/3,(count-1-j)/3),1.4)
  }
  for(const {id,d,pts} of rings.reverse()){
   const strength=amount*ease((d-.55)/1.7)*ease((count-d)/(count*.61))
   const hue=id%8<4?'#ff164f':'#266fff'
   const width=min(3,5/d)
   if(d<9)line(pts,hue,strength*.1,10*width,true)
   line(pts,hue,strength*(id%3?.47:.95),width*1.35,true)
   for(let j=0;j<4;j++){
    const i=(j*n/4+id)%n
    line([pts[i],pts[(i+1)%n]],'#ffcfe9',strength,width*.8)
   }
  }
 }
 // Position the light paths in the same cover coordinates as the portrait.
 const flare=document.createElement('canvas')
 flare.width=192;flare.height=192
 const brush=flare.getContext('2d')
 const glow=brush.createRadialGradient(96,96,0,96,96,96)
 glow.addColorStop(0,'#fff6b8');glow.addColorStop(.14,'#ff4a26');glow.addColorStop(1,'#ff133000')
 brush.fillStyle=glow;brush.fillRect(0,0,192,192)
 function solar(level,dx,dy,zoom){
  const narrow=W/H<=1.03,iw=max(W,H*1672/941),ih=iw*941/1672
  const mx=iw*.704+(W-iw)*(narrow?.78:.68),my=ih*.366+(H-ih)*(narrow?.4:.32)
  const ox=W*(narrow?.5:.7),oy=H*(narrow?.4:.38)
  const cx=ox+(mx-ox)*zoom+dx*W*.01,cy=oy+(my-oy)*zoom+dy*H*.012
  const r=min(iw*.203,W*.404)*zoom
  g.save()
  g.translate(cx,cy)
  if(narrow)g.scale(1,min(1.48,H/W))
  // Narrow caustics chase one another around the rim, masked over the hair.
  for(let j=0;j<7;j++){
   const rad=r*(1.025+j*.028+.011*sin(2*time+j))
   const a=(time*(.54+j*.043)+j*2.39)%tau
   for(const offset of [0,Math.PI]){
    const b=(a+offset)%tau
    const alpha=level*.83*ease((abs(cos(b))-.56)*5)
    if(alpha<.01)continue
    for(const [width,col,v] of [[10,'#ff1541',.11],[2,'#ff4629',.48],[.85,'#ffd9a3',.96]]){
     g.beginPath();g.arc(0,0,rad,b-.22,b+.20)
     g.strokeStyle=col;g.globalAlpha=alpha*v;g.lineWidth=width;g.stroke()
    }
    const px=rad*cos(b+.2),py=rad*sin(b+.2)
    if(j%2===0){
     g.globalAlpha=alpha
     g.drawImage(flare,px-r*.39,py-r*.066,r*.78,r*.132)
    }
   }
  }
  for(let i=0;i<(lightMode?94:200);i++){
   const u=(i*.618+time*(.17+.08*sin(i)))%1
   const a=i*2.4+u*.36+time*.12,dist=r*(1.02+u*u*.89)
   const alpha=level*sin(u*Math.PI)*ease((abs(cos(a))-.25)*3)
   if(alpha<.02)continue
   g.beginPath();g.moveTo(cos(a)*dist,sin(a)*dist)
   g.lineTo(cos(a+.007)*dist*(1+.025*u),sin(a+.007)*dist*(1+.025*u))
   g.strokeStyle=i%4?'#ff6339':'#ffeeb0';g.globalAlpha=alpha;g.lineWidth=1.3;g.stroke()
  }
  g.restore()
  // Crossing wave ribbons are kept below the wordmark.
  for(let k=0;k<2;k++){
   for(let j=0;j<(lightMode?8:13);j++){
    const pts=[]
    const samples=lightMode?40:72
    for(let i=0;i<=samples;i++){
     const u=i/samples,f=j/(lightMode?8:13)
     const phase=u*8+time*(k?1.18:-1.38)+f*1.6
     const v=(narrow?.895:.81)+(.035+.021*beat)*sin(phase)+.016*cos(phase*1.7)+f*.037
     pts.push([W*u,H*v])
    }
    line(pts,k?'#ff2159':'#429bff',level*(j===0?.85:.19),j===0?1.55:.75)
    if(!j)line(pts,k?'#ff2056':'#207dff',level*.1,9)
   }
  }
 }
 function fans(level){
  for(const sign of [-1,1]){
   const src=[W*(.5+sign*.43),H*.65]
   for(let i=0;i<13;i++){
    const a=W<H?.26+sin(time*.95+sign)*.22+i*.021:.46+sin(time*.95+sign)*.43+i*.037
    const dest=[src[0]-sign*H*1.4*cos(a),src[1]-H*1.4*sin(a)]
    const hue=sign>0?'#268aff':'#ff163a'
    line([src,dest],hue,level*(i%4?.17:.54),i%4?.8:1.55)
    if(i%4===0)line([src,dest],hue,level*.06,9)
   }
  }
 }
 function photos(p,dx,dy,still){
  const small=W/H<.85
  for(let i=0;i<cards.length;i++){
   const delta=(p-.492-i*.057)*6.45
   const node=cards[i],side=i%2?1:-1
   const visible=!still&&delta>-.71&&delta<.87
   if(node.hidden===visible)node.hidden=!visible
   if(!visible)continue
   const opacity=ease((delta+.71)/.5)*ease((.87-delta)/.53)
   const distance=1-delta*.77
   const x=(small?22:27)*side/distance+dx*3
   const y=((i%3-1)*(small?13:10)+dy*5+2.6*sin(time*1.37+i))/distance
   node.style.opacity=opacity
   node.style.transform='translate3d(calc(-50% + '+x+'vw),calc(-50% + '+y+'vh),0) scale('+(1/distance)+') perspective(760px) rotateY('+(-side*(34+delta*8))+'deg) rotateZ('+(side*3)+'deg)'
  }
 }
 return (t,p,x,y,power,ring,tunnel,still,hero,stage,zoom,travel)=>{

  if(!still&&t-previous<.007&&abs(lastP-p)<.00015)return
  distance=travel
  previous=t;lastP=p
  W=canvas.width;H=canvas.height;f=min(W,H)*.65
  ox=W*.5-x*H*.028;oy=H*.48+y*H*.028;time=t;beat=power
  g.clearRect(0,0,W,H)
  g.globalCompositeOperation='lighter'
  photos(p,x,y,still)
  if(hero>.01&&!still)solar(hero,x,y,zoom)
  if(stage>.01&&!still)fans(stage)
  if(ring>.005){
   const level=ring*(W/H<.85?.64:.91)
   wave(-1,level,x*.11);wave(1,level,x*.11)
  }
  if(tunnel>.004&&!still)corridor(tunnel,x,y)
  if(lightMode&&!still&&p<2.3){
   // A single transparent canvas handles sparks and atmospheric dust on touch screens.
   g.globalAlpha=.55
   for(let j=0;j<90;j++){
    const u=(j*.618+t*.009)%1,v=(j*.317+30-t*.022-p*.55)%1
    g.fillStyle=j%3?'#97c2ff':'#ff7688'
    g.fillRect(u*W,v*H,1+beat,1+beat)
   }
   g.globalAlpha=1
  }
 }
}

// Luminous dust projected along the same camera axis as the portal.
function atmosphere(el){
 const ctx=el.getContext('2d')
 let seed=976,previous=-1
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const points=Array.from({length:460},()=>[random()*Math.PI*2,.14+random()*1.23,random(),random()])
 return function draw(t,p,dx,dy,power,ring,tunnel,still){
  const W=el.width,H=el.height
  const travel=p*.92
  if(!still&&previous>0&&t-previous<.029)return
  previous=t
  ctx.clearRect(0,0,W,H)
  if(p>1.91&&p<2.35)return
  const r=Math.min(W*.385,H*.327)*(1+1.6*tunnel)
  ctx.save()
  ctx.translate(W*.5-dx*H*.028,H*.48+dy*H*.028)
  ctx.globalCompositeOperation='lighter'
  if(ring>.005){
   ctx.save()
   ctx.rotate(-.29+dy*.06)
   ctx.scale(1,.31)
   for(let j=0;j<5;j++){
    const radius=r*(1.18+j*.128+.03*Math.sin(t*.43+j))
    const start=t*(.08+j*.011)+j*1.82
    ctx.strokeStyle=j%2?'#ff466e':'#8fa6ff'
    ctx.lineWidth=j===2?2:1.2
    for(const angle of [0,Math.PI]){
     ctx.beginPath();ctx.arc(0,0,radius,angle-.77,angle+.77)
     ctx.globalAlpha=ring*(.4+power*.18);ctx.stroke()
    }
    const a=start%(Math.PI*2)
    if(Math.abs(Math.cos(a))>.78){
     ctx.globalAlpha=ring*.94
     ctx.fillStyle='#ffae98';ctx.beginPath()
     ctx.ellipse(radius*Math.cos(a),radius*Math.sin(a),1.9,6.1,0,0,Math.PI*2);ctx.fill()
    }
   }
   ctx.restore()
   for(let j=0;j<192;j++){
    const a=j*Math.PI/96+t*.026
    const radius=r*1.047
    ctx.globalAlpha=ring*(.2+.22*Math.sin(6*a+t*.44)**2)
    ctx.lineWidth=1;ctx.strokeStyle='#ff9c86'
    const outer=radius+r*(j%12===0?.034:.008+.011*power)
    ctx.beginPath();ctx.moveTo(radius*Math.cos(a),radius*Math.sin(a))
    ctx.lineTo(outer*Math.cos(a),outer*Math.sin(a));ctx.stroke()
   }
  }
  for(const [a,d,z,q] of points){
   const depth=.1+((z+10-travel-t*.013)%1)
   const angle=a+.016*t*(q-.5)
   const dist=d*.51*H/depth
   const x=dist*Math.cos(angle)+dx*(1-depth)*H*.19
   const y=dist*Math.sin(angle)+dy*(1-depth)*H*.17
   if(Math.abs(x)>W*.56||Math.abs(y)>H*.55||dist<r*.93*ring)continue
   const size=Math.min(3,(.48+q*.85)/depth)
   ctx.globalAlpha=Math.min(.92,(.16+.42*q+power*.22)*Math.min(1,(1.1-depth)*5)*(.72+.28*Math.sin(t*1.7+a*8)))
   ctx.fillStyle=q>.65?'#ff6e8d':'#acbbff'
   ctx.fillRect(x,y,size,size)
  }
  ctx.restore()
 }
}

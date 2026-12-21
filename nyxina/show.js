// NYXINA public scene. Native scrolling drives the camera, including keyboard and anchor navigation.
const $=q=>document.querySelector(q)
const face=$('.face'), stage=$('.stage'), logo=$('h1'), intro=$('.intro')
const canvas=$('canvas'), ctx=canvas.getContext('2d')
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const clamp=x=>Math.max(0,Math.min(1,x))
function ease(x){x=clamp(x);return x*x*(3-2*x)}
const stars=Array.from({length:160},()=>[Math.random()*2-1,Math.random()*2-1,Math.random()])
let w,h,stops,position,previous,painted,frame=0,time=0
function measure(){
 const width=canvas.clientWidth,height=canvas.clientHeight
 const ratio=Math.min(devicePixelRatio,1400/Math.max(width,height))
 w=Math.round(width*ratio);h=Math.round(height*ratio)
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 stops=['#live','#music','#booking'].map(q=>$(q).offsetTop)
 painted=undefined
 request()
}
function locationAt(s){
 const [a,b,c]=stops
 return s<a?clamp(s/a):s<b?1+clamp((s-a)/(b-a)):2+clamp((s-b)/(c-b))
}
function request(){if(!frame&&!document.hidden)frame=requestAnimationFrame(render)}
function render(ms){
 frame=0
 const dt=previous===undefined?0:Math.min(.05,(ms-previous)/1000)
 previous=ms
 const reduce=motion.matches,target=locationAt(scrollY)
 if(position===undefined||reduce)position=target
 // Exponential response uses elapsed time, independent of 60/120 Hz refresh.
 position+=(target-position)*(-Math.expm1(-dt/.094))
 if(Math.abs(target-position)<.0001)position=target
 const y=position,k=ease(y/.95),end=ease(y-2)
 if(painted!==y){
  face.style.opacity=1-k
  stage.style.opacity=k*(1-end)
  face.style.transform='scale('+(1+k*.78)+')'
  const zoom=ease(y/.65)
  logo.style.transform='translate(-50%,-50%) scale('+(reduce?1:1+zoom*2.7)+')'
  logo.style.opacity=1-ease((y-.09)/.46)
  intro.style.transform='translate3d(0,'+(Math.min(y,1)*46)+'%,0)'
  intro.style.visibility=y>=.99?'hidden':'visible'
  painted=y
 }
 if(!reduce){time+=dt;request()}
 draw(y,reduce?0:time,k,end)
}
function draw(y,t,k,end){
 ctx.clearRect(0,0,w,h)
 ctx.globalCompositeOperation='lighter'
 for(const [a,b,z] of stars){
 const d=.08+(z+10-y*.81-t*.018)%1
 const x=w*(.5+a/d*.47),v=h*(.44+b/d*.48)
 ctx.fillStyle='rgba(155,191,255,'+(.55*(1-d))+')'
 ctx.fillRect(x,v,1/d,1/d)
 }
 const intensity=1-.8*k+.8*end
 for(let i=0;i<4;i++){
 const left=i%2===0, x=left?0:w, v=h*(.27+.11*i+.04*Math.sin(t*.52+i)+.17*end)
 const ex=w*(left?.48:.52),ey=h*(.4+.12*Math.cos(t*.42+i)+.22*end)
 const g=ctx.createLinearGradient(x,v,ex,ey)
 g.addColorStop(0,'#ff154a');g.addColorStop(1,'#ff144000')
 ctx.strokeStyle=g;ctx.beginPath();ctx.moveTo(x,v);ctx.lineTo(ex,ey)
 for(const width of [14,4,1]){ctx.globalAlpha=intensity*.78/width;ctx.lineWidth=width;ctx.stroke()}
 }
 ctx.globalAlpha=1
}
new ResizeObserver(measure).observe($('main'))
addEventListener('resize',measure)
addEventListener('scroll',request,{passive:true})
motion.addEventListener('change',measure)
document.addEventListener('visibilitychange',()=>{previous=undefined;request()})
measure()

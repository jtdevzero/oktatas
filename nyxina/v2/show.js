const $=q=>document.querySelector(q),motion=matchMedia('(prefers-reduced-motion: reduce)')
const clamp=x=>Math.max(0,Math.min(x,1)),ease=x=>clamp(x)**2*(3-2*clamp(x))
const world=$('#world'),sky=$('#space'),floor=$('#floor'),c=floor.getContext('2d')
let gpu
try{gpu=space(sky)}catch(e){console.warn(e)}
const backup=document.createElement("canvas");sky.after(backup);backup.style.inset="0";const fallback=portable(backup);backup.hidden=!!gpu;if(!gpu)sky.hidden=true
sky.addEventListener('webglcontextlost',e=>{e.preventDefault();sky.hidden=true;backup.hidden=false;request()})
sky.addEventListener('webglcontextrestored',()=>{gpu=space(sky);sky.hidden=!gpu;backup.hidden=!!gpu;request()})
const desk=$('#mixer'),m=desk.getContext('2d')
desk.width=1440;desk.height=600
m.fillStyle='#070811';m.fillRect(0,0,1440,600)
function circle(g,x,y,r,col){g.fillStyle=col;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
for(let x of [255,1185]){
 for(let [r,col] of [[225,'#1c202b'],[214,'#22deff'],[210,'#050611'],[193,'#394052'],[183,'#080a10'],[100,'#131929'],[88,'#030307'],[75,'#fe1749'],[70,'#11101d']])circle(m,x,258,r,col)
 for(let i=0;i<100;i++)circle(m,x+201*Math.cos(i*.06283),258+201*Math.sin(i*.06283),2,'#ddd')
 for(let j=0;j<8;j++){m.fillStyle=j%3?'#eb2250':'#1fdcff';m.fillRect(x-216+55*j,510,46,48)}
}
for(let x=545;x<940;x+=70){
 for(let y=55;y<300;y+=64){circle(m,x,y,23,'#42465e');circle(m,x,y,20,'#13151e');m.fillStyle='#eee';m.fillRect(x-2,y-20,4,10)}
 m.fillStyle='#252733';m.fillRect(x-4,318,8,212)
 m.fillStyle='#b8bfd3';m.fillRect(x-24,350+90*Math.random(),48,23)
 for(let i=0;i<18;i++){m.fillStyle=i<3?'#ff2054':'#56eddb';m.fillRect(x+23,315+i*10,5,6)}
}
let audio,analyser,data,timer
function kick(){
 const osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime
 osc.frequency.setValueAtTime(145,now);osc.frequency.exponentialRampToValueAtTime(48,now+.095)
 gain.gain.setValueAtTime(.26,now);gain.gain.exponentialRampToValueAtTime(.0001,now+.38)
 osc.connect(gain).connect(analyser);osc.start();osc.stop(now+.4)
}
function silence(){
 clearInterval(timer);audio?.close();audio=null;$('#sound').setAttribute('aria-pressed','false')
}
$('#sound').onclick=async()=>{
 if(audio)return silence()
 audio=new AudioContext();analyser=audio.createAnalyser();analyser.fftSize=512
 data=new Uint8Array(512);analyser.connect(audio.destination)
 await audio.resume();if(!audio)return
 kick();timer=setInterval(kick,480);$('#sound').setAttribute('aria-pressed','true')
}
let tx=0,ty=0,x=0,y=0,tilted=false
addEventListener('pointermove',e=>{if(!tilted&&e.pointerType==='mouse'){tx=e.clientX/innerWidth-.5;ty=e.clientY/innerHeight-.5}})
function tilt(e){tx=clamp(.5+e.gamma/48)-.5;ty=clamp(.5+(e.beta-50)/75)-.5}
const button=$('#tilt')
button.hidden=!window.DeviceOrientationEvent||!navigator.maxTouchPoints
button.onclick=async()=>{
 try{
 if(!tilted&&DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')return
 tilted=!tilted
 if(tilted)addEventListener('deviceorientation',tilt)
 else{removeEventListener('deviceorientation',tilt);tx=ty=0}
 button.setAttribute('aria-pressed',String(tilted))
 }catch{button.hidden=true}
}
const people=Array.from({length:190},()=>[Math.random()*2-1,Math.random(),Math.random()*6.28])
function crowd(t,k,pulse){
 const w=floor.width,h=floor.height
 c.clearRect(0,0,w,h)
 if(k<=0||k>=1)return
 c.globalAlpha=ease(k*6)*ease((1-k)*6)
 c.globalCompositeOperation='lighter'
 for(let i=-5;i<=5;i++){
 const a=w*(.5+.14*Math.sign(i)),b=w*(.5+i*.21+Math.sin(t*.43+i)*.16)
 const g=c.createLinearGradient(a,h*.4,b,0)
 g.addColorStop(0,i%2?'#ff235c99':'#50ddff88');g.addColorStop(1,'#0000')
 c.fillStyle=g;c.beginPath();c.moveTo(a,h*.4);c.lineTo(b-w*.055,0);c.lineTo(b+w*.055,0);c.fill()
 }
 c.globalCompositeOperation='source-over'
 for(let j=9;j>=0;j--){
 const d=j+1-(k*17%1)+.24,r=h*.10/d
 for(let i=0;i<19;i++){
 const [u,v,a]=people[((j+Math.floor(k*17))%10)*19+i],px=w*(.5+(i-9+u*.36-x)*.044/d*6),py=h*.4+r*(4.4+v*.8+.17*Math.sin(a+t*3)-pulse*.22)
 if(px<-r||px>w+r||py>h+3*r)continue
 const col='rgb('+Math.round(7+d*2)+',6,'+Math.round(14+d*2)+')'
 c.fillStyle=col;c.fillRect(px-r,py+r,2*r,h)
 circle(c,px,py+r,r,col)
 circle(c,px,py,r*.58,'#9b2548');circle(c,px,py+.07*r,r*.58,col)
 if(v>.72){c.lineWidth=r*.32;c.lineCap='round';c.strokeStyle=col;c.beginPath();c.moveTo(px,py+r);c.lineTo(px+r,py-.3*r);c.lineTo(px+r*(1+.5*Math.sin(t+a)),py-1.6*r);c.stroke()}
 }
 }
 c.globalAlpha=1
}
let w,h,stops,position,prev,frame=0,time=0
const tracks=[...document.querySelectorAll('.track img')]
function request(){if(!frame&&!document.hidden)frame=requestAnimationFrame(render)}
function measure(){
 w=world.clientWidth;h=world.clientHeight
 for(const el of [floor,sky,backup]){
 const ratio=Math.min(devicePixelRatio,(el===sky?1050:1400)/Math.max(w,h))
 el.width=Math.round(w*ratio);el.height=Math.round(h*ratio)
 }
 stops=['#live','#music','#booking'].map(q=>$(q).offsetTop)
 request()
}
function render(ms){
 frame=0
 const dt=prev==null?0:Math.min(.055,(ms-prev)/1000);prev=ms
 const [a,b,d]=stops,s=Math.max(0,scrollY),reduce=motion.matches
 const target=s<a?s/a:s<b?1+(s-a)/(b-a):2+clamp((s-b)/(d-b))
 if(reduce||position==null)position=target
 position+=(target-position)*(-Math.expm1(-dt/.092))
 const p=position,fade=(a,b)=>ease((p-a)/(b-a))
 if(!reduce){time+=dt;x+=(tx-x)*dt*6;y+=(ty-y)*dt*6;request()}
 else{x=y=0}
 let pulse=0
 if(audio&&!reduce){analyser.getByteTimeDomainData(data);for(const n of data)pulse=Math.max(pulse,Math.abs(n-128)/34)}
 const tunnel=reduce?0:fade(.06,.32)*(1-fade(.63,.98))+.48*fade(1.7,1.94)*(1-fade(2.21,2.77))
 const ring=1-fade(.05,.4)+fade(2.28,2.94)
 const paint=sky.hidden?fallback:gpu;paint(time,p*19,x,y,tunnel,pulse,ring)
 $(".ghost").style.opacity=fade(.38,.66)*(1-fade(.68,.92))
 const face=fade(.58,.93)*(1-fade(1,1.32))
 $('.face').style.opacity=face
 $('.face').style.transform='translate3d('+x*14+'px,'+y*10+'px,0) scale('+(reduce?1:1+.45*(1-face))+')'
 $('.stage').style.opacity=fade(1.04,1.29)*(1-fade(1.66,1.97))
 $('.stage').style.transform='scale('+(reduce?1:1+fade(1.18,1.88)*.5)+')'
 const intro=$('.intro')
 intro.style.opacity=1-fade(.07,.31)
 intro.style.transform='translateY('+Math.min(s,innerHeight)*.86+'px)'
 $('h1').style.transform='translate(-50%,-50%) scale('+(reduce?1:1+fade(0,.35)*3)+')'
 crowd(time,reduce?0:clamp((p-1.1)/.61),pulse)
 const deck=fade(1.41,1.62)*(1-fade(1.71,1.93))
 $('#deck').style.opacity=reduce?0:deck
 desk.style.transform='translate(-50%,-50%) rotateX(49deg) rotateZ('+(-6+x*6)+'deg) translateZ('+(-45+105*fade(1.42,1.95))+'vh)'
 tracks.forEach((img,i)=>{
 const offset=ease((1.84+i*.035-p)*4)
 img.style.transform=reduce?'none':'perspective(500px) translate3d('+offset*(-8)+'vw,0,'+offset*180+'px) rotateY('+offset*-48+'deg)'
 })
}
new ResizeObserver(measure).observe($('main'))
addEventListener('resize',measure);addEventListener('scroll',request,{passive:true})
motion.addEventListener('change',measure)
document.addEventListener('visibilitychange',()=>{prev=null;if(document.hidden)silence();request()})
measure()
const gallery=$('dialog'),photos=[...document.querySelectorAll('.photos img')]
let current=0
function displayPhoto(n){
 current=(n+photos.length)%photos.length
 const photo=photos[current]
 $('dialog img').src=photo.src
 $('dialog img').alt=photo.alt
}
photos.forEach((img,i)=>img.parentElement.onclick=()=>{displayPhoto(i);gallery.showModal()})
$('.close').onclick=()=>gallery.close()
$('.next').onclick=()=>displayPhoto(current+1)
$('.prev').onclick=()=>displayPhoto(current-1)
gallery.onkeydown=e=>{
 if(e.key==='ArrowRight')displayPhoto(current+1)
 if(e.key==='ArrowLeft')displayPhoto(current-1)
}
gallery.onclick=e=>{if(e.target===gallery)gallery.close()}
let touch
gallery.ontouchstart=e=>touch=e.touches[0].clientX
gallery.ontouchend=e=>{
 const delta=e.changedTouches[0].clientX-touch
 if(Math.abs(delta)>50)displayPhoto(current-Math.sign(delta))
}

const $=q=>document.querySelector(q),motion=matchMedia('(prefers-reduced-motion: reduce)')
const clamp=x=>Math.max(0,Math.min(x,1)),ease=x=>clamp(x)**2*(3-2*clamp(x))
const world=$('#world'),sky=$('#space')
let gpu
try{gpu=space(sky)}catch(e){console.warn(e)}
const backup=document.createElement("canvas");sky.after(backup);backup.style.inset="0";const fallback=portable(backup);backup.hidden=!!gpu;if(!gpu)sky.hidden=true
sky.addEventListener('webglcontextlost',e=>{e.preventDefault();sky.hidden=true;backup.hidden=false;request()})
sky.addEventListener('webglcontextrestored',()=>{gpu=space(sky);sky.hidden=!gpu;backup.hidden=!!gpu;request()})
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
const video=$('video')
let playing=false
function playback(visible){
 if(visible===playing)return
 playing=visible
 if(visible)video.play().catch(()=>{})
 else video.pause()
}
let w,h,stops,position,prev,frame=0,time=0
const tracks=[...document.querySelectorAll('.track img')]
function request(){if(!frame&&!document.hidden)frame=requestAnimationFrame(render)}
function measure(){
 w=world.clientWidth;h=world.clientHeight
 for(const el of [sky,backup]){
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
 if(p<1.28||p>1.7){const paint=sky.hidden?fallback:gpu;paint(time,p*17,x,y,tunnel,pulse,ring)}
 const iris=fade(.06,.56)
 playback(!document.hidden&&!reduce&&p<.65)
 $('.ghost').style.opacity=1-fade(.26,.64)
 $('.ghost').style.transform='scale('+(reduce?1:1+iris*1.1)+')'
 const face=fade(.48,.91)*(1-fade(1,1.31))
 $('.face').style.opacity=face
 $('.face').style.transform='translate3d('+x*14+'px,'+y*10+'px,0) scale('+(reduce?1:1+.32*(1-face))+')'
 $('.stage').style.opacity=fade(1.02,1.27)*(1-fade(1.55,1.73))
 $('.stage').style.transform='scale('+(reduce?1:1+fade(1.14,1.75)*.46)+')'
 $('.booth').style.opacity=fade(1.38,1.58)*(1-fade(1.72,1.97))
 $('.booth').style.transform='scale('+(reduce?1:1+fade(1.47,1.96)*.27)+')'
 const shot=p>1.49?'02':'01'
 if($('output').value!==shot)$('output').value=shot
 $('.film').style.opacity=fade(1.18,1.34)*(1-fade(1.68,1.86))
 const intro=$('.intro')
 intro.style.opacity=1-fade(.05,.3)
 intro.style.transform='translateY('+Math.min(s,h)*.75+'px)'
 $('h1').style.transform='translate(-50%,-50%) scale('+(reduce?1:1+fade(0,.35)*2.5)+')'
 $('.rail i').style.transform='scaleY('+p/3+')'
 $('.sleeve').style.transform=reduce?'none':'translateY('+((2-p)*12)+'vh) rotate('+((p-2)*18)+'deg)'
 $('.disc').style.transform=reduce?'none':'rotate('+(time*14+p*120)+'deg)'
}
new ResizeObserver(measure).observe($('main'))
addEventListener('resize',measure);addEventListener('scroll',request,{passive:true})
motion.addEventListener('change',measure)
document.addEventListener('visibilitychange',()=>{prev=null;if(document.hidden){silence();playback(false)};request()})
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
const sleeve=$('.sleeve img')
for(const img of tracks){
 const link=img.closest('a')
 function select(){
  if(sleeve.src===img.src)return
  sleeve.src=img.src
  if(!motion.matches)sleeve.animate([{opacity:.4},{opacity:1}],{duration:280})
 }
 link.onpointerenter=link.onfocus=select
}
let noticeTimer
$('#copy').onclick=async()=>{
 const status=$('#notice')
 try{await navigator.clipboard.writeText($('.email').href.slice(7).split('?')[0]);status.textContent='E-mail-cím másolva'}
 catch{status.textContent='Jelöld ki a fenti címet a másoláshoz.'}
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>status.textContent='',2600)
}

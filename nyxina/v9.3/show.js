const $=q=>document.querySelector(q),motion=matchMedia('(prefers-reduced-motion: reduce)')
const clamp=x=>Math.max(0,Math.min(x,1)),ease=x=>clamp(x)**2*(3-2*clamp(x))
const lightMode=matchMedia('(pointer:coarse),(max-width:760px)').matches
const dust=atmosphere($('#dust'))
const depth=createDepth($('#depth'),$('.fly'))
const world=$('#world'),sky=$('#space')
let gpu
try{if(!lightMode)gpu=space(sky)}catch(e){console.warn(e)}
const backup=document.createElement("canvas");sky.after(backup);backup.style.inset="0";const fallback=portable(backup);backup.hidden=!!gpu;if(!gpu)sky.hidden=true
if(lightMode){backup.hidden=true;$('#dust').hidden=true;world.style.background='radial-gradient(ellipse at 50% 45%,#221332,#04040e 64%)'}
sky.addEventListener('webglcontextlost',e=>{e.preventDefault();sky.hidden=true;backup.hidden=false;request()})
sky.addEventListener('webglcontextrestored',()=>{gpu=space(sky);sky.hidden=!gpu;backup.hidden=!!gpu;request()})
let audio,analyser,data,timer
let step,nextBeat,noise,filter,master
const settings={tempo:125,cut:9000,volume:65},layers={kick:true,bass:true,hat:true,keys:true}
function syncPower(on){
 for(const el of [$('#sound'),$('#power')])el.setAttribute('aria-pressed',String(on))
 $('#power').textContent=on?'Ⅱ Beat':'▶ Beat'
 request()
}
function sequence(){
 if(!audio||audio.state!=='running')return
 if(nextBeat<audio.currentTime)nextBeat=audio.currentTime+.012
 while(nextBeat<audio.currentTime+.14){
  const at=nextBeat,i=step%32
  function note(f,end,level,duration,type='sine'){
   const source=f?audio.createOscillator():audio.createBufferSource(),amp=audio.createGain()
   if(f){source.type=type;source.frequency.setValueAtTime(f,at);source.frequency.exponentialRampToValueAtTime(end,at+duration*.24)}
   else source.buffer=noise
   amp.gain.setValueAtTime(0,at);amp.gain.linearRampToValueAtTime(level,at+.004);amp.gain.exponentialRampToValueAtTime(.0001,at+duration)
   source.connect(amp).connect(filter);source.start(at);source.stop(at+duration+.01)
  }
  if(layers.kick&&i%4===0)note(149,48,.26,.4)
  if(layers.hat&&(i%4===2||i===15||i===29))note(0,0,i%4===2?.055:.025,.08)
  if(layers.hat&&i%8===4)note(0,0,.048,.15)
  if(layers.bass&&[2,6,9,10,14,18,22,25,27,30].includes(i)){
   const hz=i<16?55:i<24?65.406:49
   note(hz,hz,.13,.21,'triangle')
  }
  if(layers.keys&&(i===2||i===18))for(const hz of (i===2?[220,261.63,329.63]:[261.63,329.63,392]))note(hz,hz,.024,1.3)
  step++;nextBeat+=15/settings.tempo
 }
}
function silence(){
 clearInterval(timer);audio?.close();audio=null;syncPower(false)
}
$('#sound').onclick=async()=>{
 if(audio)return silence()
 $('#audioStatus').textContent=''
 $('#embed').replaceChildren();$('#setPlayer').replaceChildren();$('#screen').hidden=false
 if(!window.AudioContext){$('#audioStatus').textContent='Web Audio unavailable';return}
 audio=new AudioContext();analyser=audio.createAnalyser();analyser.fftSize=2048
 filter=audio.createBiquadFilter();filter.frequency.value=settings.cut
 master=audio.createGain();master.gain.value=settings.volume/100
 filter.connect(master).connect(analyser)
 data=new Uint8Array(512);analyser.connect(audio.destination)
 const instance=audio;try{await instance.resume()}catch{if(instance===audio)silence();return}if(instance!==audio)return
 step=0;nextBeat=audio.currentTime+.016
 noise=audio.createBuffer(1,Math.floor(audio.sampleRate*.25),audio.sampleRate)
 const samples=noise.getChannelData(0)
 let prevSample=0
 for(let i=0;i<samples.length;i++){let n=Math.random()-.5;samples[i]=n-prevSample;prevSample=n}
 sequence();timer=setInterval(sequence,40);syncPower(true)
}
let tx=0,ty=0,x=0,y=0,tilted=false
addEventListener('pointermove',e=>{if(!tilted&&e.pointerType==='mouse'){tx=e.clientX/innerWidth-.5;ty=e.clientY/innerHeight-.5}})
function tilt(e){tx=clamp(.5+e.gamma/48)-.5;ty=clamp(.5+(e.beta-50)/75)-.5}
const button=$('#tilt')
if(innerWidth<440)$('#jump').prepend(button)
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
const video=$('.ghost video'),second=$('.stage video'),clubFirst=video.classList.contains('club')
const transition=$('.clubshot video')
$('.face').append(video)
const active=new Set()
function control(el,visible){
 if(visible===active.has(el))return
 if(!visible){active.delete(el);el.pause();return}
 active.add(el)
 el.muted=true
 el.play().catch(()=>{if(active.has(el))el.classList.add('still')})
}
function playback(visible){control(video,visible);if(document.hidden){control(second,false);control(transition,false)}}
let quality=navigator.connection?.saveData ? .58 : lightMode ? .72 : 1,slow=0,flight,low=0
let lastScroll=-1,totalScroll,w,h,stops,labTop,position,prev,frame=0,time=0
const tracks=[...document.querySelectorAll('.track img')]
function request(){if(!frame&&!document.hidden)frame=requestAnimationFrame(render)}
function measure(){
 w=world.clientWidth;h=world.clientHeight
 for(const el of lightMode?[$('#depth')]:[sky,backup,$('#dust'),$('#depth')]){
 const ratio=Math.min(devicePixelRatio,(lightMode?1150:el===sky?1050:1400)*quality/Math.max(w,h))
 if(el.width!==Math.round(w*ratio))el.width=Math.round(w*ratio)
  if(el.height!==Math.round(h*ratio))el.height=Math.round(h*ratio)
 }
 lastScroll=-1
 totalScroll=Math.max(1,document.documentElement.scrollHeight-h)
 labTop=$('#lab').offsetTop
 stops=['#live','#music','#sets','#tour','#social','#press','#booking'].map(q=>$(q).offsetTop)
 request()
}
function render(ms){
 frame=0
 if(prev&&ms-prev>35&&ms-prev<200)slow++;else slow=Math.max(0,slow-1)
 if(slow>=15&&quality>.6){quality*=.75;slow=0;measure()}
 const dt=prev==null?0:Math.min(.064,(ms-prev)/1000);prev=ms
 const [a,b,,,,press,d]=stops,s=Math.max(0,scrollY),reduce=motion.matches
 // Keep scrolling native. Stop the full-screen scene once the opaque sections cover it.
 const covered=s>=labTop-1
 if(covered!==world.classList.contains('rest'))world.classList.toggle('rest',covered)
 if(s!==lastScroll){
  lastScroll=s
  $('.rail i').style.transform='scaleY('+clamp(s/totalScroll)+')'
  const marker=String(stops.filter(offset=>s+h*.44>=offset).length+1+Number(s+h*.44>=labTop)).padStart(2,'0')
  if($('.markers span').textContent!==marker)$('.markers span').textContent=marker
 }
 if(covered){
  position=2
  for(const el of active)control(el,false)
  if(audio&&!reduce&&s<stops[2]){
   analyser.getByteFrequencyData(data)
   low+=(Math.max(...data.slice(1,6))/255-low)*Math.min(1,dt*14)
   time+=dt;request()
  }else low=0
  if(s<stops[2]&&window.meterPaint)window.meterPaint(low,time)
  return
 }
 const target=s<a?s/a:s<b?1+(s-a)/(b-a):2+.32*clamp((s-b)/(press-b))
 if(reduce||position==null||Math.abs(position-target)>.6)position=target
 position+=(target-position)*(-Math.expm1(-dt/(lightMode ? .052 : .09)))
 const p=position,fade=(a,b)=>ease((p-a)/(b-a))
 if(!reduce){time+=dt;x+=(tx-x)*dt*6;y+=(ty-y)*dt*6;request()}
 else{x=y=0}
 let pulse=0
 if(audio&&!reduce){
  analyser.getByteFrequencyData(data)
  pulse=Math.max(...data.slice(1,6))/255
 }
 low+=(pulse-low)*Math.min(1,dt*14)
 if(window.meterPaint&&s+h>=labTop&&s<stops[2])window.meterPaint(low,time)
 const progress=fade(.12,.58)
 const iris=fade(.038,.24),focus=w/h<1.04?50:71
 const zoom=reduce?1:1.033+.48*iris+.025*Math.sin(time*1.09)+low*.018
 const flightIn=fade(.37,.56)*(1-fade(.77,.925))
 if(flight)flight(w,h,quality,progress,x,y,time,low,reduce?0:fade(.07,.22)*(1-fade(.43,.58)))
 const tunnel=reduce?0:fade(.06,.32)*(1-fade(.63,.98))+.48*fade(1.7,1.94)*(1-fade(2.21,2.77))
 const ring=0
 depth(time,p,x,y,pulse,ring,p<1?flightIn:tunnel,reduce,1-fade(.065,.19),fade(.12,.25)*(1-fade(.39,.5)),zoom)
 if(!lightMode)dust(time,p,x,y,pulse,ring,tunnel,reduce)
 if(!lightMode&&((p>.52&&p<1.28)||p>1.7)){const paint=sky.hidden?fallback:gpu;paint(time,p*17,x,y,0,pulse,ring)}

 playback(!document.hidden&&!reduce&&p>.92&&p<1.105)
 control(second,!document.hidden&&!reduce&&p>1.105&&p<1.53)
 control(transition,!document.hidden&&!reduce&&p>.28&&p<.57)
 const arena=$('.clubshot'),portrait=$('.ghost')
 arena.style.opacity=reduce?0:(lightMode?iris:1)*(1-fade(.44,.67))
 arena.style.clipPath=lightMode||iris>=1?'none':'circle('+(iris*100)+'% at '+(focus+(50-focus)*iris)+'% 39%)'
 if(p>.025&&p<.69)arena.style.transform='translate3d('+x*14+'px,'+y*10+'px,0) scale('+(1.025+.62*progress)+')'
 transition.style.opacity=fade(.31,.47)
 portrait.style.opacity=1-fade(.17,.26)
 if(p<.27)portrait.style.transform='translate3d('+x*12+'px,'+y*10+'px,0) scale('+zoom+')'
 video.style.opacity=reduce?0:fade(.96,1.04)*(1-fade(1.05,1.15))
 if(window.sparks)window.sparks(time,low,reduce)
 if(window.shelfMotion&&p>1.5&&p<2.2)window.shelfMotion(reduce?1:fade(1.76,2))
 const face=fade(.75,.97)*(1-fade(1,1.31))
 $('.face').style.opacity=face
 $('.face').style.transform='translate3d('+x*14+'px,'+y*10+'px,0) scale('+(reduce?1:1+.32*(1-face))+')'
 $('.stage').style.opacity=fade(1.03,1.24)*(1-fade(1.4,1.52))
 $('.stage').style.transform='scale('+(reduce?1:1+fade(1.14,1.75)*.18)+')'
 $('.booth').style.opacity=fade(1.54,1.66)*(1-fade(1.76,1.96))
 $('.booth').style.transform='scale('+(reduce?1:1+fade(1.47,1.96)*.27)+')'
 const red=$('.red')
 red.style.opacity=fade(1.31,1.42)*(1-fade(1.51,1.64))
 red.style.transform=reduce?'none':'translate3d('+x*14+'px,'+y*10+'px,0) scale('+(1.18-.13*fade(1.31,1.64))+')'
 const shot=p>1.58?'03':p>1.37?'02':'01'
 if($('.film output').value!==shot)$('.film output').value=shot
 $('.film').style.opacity=fade(1.18,1.34)*(1-fade(1.68,1.86))
 const intro=$('.intro')
 if(p<.18||!intro.inert){
 $('.scroll').style.opacity=1-fade(0,.068)
 intro.style.opacity=1-fade(.02,.14);intro.inert=p>.155
 intro.style.transform='translateY('+Math.min(s,h)*.75+'px)'
 $('h1').style.transform='scale('+(reduce?1:1+fade(0,.19)*.34)+')'
 }
 if(p<1.38||p>2.24)return
 const drift=clamp((2-p)*3)
 $('.sleeve').style.transform=reduce?'none':'translateY('+(drift*16)+'vh) rotateX('+(10+drift*35-y*9)+'deg) rotateY('+(-9+drift*24+x*14)+'deg) rotateZ('+(-4-drift*11)+'deg)'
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
 for(const [i,b] of [...$('#strip').children].entries())b.setAttribute('aria-pressed',String(i===current))
 $('.caption').textContent='0'+(current+1)+' / 0'+photos.length+'　'+photo.alt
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
let chosen=-1
function vinyl(index){
 const next=(index+tracks.length)%tracks.length
 if(next===chosen)return
 chosen=next;window.updateShelf?.(next)
 document.querySelector('#embed').replaceChildren();const track=tracks[next],btn=track.closest('button')
 for(const img of tracks)img.parentNode.setAttribute('aria-pressed',String(img===track))
 $('#number').textContent='0'+(next+1)+' / 0'+tracks.length
 $('#listen').href=btn.dataset.url
 $('#listen span').textContent=btn.textContent
 sleeve.src=track.src
 $('.label').style.backgroundImage='url("'+track.src+'")'
 if(!motion.matches&&!$('.sleeve').classList.contains('open'))sleeve.animate([{opacity:.38,transform:'rotateY(-24deg) rotateZ(-11deg)'},{opacity:1,transform:'rotateY(10deg) rotateZ(-6deg)'}],{duration:420,easing:'ease-out'})
}
tracks.forEach((img,i)=>img.parentNode.onclick=()=>vinyl(i))
$('#forward').onclick=()=>vinyl(chosen+1)
$('#back').onclick=()=>vinyl(chosen-1)
const cover=$('.sleeve')
let origin
cover.onpointerdown=e=>{origin=e.clientX;cover.setPointerCapture(e.pointerId)}
cover.onpointerup=e=>{
 if(origin===undefined)return
 const d=e.clientX-origin
 if(Math.abs(d)>32)vinyl(chosen-Math.sign(d))
 origin=undefined
}
cover.onpointercancel=()=>origin=undefined
$('#flip').onclick=()=>{
 const open=cover.classList.toggle('open')
 $('#flip').setAttribute('aria-pressed',String(open))
}
vinyl(0)
let noticeTimer
$('#copy').onclick=async()=>{
 const status=$('#notice')
 try{await navigator.clipboard.writeText($('.email').href.slice(7).split('?')[0]);status.textContent=document.documentElement.lang==='en'?'Email copied':'E-mail-cím másolva'}
 catch{status.textContent=document.documentElement.lang==='en'?'Select the email above.':'Jelöld ki a fenti címet a másoláshoz.'}
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>status.textContent='',2600)
}

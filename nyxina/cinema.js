const opening=$('#opening')
function enter(){opening.classList.add('done')}
video.addEventListener('loadeddata',enter,{once:true})
if(video.readyState>=2||motion.matches||location.hash)enter()
setTimeout(enter,1450)

for(const [key,name,min,max,stepSize,unit] of [['tempo','Tempo',95,155,1,'BPM'],['cut','Low pass',100,16000,50,'Hz'],['volume','Master',0,100,1,'%']]){
 const label=document.createElement('label')
 label.innerHTML=name+'<b></b><input type="range" min="'+min+'" max="'+max+'" step="'+stepSize+'" value="'+settings[key]+'">'
 const range=label.querySelector('input')
 range.oninput=()=>{
  settings[key]=Number(range.value)
  label.querySelector('b').textContent=range.value+' '+unit
  if(audio){
   master.gain.setTargetAtTime(settings.volume/100,audio.currentTime,.025)
   filter.frequency.setTargetAtTime(settings.cut,audio.currentTime,.025)
  }
 }
 range.oninput();$('#knobs').append(label)
}
for(const pad of document.querySelectorAll('[data-layer]'))pad.onclick=()=>{
 const key=pad.dataset.layer
 layers[key]=!layers[key];pad.setAttribute('aria-pressed',String(layers[key]))
}
$('#power').onclick=()=>$('#sound').click()
const meter=$('#meter').getContext('2d')
let last=-1
window.meterPaint=(power,t)=>{
 if(t-last<.03&&audio&&!motion.matches)return
 last=t
 meter.clearRect(0,0,500,96)
 for(let i=0;i<62;i++){
  const h=audio&&!motion.matches?3+data[Math.floor(Math.pow(i/62,2)*315)]*.34:5+Math.abs(Math.sin(i*.22)*Math.cos(i*.51))*42
  meter.fillStyle=i<24?'#ff3e67':'#82cfff'
  meter.fillRect(i*8,48-h/2,4,h)
 }
 $('#lab').style.setProperty('--bass',motion.matches?0:power.toFixed(2))
}
window.meterPaint(0,0)
function preview(){$('#review pre').textContent=brief()}
form.addEventListener('input',preview)
$('#review').ontoggle=preview
document.addEventListener('translated',preview)
photos.forEach((img,i)=>{
 const b=document.createElement('button')
 b.innerHTML='<img alt="" src="'+img.getAttribute('src')+'">'
 b.setAttribute('aria-label',String(i+1))
 b.onclick=()=>displayPhoto(i)
 $('#strip').append(b)
})
const revealText=new IntersectionObserver(entries=>{
 for(const item of entries)if(item.isIntersecting){
  revealText.unobserve(item.target)
  if(!motion.matches)item.target.querySelectorAll('i').forEach((letter,i)=>letter.animate(
   [{opacity:0,transform:'translateY(.55em) rotateX(-45deg)'},{opacity:1,transform:'none'}],
   {duration:540,delay:i*38,fill:'backwards',easing:'cubic-bezier(.15,.7,.25,1)'}))
 }
})
function lettering(){
 for(const title of document.querySelectorAll('.intro .tag,h2')){
  const target=title.querySelector('.tr')||title
  const txt=target.dataset.original&&!target.classList.contains('tr')?target.dataset.original:target.textContent.replace(/\.$/,'')
  target.dataset.original=txt
  const dot=target.querySelector('span:not(.tr)')
  target.replaceChildren()
  target.setAttribute('aria-label',txt)
  for(const char of txt){
   const el=document.createElement('i');el.textContent=char===' '?'\u00a0':char
   el.setAttribute('aria-hidden','true');target.append(el)
  }
  if(dot)target.append(dot)
  revealText.observe(target)
 }
}
lettering()
document.addEventListener('translated',lettering)
if(!motion.matches&&!navigator.connection?.saveData)import('./flight.js').then(m=>{
 flight=m.createFlight($('#rays'));request()
}).catch(()=>{$('#rays').hidden=true})
// Ease discrete mouse-wheel steps. Trackpads and touch keep their native momentum.
let destination=0,glide=0,stamp=0
function stopGlide(){cancelAnimationFrame(glide);glide=0}
function advance(now){
 const remaining=destination-scrollY
 const step=1-Math.exp(-Math.min(64,now-stamp)/84)
 stamp=now
 if(Math.abs(remaining)<2){scrollTo({top:destination,behavior:'instant'});glide=0;return}
 scrollBy({top:Math.sign(remaining)*Math.max(1,Math.abs(remaining)*step),behavior:'instant'})
 glide=requestAnimationFrame(advance)
}
addEventListener('wheel',e=>{
 if(!e.cancelable||motion.matches||e.ctrlKey||e.shiftKey||e.metaKey||e.deltaX||gallery.open||e.target.closest('textarea,input,#jump,.photos')||(!e.deltaMode&&Math.abs(e.deltaY)<85))return stopGlide()
 const delta=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?innerHeight:1)
 e.preventDefault()
 if(!glide||delta*(destination-scrollY)<0)destination=scrollY
 destination=Math.min(Math.max(0,destination+delta),document.documentElement.scrollHeight-innerHeight)
 if(!glide){stamp=performance.now();glide=requestAnimationFrame(advance)}
},{passive:false})
for(const event of ['pointerdown','keydown','touchstart','resize','hashchange'])addEventListener(event,stopGlide,{passive:true})

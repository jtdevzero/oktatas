const opening=$('#opening')
function enter(){opening.classList.add('done')}
$('.halo').decode().then(enter,enter)
if(motion.matches||location.hash)enter()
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
  if(title.closest('#booking'))continue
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
if(!lightMode&&!motion.matches&&!navigator.connection?.saveData)import('./flight.js').then(m=>{
 flight=m.createFlight($('#rays'));request()
}).catch(()=>{$('#rays').hidden=true})
const inView=new IntersectionObserver(entries=>{
 for(const item of entries)item.target.classList.toggle('moving',item.isIntersecting)
},{rootMargin:'100px'})
inView.observe($('.contact'))
inView.observe($('.hero'))

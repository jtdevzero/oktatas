const opening=$('#opening')
function enter(){opening.classList.add('done')}
$('.halo').decode().then(enter,enter)
if(motion.matches||location.hash)enter()
setTimeout(enter,1450)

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

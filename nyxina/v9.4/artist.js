const english=()=>document.documentElement.lang==='en'
const tr=(hu,en)=>english()?en:hu
const jump=$('#jump')
function menu(open){
 jump.hidden=!open
 $('#menu').setAttribute('aria-expanded',String(open))
}
$('#menu').onclick=()=>menu(jump.hidden)
document.addEventListener('click',e=>{if(!e.target.closest('#menu'))menu(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!jump.hidden){menu(false);$('#menu').focus()}})
const stopsHU=[
 ['Sopron',16.59,47.68,'IV. Soproni Egyetemi Nap','https://lkk.uni-sopron.hu/content/index/id/6291/m/5513'],
 ['Szolnok',20.18,47.17,'2026.12.19 · Sz_Becca','https://szbecca.com/#gigs'],
 ['Debrecen',21.63,47.53,'HALL · Winter Festival · 2025.12.20','https://halldebrecen.hu/hu/programok/iv-winter-festival-x-bsw-es-a-gang-powered-by-never-say-never'],
 ['Tállya',21.23,48.24,'Máglya · 2025.11.29',$('#mixurl').href]
]
let pin=0
function locate(i){
 pin=i
 const dot=document.querySelector('#points [data-pin="'+i+'"]')
 if(dot){$('#locator').style.left=dot.style.left;$('#locator').style.top=dot.style.top}
 for(const btn of document.querySelectorAll('[data-pin]'))btn.setAttribute('aria-pressed',String(Number(btn.dataset.pin)===i))
 const [city,,,show,link]=stopsHU[i]
 const action=document.createElement('a')
 action.href=link;action.textContent=i===3?'Mixcloud ↗':tr('Program ↗','Listing ↗')
 $('#details').replaceChildren(city+'  /  '+show,document.createElement('br'),action)
}
stopsHU.forEach(([city,lon,lat],i)=>{
 for(const id of ['#pins','#points']){
  const b=document.createElement('button')
  b.dataset.pin=i;b.onclick=()=>locate(i);b.setAttribute('aria-label',city)
  b.textContent=id==='#points'?'0'+(i+1):city
  if(id==='#points'){b.style.left=(lon-15.7)*80/6.4+'%';b.style.top=(48.9-lat)*118/4.2+'%'}
  $(id).append(b)
 }
})
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Budapest'}).format(new Date())
const expired=[...document.querySelectorAll('[data-date]')].filter(a=>a.dataset.date<day)
const past=document.createElement('details')
if(expired.length){
 $('#dates').after(past)
 past.append(document.createElement('summary'),...expired)
}
const allPast=!$('#dates article')
if(allPast)$('[href="nyxina.ics"]').hidden=true
const fields=$('#request').elements
fields.date.min=day
function translate(en){
 document.documentElement.lang=en?'en':'hu'
 $('#lang').textContent=en?'HU':'EN'
 for(const el of document.querySelectorAll('.tr')){
  el.dataset.hu??=el.textContent
  el.textContent=en?el.dataset.en:el.dataset.hu
 }
 for(const [selector,txt] of Object.entries({'#sound':'Toggle electronic beat','.n':'NYXINA home','#back':'Previous record','#forward':'Next record','dialog':'Show photos','.next':'Next photo','.prev':'Previous photo','.close':'Close'})){
  const el=$(selector);el.dataset.hu??=el.getAttribute('aria-label');el.setAttribute('aria-label',en?txt:el.dataset.hu)
 }
 const titles=['Blue lights at the decks','Rebeka in red stage smoke','Behind the mixer','Rebeka on stage','Portrait under a red spotlight','Rebeka and the LED wall']
 photos.forEach((img,i)=>{img.dataset.hu??=img.alt;img.alt=en?titles[i]:img.dataset.hu})
 if(expired.length)past.querySelector('summary').textContent=tr('Korábbi dátumok','Past dates')
 if(allPast)$('#dates').textContent=tr('Az új időpontokért kövesd NYXINA oldalát.','Follow NYXINA for new dates.')
 $('#rider').href='mailto:booking@himusic.hu?subject=NYXINA%20%2F%20Technical%20rider&body='+encodeURIComponent(tr('Helyszín: \nDátum: \nKérem a technikai ridert.','Venue: \nDate: \nPlease send the technical rider.'))
 locate(pin);measure();document.dispatchEvent(new Event('translated'))
}
$('#lang').onclick=()=>{translate(!english());try{localStorage.setItem('nx-lang',document.documentElement.lang)}catch{}}
let pref='hu'
try{pref=localStorage.getItem('nx-lang')||pref}catch{}
translate(pref==='en')
function loadPlayer(mode){
 silence()
 const link=$('#listen').href
 const spotify=mode==='spotify',host=spotify?$('#embed'):$('#setPlayer')
 const clip=mode==='yt2'?'WNVX4TYjj5g':'-ZvqLeiP_qo'
 $('#direct').href='https://youtu.be/'+clip
 const url=spotify?link.replace('/track/','/embed/track/'):mode==='mix'?'https://www.mixcloud.com/widget/iframe/?hide_cover=1&feed='+encodeURIComponent(new URL($('#mixurl').href).pathname):'https://www.youtube-nocookie.com/embed/'+clip
 const iframe=document.createElement('iframe')
 iframe.title=spotify?'Spotify':mode==='mix'?'Mixcloud':'YouTube'
 iframe.allow='autoplay; encrypted-media; fullscreen; picture-in-picture'
 iframe.height=spotify?152:mode==='mix'?180:320
 iframe.allowFullscreen=true;iframe.src=url
 $('#embed').replaceChildren();$('#setPlayer').replaceChildren()
 $('#screen').hidden=mode.startsWith('yt')
 const close=document.createElement('button')
 close.textContent=tr('Lejátszó bezárása ×','Close player ×')
 close.onclick=()=>{host.replaceChildren();$('#screen').hidden=false}
 host.append(iframe,close)
 host.scrollIntoView({block:'nearest'})
}
$('#player').onclick=()=>loadPlayer('spotify')
for(const btn of document.querySelectorAll('[data-play]'))btn.onclick=()=>loadPlayer(btn.dataset.play)
const form=$('#request')
function brief(){
 const vals=['person','reply','venue','date','duration','guests','notes'].map(key=>fields.namedItem(key).value.trim())
 return tr('Kedves H! Music!\n\nAjánlatot szeretnék kérni NYXINA fellépésére.','Hello H! Music,\n\nPlease send a quote for a NYXINA performance.')+'\n\n'+vals.map((v,i)=>[tr('Név','Name'),'Email',tr('Helyszín','Venue'),tr('Dátum','Date'),tr('Szett (perc)','Set (minutes)'),tr('Létszám','Audience'),tr('Részletek','Details')][i]+': '+(v||'—')).join('\n')
}
form.onsubmit=e=>{
 e.preventDefault()
 const subject='NYXINA / '+fields.venue.value.trim()+' / '+fields.date.value
 location.href='mailto:booking@himusic.hu?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(brief())
 $('#feedback').textContent=tr('Ha a levelező nem nyílt meg, másold ki a szöveget.','If your email app did not open, copy the request.')
}
$('#copybrief').onclick=async()=>{
 if(!form.reportValidity())return
 try{await navigator.clipboard.writeText(brief());$('#feedback').textContent=tr('Szöveg másolva.','Request copied.')}
 catch{$('#feedback').textContent=brief()}
}
const observer=new IntersectionObserver(entries=>{
 for(const item of entries)if(item.isIntersecting){item.target.classList.add('in');observer.unobserve(item.target)}
})
for(const el of document.querySelectorAll('.chapter h2,.chapter .wall,.chapter .mix,#archive')){
 el.classList.add('reveal');observer.observe(el)
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('#jump').hidden&&document.activeElement.closest('#jump'))$('#menu').focus()
})

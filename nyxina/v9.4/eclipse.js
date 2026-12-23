// Album art and deck share the same selection, including swipe and keyboard changes.
tracks.forEach((img,i)=>{
 const b=document.createElement('button')
 b.append(img.cloneNode())
 b.setAttribute('aria-label',img.parentElement.textContent.trim())
 b.onclick=()=>vinyl(i)
 $('#shelf').append(b)
})
window.updateShelf=index=>Array.from($('#shelf').children).forEach((el,i)=>{
 el.style.setProperty('--n',i-index)
 el.setAttribute('aria-pressed',String(i===index))
})
updateShelf(chosen)
window.shelfMotion=value=>$('#shelf').style.setProperty('--spread',1-value)
const row=$('.photos')
function slide(sign){
 const limit=row.scrollWidth-row.clientWidth
 const shift=row.firstElementChild.offsetWidth+12
 const next=sign>0&&row.scrollLeft>=limit-2?0:sign<0&&row.scrollLeft<2?limit:row.scrollLeft+sign*shift
 row.scrollTo({left:next,behavior:motion.matches?'instant':'smooth'})
}
$('#gnext').onclick=()=>slide(1)
$('#gprev').onclick=()=>slide(-1)
const bursts=[],surface=$(lightMode?'#depth':'#dust'),ink=surface.getContext('2d')
addEventListener('pointerdown',e=>{
 if(motion.matches||e.target.closest('button,a,input,dialog,summary,textarea')||scrollY>=stops[2])return
 const x=e.clientX/innerWidth,y=e.clientY/innerHeight
 if(bursts.length>3)bursts.shift()
 bursts.push({x,y,t:time})
 request()
},{passive:true})
window.sparks=(now,power,still)=>{
 if(still)return
 for(let j=bursts.length-1;j>=0;j--){
  const {x,y,t}=bursts[j],age=now-t
  if(age>1){bursts.splice(j,1);continue}
  for(let i=0;i<48;i++){
   const angle=i*2.4,r=(1-Math.exp(-age*3))*(35+i*2)*(1+power*.4)
   ink.fillStyle=i%3?'rgba(130,192,255,'+(1-age)+')':'rgba(255,60,101,'+(1-age)+')'
   ink.fillRect(x*surface.width+r*Math.cos(angle),y*surface.height+r*Math.sin(angle)+age*32,2,2)
  }
 }
}

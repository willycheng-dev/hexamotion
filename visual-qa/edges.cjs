const {run,live,snap,save}=require('./kit.cjs');
run(async(b,url)=>{
 const data={};
 async function check(p,key){
 await p.waitForTimeout(460);await snap(p,key);data[key]=await p.evaluate(()=>{
 const get=s=>document.querySelector(s);
 function rect(e){if(!e)return;let {x,y,width:w,height:h}=e.getBoundingClientRect();if(!w)return;let t=document.elementFromPoint(x+w/2,y+h/2);return {x,y,w,h,hit:e.contains(t),target:t?.tagName}}
 return {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,lang:document.documentElement.lang,viewer:rect(get('.viewer')),stage:rect(get('.viewer canvas')),panel:rect(get('.workspace>.right-panel')),control:rect(get('.precision-toggle')),language:rect(get('.station-language')),help:rect(get('.feedback-icon')),toolbar:[...document.querySelectorAll('.viewer .view-toolbar button')].map(e=>[e.innerText,rect(e)]),texts:[...document.querySelectorAll('.command-reading span,.command-reading b,.feedback-reset,.world-cue')].map(e=>[e.innerText,rect(e)]),visual:[...document.querySelectorAll('.studio-dialog,.world-window,.world-cue,.scene-feedback,.mobile-dock')].map(e=>[e.className,rect(e)])}
 });save('edges',data)
 }
 const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 await p.goto(url,{timeout:60000});await p.locator('#launch-preview').waitFor({state:'hidden',timeout:60000});await check(p,'home');
 for(const [route,key] of [['?scene=marine&intro=en&lang=en','demo'],['?scene=marine&lang=en','plain']]){
 await p.goto(url+route,{timeout:60000});await live(p);await check(p,key);const btn=p.locator('.precision-toggle');await btn.tap();await check(p,key+'-open');
 try{await btn.tap({timeout:2300});data[key+'-open'].tap='completed'}catch(e){data[key+'-open'].tap=e.message.replace(/\x1b\[[0-9;]*m/g,'').slice(0,660);await btn.press('Enter')}
 await p.waitForTimeout(300);data[key+'-open'].after=await btn.getAttribute('aria-expanded');save('edges',data)
 }
 for(let [width,height] of [[320,568],[360,760],[361,760],[510,375],[511,375],[568,320],[699,990],[700,990],[844,390],[761,700],[880,701],[881,701]]){
 await p.setViewportSize({width,height});await check(p,'edge-'+width)}
 await p.close()
})

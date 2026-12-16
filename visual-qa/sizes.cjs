const {run,live,snap,state,save}=require('./kit.cjs');
run(async(b,url)=>{
let results={};
for(const touch of [true,false]){
const p=await b.newPage({viewport:touch?{width:390,height:844}:{width:1440,height:900},hasTouch:touch,isMobile:touch});
await p.goto(url+'?scene=marine&intro=en');await live(p);
for(const [width,height] of touch?[[390,844],[320,568],[568,320],[844,390],[768,1024],[1024,650],[1024,651],[1024,768]]:[[1440,900],[760,700],[761,700],[1280,600],[1280,601]]){
let key=width+'x'+height;
await p.setViewportSize({width,height});await p.waitForTimeout(520);results[key]=await state(p);await snap(p,key);
if(touch&&Math.min(width,height)<500){await p.locator('.precision-toggle').click({timeout:4500}).catch(()=>p.locator('.precision-toggle').press('Enter'));await p.waitForTimeout(410);results[key+'-fine']=await state(p);await snap(p,key+'-fine');const btn=p.locator('.precision-toggle');const hit=await btn.evaluate(e=>{let r=e.getBoundingClientRect(), x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return {hit:e.contains(t),center:[x,y],target:t?.tagName}});results[key+'-fine'].toggle=hit;save('sizes',results);if(hit.hit)await btn.click({timeout:4000});else await btn.press('Enter')}
save('sizes',results)
}
await p.close();
}
})


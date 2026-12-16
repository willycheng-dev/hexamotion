const {run,live,snap,state,save}=require('./kit.cjs');
run(async(b,url)=>{
const p=await b.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(15000);
let report={errors:[]};p.on('pageerror',e=>report.errors.push(e.message));
await p.goto(url+'?lang=zh-Hant&scene=marine',{timeout:60000});await live(p);
const ids=await p.locator('.scene-card').evaluateAll(es=>es.map(e=>e.className.match(/photo-([a-z]+)/)[1]));report.ids=ids;
for(const id of ids){
 const card=p.locator('.photo-'+id).first();await card.click();await live(p,id);
 await p.waitForFunction(()=>scrollY<2&&document.querySelector('.world-window').getBoundingClientRect().top>=document.querySelector('.station-topbar').getBoundingClientRect().bottom,null,{timeout:4000});
 const area=p.locator('.world-window');await p.waitForTimeout(520);
 const r=await area.boundingBox(),x=Math.round(r.x+r.width*.57),y=Math.round(r.y+r.height*.57);
 const read=async()=>{let s=await state(p);return {cmd:s.cmd,metrics:await p.locator('.world-data').innerText(),viewport:s['.world-window']}};
 let a=report[id]={initial:await read(),visibleStop:await p.locator('.estop').evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})};
 if(!a.visibleStop)report.errors.push(id+': stop hidden');
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+78,y-65,{steps:7});await p.waitForTimeout(210);a.drag=await read();await snap(p,'scene-'+id);await p.mouse.up();await p.waitForTimeout(320);a.after=await read();
 await p.locator('.feedback-reset').click();await p.waitForTimeout(250);a.reset=await read();save('scenes',report);
}
await p.close();if(report.errors.length||ids.length!==13)process.exitCode=1
})

const {run,live,save,snap}=require('./kit.cjs');
run(async (b,url)=>{
const report={};for(const [name,width,height,touch] of [['desk',1440,900,false],['phone',390,844,true],['wide',844,390,true]]){
 const p=await b.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
 await p.goto(url+'?scene=marine&lang=zh-Hant',{timeout:60000});await live(p);await p.waitForTimeout(2200);
 const world=p.locator('.world-window');await world.press('ArrowUp');await p.waitForTimeout(700);
 report[name]=[];
 for(let i=0;i<2;i++){
 const res=await p.evaluate(()=>new Promise(resolve=>{
 let last,start,intervals=[],positions=new Set(),samples=[],n=0;
 let nodes=['.world-window','.viewer','.scene-feedback'].map(s=>document.querySelector(s)),meter=document.querySelector('.world-data');
 const frame=t=>{
 if(start===undefined)start=t;else intervals.push(+(t-last).toFixed(2));last=t;
 if(n++%6===0){positions.add(nodes.map(e=>{let {x,y,width,height}=e.getBoundingClientRect();return [x,y,width,height]}).flat().join(','));samples.push(meter.textContent)}
 if(t-start<5000)return requestAnimationFrame(frame);
 let a=[...intervals].sort((a,b)=>a-b);resolve({ms:t-start,intervals,p50:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],max:a.at(-1),long:a.filter(v=>v>50).length,positions:[...positions],readouts:new Set(samples).size})
 };requestAnimationFrame(frame)}));
 report[name].push(res);save('motion',report);console.log(name,i,res.p95,res.max,res.positions.length,res.readouts)
 }
 await world.press('Home');await p.close()
}
})

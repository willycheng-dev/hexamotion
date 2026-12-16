// Explicit candidate vs human-approved baseline. No baseline writes.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.HEXAMOTION_PLAYWRIGHT || 'playwright');
const [baseline, run] = process.argv.slice(2);
if (!baseline || !run) throw Error('Usage: node compare.cjs APPROVED_DIR CANDIDATE_DIR');
(async () => {
 const exe=process.env.HEXAMOTION_CHROMIUM || (process.platform==='win32' ? path.join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe') : undefined);
 const b=await chromium.launch({executablePath:exe});
 try {
  const page=await b.newPage();
  const results={};
  for(const id of ['desk','phone','wide']) {
   const file=id+'-start.jpg';
   const src=[baseline,run].map(dir=>'data:image/jpeg;base64,'+fs.readFileSync(path.join(dir,file)).toString('base64'));
   const data=await page.evaluate(async({id,src})=>{
    const imgs=await Promise.all(src.map(async url=>{const img=new Image();img.src=url;await img.decode();return img}));
    const {width:w,height:h}=imgs[0];
    if(w!==imgs[1].width||h!==imgs[1].height)return {sizeMismatch:true};
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const ctx=c.getContext('2d',{willReadFrequently:true});
    const [a,b]=imgs.map(i=>{ctx.drawImage(i,0,0);return ctx.getImageData(0,0,w,h)});
    let tested=0,changed=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const i=4*(w*y+x);
     const test=y<(id==='desk'?110:90)||(id==='phone'&&y>=h-54)||(id==='wide'&&x>=w-53);
     if(test)tested++;
     if(test&&[0,1,2].some(j=>Math.abs(a.data[i+j]-b.data[i+j])>32)){
      changed++;b.data.set([255,79,20,255],i)
     }else b.data[i+3]=test?90:20;
    }
    ctx.putImageData(b,0,0);
    return {tested,changed,ratio:changed/tested,diff:c.toDataURL().split(',')[1]};
   },{id,src});
   if(data.diff&&data.changed&&path.resolve(run)!==path.resolve(baseline))fs.writeFileSync(path.join(run,id+'-nav-diff.png'),Buffer.from(data.diff,'base64'));
   delete data.diff;results[id]=data;
   if(data.sizeMismatch||data.ratio>0.005)process.exitCode=1;
  }
  console.log(JSON.stringify(results,null,2));
 } finally {await b.close()}
})()

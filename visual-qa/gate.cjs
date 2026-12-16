// Geometry + command invariants. CI exit 1 for blockers, 2 for incomplete input.
const fs=require('node:fs'),path=require('node:path');
const out=path.resolve(process.env.QA_OUT||path.join(__dirname,'results'));
const read=n=>JSON.parse(fs.readFileSync(path.join(out,n+'.json'),'utf8'));
const failed=[],warnings=[],checks=[];
function check(key,test,details){checks.push(key);if(!test)failed.push([key,details])}
const zero=v=>v?.length===2&&v.every(x=>x===0);
const scene=read('scenes'),edges=read('edges'),sizes=read('sizes'),free=read('free');
check('Library',new Set(scene.ids).size===13&&!scene.errors.length,scene.errors);
for(const id of scene.ids){
 const s=scene[id];check(id,zero(s.initial.cmd)&&!zero(s.drag.cmd)&&s.after.cmd.join()===s.drag.cmd.join()&&zero(s.reset.cmd),s)
}
for(const id of ['phone','wide','desk']){
 const r=read(id);
 check(id+' paths',!r.errors.length&&['direct','catalog','play','engine','manual',...(id==='desk'?[]:['sheet'])].every(x=>r.actions.includes('done '+x)),r.errors);
 check(id+' hold/reset',!zero(r.drag.cmd)&&r.drag.cmd.join()===r.later.cmd.join()&&zero(r.zero.cmd)&&r.start.scroll[1]===r.release.scroll[1],r.release);
 check(id+' motion',r.motion.geometry.length===1&&r.motion.values>1,r.motion.geometry);
 check(id+' engineering',+r.changed===20&&+r.restored===+r.orig&&r.auto==='true'&&r.sound!==r.soundBefore,[r.orig,r.changed,r.restored,r.auto,r.sound]);
 if(id!=='desk')check(id+' sheet',r.closed&&r.reduced==='none',[r.closed,r.reduced]);
 check(id+' keyboard',+r.key===4&&+r.home===0,[r.key,r.home]);
 check(id+' free',free[id].length===3&&free[id].every(t=>t.before.join()!==t.input.join()),free[id]);
 if(r.motion.max>50)warnings.push([id,'rAF gap > 50 ms, repeat in isolation',r.motion.max]);
}
for(const [name,v] of Object.entries(edges)){
 if(v.language)check('F3 '+name,v.language.x+v.language.w<=v.width+0.5&&v.language.hit,v.language);
 if(name.endsWith('-open'))check('F1 '+name,v.tap==='completed'&&v.after==='false',v.tap);
 const a=v.texts.filter(([t])=>t.includes('%'))[0]?.[1],h=v.texts.find(([t])=>t==='Wave height')?.[1];
 if(a&&h)check('F4 '+name,a.x+a.w<=h.x||a.y+a.h<=h.y||h.y+h.h<=a.y,[a,h]);
 for(const [t,r] of v.toolbar)if(r)check('F5 '+name+' '+t,r.hit&&r.x>=v.viewer.x-1&&r.x+r.w<=v.viewer.x+v.viewer.w+1,r)
}
for(const [name,v] of Object.entries(sizes)){
 if(v.toggle)check('F1 '+name,v.toggle.hit,v.toggle);
 if(v['.viewer'])check('F2 '+name,v['.viewer'][3]>=80,v['.viewer']);
}
const summary={total:checks.length,failed,warnings,manual:['F6 inspect-4.jpg','S1 compare panel motion and pointer','S2 cue legibility','Inspect all scene images, GPU continuity and actual device audio']};
fs.writeFileSync(path.join(out,'gate.json'),JSON.stringify(summary,null,2));
console.log('Checks',checks.length,'Failed',failed.map(x=>x[0]),'Warnings',warnings);if(failed.length)process.exitCode=1;

// Run from a visual-qa directory immediately under the audited project.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),env={...process.env};
const logId=new Date().toISOString().replace(/[:.]/g,'-');
env.QA_OUT=path.resolve(env.QA_OUT||path.join(__dirname,'results',logId));
if(fs.existsSync(env.QA_OUT))throw new Error('Use a new QA_OUT. Existing evidence will not be overwritten.');
env.HEX_DIST=path.resolve(env.HEX_DIST||path.join(root,'dist'));
if(!fs.existsSync(path.join(env.HEX_DIST,'index.html')))throw new Error('Build the Pages dist first');
if(!env.HEXAMOTION_CHROMIUM&&process.platform==='win32'){
 const exe=path.join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe');
 if(fs.existsSync(exe))env.HEXAMOTION_CHROMIUM=exe;
}
delete env.ONLY;
delete env.QA_LIVE;
env.HEXAMOTION_PLAYWRIGHT=env.HEXAMOTION_PLAYWRIGHT||path.dirname(require.resolve('playwright'));
fs.mkdirSync(env.QA_OUT,{recursive:true});
const git=cp.spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'});
console.log('Evidence:',env.QA_OUT);
const results={commit:git.stdout?.trim(),node:process.version,platform:process.platform,mode:env.QA_NATIVE?'default-gpu':'swiftshader',time:logId,steps:{}};
let incomplete=false;
for(const step of ['gesture-layout','lessons','flows','free','scenes','sizes','edges','studio','motion','micro-motion','interactions','previews','interruptions','gallery-layout','keyboard','tablet','gate']){
 const proc=cp.spawnSync(process.execPath,[path.join(__dirname,step+'.cjs')],{env,cwd:root,stdio:'inherit',timeout:900000});
 results.steps[step]=proc.status;
 if(proc.status!==0&&(step!=='gate'||!fs.existsSync(path.join(env.QA_OUT,'gate.json'))))incomplete=true;
 fs.writeFileSync(path.join(env.QA_OUT,'run.json'),JSON.stringify(results,null,2));
}
process.exitCode=incomplete?2:results.steps.gate;

const {run,snap,save}=require('./kit.cjs');
run(async(b,url)=>{
let data={};
for(let [name,width,height,touch] of [['desk',1440,900,false],['phone',390,844,true],['wide',844,390,true]]){
 const p=await b.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});p.setDefaultTimeout(12000);
 await p.goto(url,{timeout:60000});await p.locator('#launch-preview').waitFor({state:'hidden',timeout:60000});await p.locator('.gesture-disc').waitFor();await p.waitForTimeout(1900);
 let d=data[name]=[];
 const read=()=>p.locator('.axis-digits').allInnerTexts();
 const fire=async loc=>touch?loc.tap():loc.click();
 await snap(p,name+'-free');
 for(let i=0;i<3;i++){
 await fire(p.locator('.drive-tabs button').nth(i));await p.waitForTimeout(340);
 const r=await p.locator('.gesture-disc').boundingBox(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);
 let z={before:await read()};d.push(z);
 if(touch){const c=await p.context().newCDPSession(p);
 const action=(type,j)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:j==null?[]:[{id:0,x:x+6*j,y:y-4*j}]});await action('touchStart',0);for(let j=1;j<=5;j++)await action('touchMove',j);await action('touchEnd');await c.detach()}
 else{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+30,y-20,{steps:6});await p.mouse.up()}
 await p.waitForTimeout(2400);z.input=await read();await snap(p,name+'-dial'+i);
 await fire(p.locator('.disc-caption button'));await p.waitForTimeout(1900);z.reset=await read();save('free',data)
 }
 if(!touch){for(let i of [3,4]){let btn=p.locator('.view-toolbar button').nth(i);await btn.click();await p.waitForTimeout(2200);await snap(p,'inspect-'+i);await btn.click();await p.waitForTimeout(850)}}
 await p.close()
}
})


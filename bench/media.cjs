const {chromium}=require('playwright'),fs=require('fs');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.UNSHEET_CHROME_PATH});
 try{
 const p=await b.newPage();
 await p.goto('http://127.0.0.1:8764/empty.html');
 const tasks=[];
 for(const id of ['sales','formula','excel','complex','advanced','tiers','stock','excel-filter','freight']){
 const file=process.argv[2]+'/'+(['freight','excel-filter'].includes(id)?'tests/browser/fixtures/'+id:'docs/media/'+id+'-recording')+'.mp4';
 const result=await p.evaluate(async data=>{
 const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],{type:'video/mp4'}));
 const v=document.createElement('video');v.src=url;await new Promise(r=>v.onloadedmetadata=r);
 const {sampleFrames}=await import('/stage/web/frames.js');
 return {duration:v.duration,frames:await sampleFrames(url,null,{fast:true})}
 },fs.readFileSync(file).toString('base64'));
 tasks.push({id,...result})
 }
 fs.writeFileSync('media.json',JSON.stringify(tasks));
 await p.evaluate(tasks=>{document.body.style='margin:0;display:grid;grid-template-columns:repeat(3,400px)';for(const t of tasks)for(const [i,f] of t.frames.entries()){
 let div=document.createElement('div');div.textContent=t.id+' '+i;let img=new Image();img.src='data:image/jpeg;base64,'+f.image;img.width=398;div.append(img);document.body.append(div)}},tasks);
 await p.screenshot({path:'sheet.png',fullPage:true})
 }finally{await b.close()}
})()

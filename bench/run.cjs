const fs=require('fs'),{chromium}=require('playwright'),{execFileSync}=require('child_process');
const engine=process.argv[2],port=8764;
(async()=>{
const b=await chromium.launch({executablePath:process.env.UNSHEET_CHROME_PATH});
try{
 const session=await b.newBrowserCDPSession(),p=await b.newPage();
 let peak=0,files={};
 async function mem(){
 const ids=(await session.send('SystemInfo.getProcessInfo')).processInfo.map(x=>x.id);
 const rss=execFileSync('ps',['-o','rss=','-p',ids.join(',')],{encoding:'utf8'}).trim().split(/\s+/).reduce((a,x)=>a+Number(x),0);
 peak=Math.max(peak,rss);return rss
 }
 const base=await mem();
 await b.contexts()[0].route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:'+port+'/')?r.continue():r.abort());
 p.on('pageerror',e=>console.error(String(e).slice(0,300)));
 p.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,250))});
 await p.goto('http://127.0.0.1:'+port+'/empty.html');
 await p.evaluate(async engine=>{
 const nm=location.origin+'/node_modules/';
 if(engine==='tess'){
 const script=document.createElement('script');script.src=nm+'tesseract.js/dist/tesseract.min.js';
 await new Promise(r=>{script.onload=r;document.head.append(script)});
 const worker=await Tesseract.createWorker('eng',1,{workerBlobURL:false,workerPath:nm+'tesseract.js/dist/worker.min.js',corePath:nm+'tesseract.js-core',langPath:nm+'@tesseract.js-data/eng/4.0.0_best_int',cacheMethod:'none'});
 await worker.setParameters({tessedit_pageseg_mode:'11'});
 window.read=async({image,zoom})=>{
 const img=new Image();img.src='data:image/jpeg;base64,'+image;await img.decode();
 const c=document.createElement('canvas'),s=zoom?1.5:1;
 c.width=img.width*s;c.height=img.height*s;c.getContext('2d').drawImage(img,0,0,c.width,c.height);
 const {data}=await worker.recognize(c,{}, {blocks:true});
 return {w:c.width,h:c.height,raw:(data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.map(l=>({text:l.text.trim(),bbox:l.bbox,confidence:l.confidence/100,words:l.words.map(({text,bbox,confidence})=>({text,bbox,confidence}))}))))};
 };
 }else{
 const worker=new Worker('/bench/ocr.js',{type:'module'});
 window.read=data=>new Promise((resolve,reject)=>{
 worker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data);
 worker.onerror=e=>reject(Error(e.message));worker.postMessage(data)});
 await read({init:engine});
 }
 },engine);
 const tasks=JSON.parse(fs.readFileSync('tasks.json'));
 if(fs.existsSync('media.json'))tasks.unshift(...JSON.parse(fs.readFileSync('media.json')));
 const dir='raw-'+engine;fs.mkdirSync(dir,{recursive:true});
 if(process.argv.includes('--score')){
 await require('./score.js')(p,engine,dir,fs,mem);
 fs.writeFileSync(engine+(process.argv.includes('--fixed')?'-fixed':'')+'-peak.json',JSON.stringify({base,peak,version:b.version()}));return
 }
 for(const task of tasks){if(process.argv.includes('--media') && typeof task.id==='number')continue;
 for(const [i,f] of task.frames.entries()){
 const id=task.id+'-'+i;
 const file=dir+'/'+id+'.json';
 if(fs.existsSync(file))continue;
 const t=Date.now(),result=await p.evaluate(f=>read(f),f);
 result.ms=Date.now()-t;fs.writeFileSync(file,JSON.stringify(result));
 if(!i)console.log(id,result.ms,JSON.stringify(result.raw).slice(0,130));
 }
 await mem();fs.writeFileSync(dir+'/memory.json',JSON.stringify({base,peak,version:b.version()}))
 }
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

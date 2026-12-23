const adapt=require('./adapter.cjs'),truth=require('./truth.cjs'),assert=require('assert/strict');
async function score(p,engine,dir,fs,mem){
 const fixed=process.argv.includes('--fixed');
 const mode=fixed?'fixed':'first';
 const manifest=JSON.parse(fs.readFileSync('manifest.json'));
 const tasks=JSON.parse(fs.readFileSync('tasks.json'));
 const media=JSON.parse(fs.readFileSync('media.json')).map(t=>truth(t,process.argv[3]));
 await p.evaluate(async files=>{
 const {loadPyodide}=await import('/node_modules/pyodide/pyodide.mjs');
 const py=window.py=await loadPyodide({indexURL:location.origin+'/node_modules/pyodide/'});
 py.FS.mkdirTree('/app/unsheet');
 for(const file of files)if(file.endsWith('.py'))py.FS.writeFile('/app/'+file,await (await fetch('/stage/'+file)).text());
 py.runPython('import sys;sys.path.insert(0,"/app")');
 py.runPython(await (await fetch('/bench/bridge.py')).text());
 window.invoke=x=>JSON.parse(py.globals.get('review')(JSON.stringify(x)));
 },Object.keys(manifest.files));
 const results=[];
 for(const task of [...media,...tasks]){
 const id=task.id;
 const times=[],calls=[];
 async function review(frames,prefix,prior){
 const cache={};
 async function add(key){
 const index=parseInt(key),zoom=key.endsWith('z');
 const path=dir+'/'+id+'-'+prefix+key+'.json';
 if(!fs.existsSync(path)){
 if(!zoom&&!prefix)throw Error('Missing '+path);
 const start=Date.now();
 const out=await p.evaluate(arg=>read(arg),{...frames[index],zoom});
 out.ms=Date.now()-start;fs.writeFileSync(path,JSON.stringify(out))
 }
 const raw=JSON.parse(fs.readFileSync(path));
 let start=performance.now();
 let alternate=[];
 if(fixed&&!zoom&&adapt(raw,false).some(adapt.ambiguous)){
 const file=dir+'/'+id+'-'+prefix+key+'z.json';
 if(!fs.existsSync(file)){
 const t=Date.now();
 const extra=await p.evaluate(arg=>read(arg),{...frames[index],zoom:true});
 extra.ms=Date.now()-t;fs.writeFileSync(file,JSON.stringify(extra));
 }
 const extra=JSON.parse(fs.readFileSync(file));
 alternate=adapt(extra,false);
 calls.push(prefix+key+'z');
 raw.ms+=extra.ms;start=performance.now();
 }
 cache[key]=adapt(raw,fixed,alternate);
 const ms=raw.ms+performance.now()-start;
 if(zoom)times[index]+=ms;else times.push(ms);
 calls.push(prefix+key)
 }
 for(let i=0;i<frames.length;i++)await add(String(i));
 for(let i=0;i<=frames.length;i++){
 const r=await p.evaluate(x=>invoke(x),{frames,prior,cache,duration:task.duration,csv:task.csv,source:task.source});
 if(!r.miss)return r;
 assert(/^[0-9]+z$/.test(r.miss)&&!cache[r.miss]);await add(r.miss)
 }
 throw Error('Retry cap exceeded')
 }
 let r=await review(task.frames,'');
 const initial=r.readings;
 if(r.gap_times?.length){
 const frames=await p.evaluate(async({times,data})=>{
 const {sampleFrames}=await import('/stage/web/frames.js');
 const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'video/mp4'}));
 try{const out=[];for(const t of times)out.push(...await sampleFrames(url,t,{fast:true}));return out}finally{URL.revokeObjectURL(url)}
 },{times:r.gap_times,data:fs.readFileSync(process.argv[3]+'/docs/media/'+id+'-recording.mp4','base64')});
 r=await review(frames,'g',initial)
 }
 const expected=task.expected||await p.evaluate(s=>JSON.parse(py.runPython('lambda s: json.dumps(intake.parse(s.encode(),"expected.csv"))')(s)),task.expectedCSV);
 const equal=require('util').isDeepStrictEqual;
 const errors=[];
 const labels=task.labels||task.screens;
 labels.forEach((label,i)=>{
 if(!label)return;
 if(task.labels){
 const o=initial[i];
 if([o.heading,...(id==='sales'?[o.subtitle]:o.controls.split('\n'))].join('|')!==label)errors.push(i)
 }else if(!initial.some(o=>Math.floor(o.time/2)===i&&['heading','controls','subtitle'].every(k=>o[k]===label[k])))errors.push(i)
 });
 const record={id,times,calls,errors,screens:labels.filter(Boolean).length,match:equal(expected,r.output),draft:!!r.workflow,readings:r.readings,steps:r.workflow?.steps,warnings:r.ambiguities,output:r.output};
 results.push(record);
 if(task.csv)console.log(id,record.match,record.draft,errors,record.warnings.slice(0,1));
 if(results.length%10===1)await mem()
 }
 fs.writeFileSync(engine+'-'+mode+'.json',JSON.stringify(results));
}
module.exports=score

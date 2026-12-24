import {sampleFrames} from './engine/web/frames.js';
import {stage,review} from './pipeline.mjs';

const $ = selector=>document.querySelector(selector);
const clips = [...document.querySelectorAll('[data-clip]')];
const video = $('video'), status = $('#status');
let job;

function stop() {
  job?.controller.abort();
  if (job?.url) URL.revokeObjectURL(job.url);
  job?.workers.forEach(w=>w.terminate());
  job = null;
  busy(false);
  $('#run').disabled = true;
}
function busy(active) {
  $('#cancel').hidden = !active;
  $('#read').hidden = active;
  for (const button of clips) button.disabled = active;
}
function clear() {
  stop();
  $('#steps').replaceChildren();
  $('#output').replaceChildren();
  $('#warning').textContent = '';
}
for (const button of clips) button.onclick = ()=>{
  clear();
  for (const clip of clips) clip.setAttribute('aria-pressed',String(clip===button));
  video.src = 'samples/'+button.dataset.clip+'.mp4';
  status.textContent = 'Ready to read.';
};
$('#cancel').onclick = ()=>{ clear(); status.textContent = 'Cancelled. You can start again.'; };

function worker(session,path) {
  const instance = new Worker(path,{type:'module'});
  session.workers.push(instance);
  return (name,data,ms)=>stage(session.controller.signal,name,()=>new Promise((resolve,reject)=>{
    instance.onmessage = ({data})=>data.error ? reject(Error(name+' failed. '+data.error)) : resolve(data);
    instance.onerror = event=>reject(Error(name+' failed. '+(event.message || 'Cannot load worker.')));
    instance.postMessage(data);
  }),ms);
}
function fail(session,error) {
  if (session!==job) return;
  stop();
  status.textContent = error.message || 'Reading failed. Please try again.';
}
function add(parent,tag,value) {
  const element = document.createElement(tag);
  element.textContent = value;
  parent.append(element);
  return element;
}
function describe(s) {
  switch(s.operation) {
    case 'filter': return 'Keep rows where '+s.column+' '+s.operator+' '+s.value;
    case 'calculate': return 'Calculate '+s.column+' = '+s.expression.replace(/col\("([^"]+)"\)/g,'$1');
    case 'conditional': return 'Set '+s.column+' to '+s.then+' if '+s.source+' '+s.operator.replaceAll('_',' ')+' '+s.value+', otherwise '+s.else;
    case 'group_by': return 'Group by '+s.columns.join(', ')+' · '+s.aggregations.map(a=>a.function+' of '+a.column).join(', ');
    case 'sort': return 'Sort by '+s.columns.join(', ')+(s.descending?' ↓':' ↑');
    default: return JSON.stringify(s);
  }
}
$('#read').onclick = async ()=>{
  clear();
  const session = job = {controller:new AbortController(),workers:[]};
  const {signal} = session.controller;
  busy(true);
  try {
    status.textContent = 'Loading PaddleOCR and the spreadsheet engine…';
    const ocr = worker(session,'ocr.worker.js');
    const python = session.python = worker(session,'reader.worker.js');
    const [,,csv] = await Promise.all([
      ocr('PaddleOCR startup',{init:true},120000),
      python('Python startup',{init:true},120000),
      stage(signal,'Spreadsheet download',async()=>{
        const response = await fetch('samples/formula.csv',{signal});
        if (!response.ok) throw Error('Cannot load the sample spreadsheet.');
        return response.text();
      })
    ]);
    await python('Reading spreadsheet',{csv});
    status.textContent = 'Sampling video frames…';
    const blob = await stage(signal,'Recording download',async()=>{
      const response = await fetch(video.src,{signal});
      if (!response.ok) throw Error('Cannot load the recording.');
      return response.blob();
    });
    const source = session.url = URL.createObjectURL(blob);
    const sample = time=>stage(signal,'Video decoding',()=>sampleFrames(source,time,{fast:true}),45000);
    const duration = await stage(signal,'Video metadata',()=>new Promise((resolve,reject)=>{
      const probe = document.createElement('video');
      probe.onloadedmetadata = ()=>resolve(probe.duration);
      probe.onerror = ()=>reject(Error('Cannot decode this recording. Try an H.264 MP4.'));
      probe.src = source;
    }));
    const frames = await sample(null);
    if (!Number.isFinite(duration)) throw Error('Cannot determine video duration.');
    async function analyze(batch,prior) {
      return review(batch,(frame,i,zoom)=>{
        signal.throwIfAborted();
        status.textContent = (zoom?'Enlarging':prior?'Checking gap at':'Reading')+' frame '+(i+1)+' of '+batch.length+' · '+frame.time.toFixed(1)+'s';
        return ocr('Frame recognition',{image:frame.image,zoom});
      },cache=>python('Interpreting steps',{cache,frames:batch,duration,prior}));
    }
    let result = await analyze(frames);
    if (result.gaps?.length) {
      const extra = [];
      for (const time of result.gaps) extra.push(...await sample(time));
      result = await analyze(extra,result.readings);
    }
    signal.throwIfAborted();
    session.workers[0].terminate();
    URL.revokeObjectURL(session.url);
    session.url = null;
    for (const step of result.steps) add($('#steps'),'li',describe(step));
    $('#warning').textContent = result.warnings.join(' ');
    const count = result.steps.length;
    status.textContent = count ? 'Read '+result.readings.length+' frames · '+count+' steps ready.' : 'No runnable workflow found. Check the recording.';
    busy(false);
    $('#run').disabled = !count;
    if (!count) stop();
  } catch (error) { fail(session,error); }
};

$('#run').onclick = async ()=>{
  const session = job;
  busy(true);
  $('#run').disabled = true;
  status.textContent = 'Running workflow…';
  try {
    const {columns,rows} = await session.python('Running workflow',{run:true});
    const table = document.createElement('table');
    const header = table.createTHead().insertRow();
    for (const column of columns) add(header,'th',column);
    const body = table.createTBody();
    for (const row of rows) {
      const tr = body.insertRow();
      for (const cell of row) add(tr,'td',cell);
    }
    $('#output').replaceChildren(table);
    status.textContent = 'Complete · '+rows.length+' output rows.';
    stop();
  } catch (error) { fail(session,error); }
};

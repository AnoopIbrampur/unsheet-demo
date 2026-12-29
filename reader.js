import {sampleFrames} from './engine/web/frames.js';
import {stage,review} from './pipeline.mjs';

const $ = selector=>document.querySelector(selector);
const clips = [...document.querySelectorAll('[data-clip]')];
const video = $('video'), status = $('#status');
let job, selected='variance', upload, download;
const own = ()=>selected==='own';
const supported = /Chrome\//.test(navigator.userAgent) && !/Mobile|Android|Edg\//.test(navigator.userAgent)
  && window.Worker && window.OffscreenCanvas && window.WebAssembly;
$('#unsupported').hidden = !!supported;

function busy(active) {
  $('#cancel').hidden = !active;
  $('#read').hidden = active;
  for (const control of document.querySelectorAll('[data-clip],input,textarea,select,#rebuild,.cutoff button')) control.disabled = active;
  $('#read').disabled = !supported || (own() && !(upload && $('#sheet').files.length));
  $('#run').disabled = active || !job?.runnable;
  $('#rerun').disabled = active || !job?.runnable || !$('#next').files.length;
}
function invalidate() {
  if (download) URL.revokeObjectURL(download);
  download = null;
  $('#download').removeAttribute('href');
  $('#results').hidden = true;
  $('#output').replaceChildren();
  $('#next').value = '';
  $('#runMessage').textContent = '';
  $('#question').replaceChildren();
}
function stop() {
  video.pause();
  if (job) {
    clearInterval(job.timer);
    job.controller.abort();
    if (job.url) URL.revokeObjectURL(job.url);
    job.workers.forEach(w=>w.terminate());
    job.frames.forEach(f=>URL.revokeObjectURL(f.url));
    job = null;
  }
  busy(false);
}
function clear() {
  stop();
  invalidate();
  for (const id of ['steps','strip','warning','clock','raw']) $('#'+id).replaceChildren();
  $('#status').className = '';
  $('#empty').hidden = false;
  $('#reviewTitle').textContent = 'Workflow';
  $('#transcript').hidden = $('#progress').hidden = $('#rebuild').hidden = true;
}
function choose(value) {
  clear();
  selected = value;
  for (const clip of clips) clip.setAttribute('aria-pressed',String(clip.dataset.clip===selected));
  $('#files').hidden = !own();
  const file = $('#movie').files[0];
  if (upload) URL.revokeObjectURL(upload);
  upload = own() && file ? URL.createObjectURL(file) : null;
  if (own() && !upload) { video.removeAttribute('src'); video.load(); }
  else video.src = upload || 'samples/'+selected+'.mp4';
  $('#name').textContent = own()?file?.name || 'Your recording':clips.find(c=>c.dataset.clip===selected).textContent;
  $('#info').textContent = own()?$('#sheet').files[0]?.name || 'Choose a spreadsheet':'8 rows · CSV';
  busy(false);
  status.textContent = $('#read').disabled?'Choose both files to start.':'Ready to read.';
  if (!supported) status.textContent = 'Open in desktop Chrome to read a recording.';
}
for (const button of clips) button.onclick = ()=>choose(button.dataset.clip);
$('#movie').onchange = $('#sheet').onchange = ()=>choose('own');
$('#cancel').onclick = ()=>{ clear(); status.textContent = 'Cancelled. You can start again.'; };
choose(selected);
function worker(session,path) {
  const instance = new Worker(path,{type:'module'});
  session.workers.push(instance);
  return (name,data,ms)=>stage(session.controller.signal,name,()=>new Promise((resolve,reject)=>{
    instance.onmessage = ({data})=>data.error ? reject(Error(name+' failed. '+data.error)) : resolve(data);
    instance.onerror = event=>reject(Error(name+' failed. '+(event.message || 'Cannot load worker.')));
    instance.postMessage(data);
  }),ms);
}
function add(parent,tag,value) {
  const element = document.createElement(tag);
  element.textContent = value;
  parent.append(element);
  return element;
}
function describe(s) {
  switch(s.operation) {
    case 'drop_duplicates': return 'Keep first row per '+s.columns.join(', ');
    case 'filter': return 'Keep rows where '+s.column+' '+s.operator.replaceAll('_',' ')+' '+s.value;
    case 'calculate': return 'Calculate '+s.column+' = '+s.expression.replace(/col\("([^"]+)"\)/g,'$1');
    case 'conditional': return 'Set '+s.column+' to '+s.then+' if '+s.source+' '+s.operator.replaceAll('_',' ')+' '+s.value+', otherwise '+s.else;
    case 'group_by': return 'Group by '+s.columns.join(', ')+' · '+s.aggregations.map(a=>a.function+' of '+a.column).join(', ');
    case 'sort': return 'Sort by '+s.columns.join(', ')+(s.descending?' ↓':' ↑');
    default: return JSON.stringify(s);
  }
}
const comparisons = [['greater_than_or_equal','at least'],['greater_than','more than'],
  ['less_than_or_equal','at most'],['less_than','less than']];
function between(gap) {
  const [low,high] = [gap.hidden,gap.kept].sort((a,b)=>a-b);
  return low+' and '+high;
}
// The recording proves an interval. Only the person who made it knows the cutoff.
function askCutoff(parent,gap,done) {
  const form = add(parent,'form','');
  form.className = 'cutoff';
  add(form,'strong','What was the '+gap.column+' cutoff?');
  add(form,'p','The recording kept '+gap.kept+' and hid '+gap.hidden+'. The rule itself was never on screen.');
  const row = add(form,'div','');
  const pick = add(row,'select','');
  pick.setAttribute('aria-label','Comparison');
  for (const [value,label] of comparisons) {
    if (value.startsWith('greater')!==(gap.keeps==='high')) continue;
    add(pick,'option',label).value = value;
  }
  const input = add(row,'input','');
  input.type = 'number';
  input.step = 'any';
  input.required = true;
  input.setAttribute('aria-label',gap.column+' cutoff');
  add(row,'button','Confirm').type = 'submit';
  for (const s of gap.suggestions || []) {
    const button = add(row,'button',comparisons.find(([v])=>v===s.operator)[1]+' '+s.value);
    button.type = 'button';
    button.className = 'suggestion';
    button.onclick = ()=>{ pick.value = s.operator; input.value = s.value; form.requestSubmit(); };
  }
  const problem = add(form,'p','');
  problem.setAttribute('role','alert');
  form.onsubmit = async event=>{
    event.preventDefault();
    const session = job;
    problem.textContent = '';
    busy(true);
    try {
      const answer = {step:gap.step,operator:pick.value,value:Number(input.value)};
      const update = await session.python('Checking cutoff',{cutoff:answer});
      if (session!==job) return;
      session.steps = update.steps;
      session.cutoffs = update.cutoffs;
      relabel(session);
      busy(false);
      await done?.();
    } catch(error) {
      if (session!==job) return;
      busy(false);
      problem.textContent = error.message.replace(/^.*?failed\. (\w+: )?/,'');
      input.focus();
    }
  };
  return form;
}
function label(session,index) {
  const step = session.steps[index], gap = session.cutoffs.find(g=>g.step===index);
  return (index+1)+'. '+(gap?'Keep rows where '+gap.column+' is '+(gap.keeps==='high'?'above':'below')+' a cutoff between '+between(gap)+' (not shown)':describe(step));
}
function relabel(session) {
  for (const item of document.querySelectorAll('[data-step]')) item.textContent = label(session,Number(item.dataset.step));
  $('#steps .open')?.remove();
  if (session.cutoffs.length) {
    const item = add($('#steps'),'li','');
    item.className = 'open';
    askCutoff(item,session.cutoffs[0]);
  }
}
function reportError(session,error) {
  if (session!==job) return;
  if (/timed out/.test(error.message)) clear();
  busy(false);
  status.className = 'error';
  status.textContent = error.message || 'Reading failed. Try again.';
  if (!$('#results').hidden) $('#runMessage').textContent = status.textContent;
}
async function spreadsheet(file) {
  if (!file) {
    const response = await fetch('samples/'+selected+'.csv',{signal:job.controller.signal});
    if (!response.ok) throw Error('Cannot load the sample spreadsheet.');
    return {file:'sample.csv',bytes:await response.arrayBuffer()};
  }
  if (!/\.(xlsx|csv)$/i.test(file.name)) throw Error('Choose a CSV or XLSX spreadsheet.');
  if (!file.size || file.size>20*1024*1024) throw Error('Choose a nonempty spreadsheet up to 20 MiB.');
  return {file:file.name,bytes:await file.arrayBuffer()};
}

function frameButton(parent,frame) {
  const button = add(parent,'button','');
  const image = add(button,'img','');
  image.alt = '';
  image.src = frame.url;
  add(button,'span',frame.time.toFixed(1)+'s');
  button.setAttribute('aria-label','Inspect frame at '+frame.time.toFixed(2)+' seconds');
  button.onclick = ()=>{ video.pause(); video.currentTime = frame.time; inspect(frame); $('#transcript').open = true; };
  return button;
}
function inspect(frame) {
  for (const f of job.frames.values()) f.button.setAttribute('aria-pressed',String(frame===f));
  $('#raw').textContent = frame.text;
}
function showFrame(frame,lines,zoom) {
  const text = lines.map(l=>l.text).join('\n') || 'No text recognized.';
  let item = job.frames.get(frame.time);
  if (zoom) item.text += '\n\nEnlarged reading\n'+text;
  else {
    const bytes = Uint8Array.from(atob(frame.image),c=>c.charCodeAt(0));
    item = {time:frame.time,text,url:URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}))};
    job.frames.set(frame.time,item);
    item.button = frameButton($('#strip'),item);
    $('#strip').scrollLeft = $('#strip').scrollWidth;
  }
  $('#transcript').hidden = false;
  inspect(item);
}
function editor(parent,reading,session) {
  const details = add(parent,'details','');
  add(details,'summary','Edit reading');
  for (const [key,title] of [['heading','Action'],['subtitle','Context'],['controls','Controls and formula']]) {
    const label = add(details,'label',title);
    const input = add(label,key==='controls'?'textarea':'input','');
    input.value = reading[key] || '';
    input.oninput = ()=>{
      reading[key] = input.value;
      $('#steps .choices')?.remove();
      $('#steps .open')?.remove();
      session.runnable = false;
      invalidate();
      $('#run').disabled = true;
      $('#rebuild').hidden = false;
      status.textContent = 'Reading changed. Rebuild to check the new steps.';
      $('#warning').textContent = 'Steps are out of date. Rebuild after editing.';
    };
  }
}
function present(session,result) {
  const {readings,observations,steps,warnings} = result;
  session.readings = readings;
  session.steps = steps;
  session.cutoffs = result.cutoffs || [];
  session.runnable = steps.length>0;
  $('#steps').replaceChildren();
  $('#empty').hidden = true;
  $('#rebuild').hidden = true;
  $('#warning').textContent = warnings.join(' ');
  $('#reviewTitle').textContent = steps.length?'Review '+steps.length+' steps':'Check readings';
  let index=0;
  if (result.choices?.length) {
    const list = add($('#steps'),'li','');
    list.className = 'choices';
    add(list,'strong','Which rule did you use?');
    result.choices.forEach((option,choice)=>{
      const button = add(list,'button',option.map(describe).join(' → '));
      button.type='button';
      button.onclick=async()=>{
        busy(true);
        list.querySelectorAll('button').forEach(b=>b.disabled=true);
        try {
          const draft = await session.python('Checking choice',{choice});
          if (session===job) present(session,draft);
        } catch(error) { reportError(session,error); }
      };
    });
  }
  for (const reading of readings) {
    const row = add($('#steps'),'li','');
    const frame = session.frames.get(reading.time);
    if (frame) frameButton(row,frame).className = 'jump';
    const body = add(row,'div','');
    const obs = observations.find(o=>o.timestamp_end===reading.time);
    const flagged = warnings.some(w=>w.startsWith(reading.time.toFixed(1)+'s'));
    if (steps.length && obs && 'rows_after' in obs) {
      const count = obs.step_count;
      for (let i=0; i<count && index<steps.length; i++) add(body,'strong',label(session,index)).dataset.step = index++;
    } else add(body,'strong',reading.heading || 'No readable action');
    if (flagged || (obs && !obs.proposed_operation) || /check|confirm|review/i.test(reading.subtitle)) add(body,'small','Check this frame').className='uncertain';
    const source = obs?.evidence || [reading.subtitle,reading.controls].filter(Boolean).join('\n');
    if (source) add(add(body,'div',''),'mark',source).parentElement.className='evidence';
    editor(body,reading,session);
  }
  if (index!==steps.length) {
    session.runnable = false;
    $('#warning').textContent = 'Could not link all steps to their source frames. Review the readings.';
  }
  relabel(session);
  status.className='';
  status.textContent = result.choices?.length?'Choose a rule to continue.':session.runnable?'Read '+readings.length+' frames · '+steps.length+' steps ready.':
    result.hint || (readings.some(r=>r.heading || r.controls)?'Unsupported or incomplete step. Check the flagged frames and edit the readings.':
    'No supported rule explains this recording. It may use a step Unsheet cannot read yet, or the text may be too small.');
  busy(false);
}

$('#read').onclick = async ()=>{
  clear();
  const session = job = {controller:new AbortController(),workers:[],frames:new Map()};
  const {signal} = session.controller;
  busy(true);
  const start = performance.now();
  const tick = ()=>$('#clock').textContent = ((performance.now()-start)/1000).toFixed(1)+'s elapsed';
  tick();
  session.timer = setInterval(tick,200);
  try {
    status.textContent = 'Loading PaddleOCR and the spreadsheet engine…';
    const ocr = worker(session,'ocr.worker.js');
    const python = session.python = worker(session,'reader.worker.js');
    const blob = own() ? $('#movie').files[0] : await stage(signal,'Recording download',async()=>{
      const response = await fetch(video.src,{signal});
      if (!response.ok) throw Error('Cannot load the recording.');
      return response.blob();
    });
    const source = session.url = URL.createObjectURL(blob);
    const sample = time=>stage(signal,'Video decoding',()=>sampleFrames(source,time,{fast:true}),45000);
    const [,,info,frames,duration] = await Promise.all([
      ocr('PaddleOCR startup',{init:true},120000),
      python('Python startup',{init:true},120000),
      stage(signal,'Loading spreadsheet',()=>spreadsheet(own()?$('#sheet').files[0]:null)),
      sample(null),
      stage(signal,'Video metadata',()=>new Promise((resolve,reject)=>{
      const probe = document.createElement('video');
      probe.onloadedmetadata = ()=>resolve(probe.duration);
      probe.onerror = ()=>reject(Error('Cannot decode this recording. Try an H.264 MP4.'));
      probe.src = source;
      }))
    ]);
    const parsed = await python('Reading spreadsheet',info);
    $('#info').textContent = parsed.rows+' rows · '+parsed.columns.length+' columns';
    if (!Number.isFinite(duration)) throw Error('Cannot determine video duration.');
    session.duration = duration;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      video.currentTime = 0;
      video.play().catch(()=>{});
    }
    const progress = $('#progress');
    progress.hidden = false;
    $('#transcript').open = true;
    async function analyze(batch,prior) {
      progress.max = batch.length;
      progress.value = 0;
      return review(batch,async(frame,i,zoom)=>{
        signal.throwIfAborted();
        status.textContent = (zoom?'Enlarging':prior?'Checking gap at':'Reading')+' frame '+(i+1)+' of '+batch.length+' · '+frame.time.toFixed(1)+'s';
        const lines = await ocr('Frame recognition',{image:frame.image,zoom});
        signal.throwIfAborted();
        showFrame(frame,lines,zoom);
        if (!zoom) progress.value = i+1;
        return lines;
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
    video.pause();
    $('#transcript').open = false;
    const first = session.frames.values().next().value;
    if (first) {
      inspect(first);
      video.currentTime = first.time;
      $('#strip').scrollLeft = 0;
    }
    $('#progress').hidden = true;
    tick();
    present(session,result);
  } catch (error) {
    if (session===job) {
      clear();
      status.className = 'error';
      status.textContent = error.message || 'Cannot read this recording.';
    }
  } finally {
    clearInterval(session.timer);
    if (session.url) URL.revokeObjectURL(session.url);
  }
};

$('#rebuild').onclick = async ()=>{
  const session = job;
  busy(true);
  try {
    const draft = await session.python('Rebuilding',{duration:session.duration,edits:session.readings});
    present(session,draft);
    if (session.runnable) $('#run').focus();
  } catch (error) { reportError(session,error); }
};
async function run(file) {
  const session = job;
  busy(true);
  status.textContent = 'Running workflow…';
  $('#runMessage').textContent = 'Running workflow…';
  try {
    const sheet = file ? await stage(session.controller.signal,'Loading spreadsheet',()=>spreadsheet(file)) : {};
    const {columns,rows,count,csv,warnings,questions} = await session.python('Running workflow',{...sheet,run:true});
    if (questions) {
      const gap = questions[0], message = $('#runMessage'), name = file?.name || 'this spreadsheet';
      // Never leave an earlier table under the new file's question.
      if (download) URL.revokeObjectURL(download);
      download = null;
      $('#download').removeAttribute('href');
      $('#output').replaceChildren();
      $('#results').hidden = false;
      $('#resultTitle').textContent = 'One answer needed · '+name;
      status.textContent = 'One answer needed before this file can run.';
      message.textContent = gap.rows===1 ? 'One row in '+name+' has a '+gap.column+' between '+between(gap)+'. The recording cannot say whether to keep it.'
        : gap.rows+' rows in '+name+' have a '+gap.column+' between '+between(gap)+'. The recording cannot say whether to keep them.';
      $('#question').replaceChildren();
      askCutoff($('#question'),gap,()=>run(file));
      busy(false);
      $('#question input').focus();
      return;
    }
    const table = document.createElement('table');
    const header = table.createTHead().insertRow();
    for (const column of columns) add(header,'th',column);
    const body = table.createTBody();
    for (const row of rows) {
      const tr = body.insertRow();
      for (const cell of row) add(tr,'td',cell);
    }
    invalidate();
    $('#output').replaceChildren(table);
    $('#download').href = download = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    $('#results').hidden = false;
    $('#resultTitle').textContent = 'Output · '+(file?.name || (own()?$('#sheet').files[0].name:'Sample data'));
    $('#resultTitle').focus();
    status.className = '';
    status.textContent = 'Complete · '+count+' output rows.';
    $('#runMessage').textContent = [status.textContent,count>rows.length?'Showing the first 100 rows. Download the full CSV.':'',...warnings].join(' ');
    busy(false);
  } catch (error) { reportError(session,error); }
}
$('#run').onclick = ()=>run();
$('#next').onchange = ()=>busy(false);
$('#rerun').onclick = ()=>run($('#next').files[0]);

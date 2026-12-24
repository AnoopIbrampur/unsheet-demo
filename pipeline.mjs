export async function review(frames, recognize, interpret) {
  if (!frames.length || frames.length > 24) throw Error('Expected 1 to 24 sampled frames.');
  const cache = {};
  for (const [i,frame] of frames.entries()) cache[i] = await recognize(frame,i,false);
  for (let pass=0; pass<=frames.length; pass++) {
    const result = await interpret(cache);
    if (!Object.hasOwn(result,'miss')) return result;
    const key = result.miss;
    if (!/^(0|[1-9]\d*)z$/.test(key) || key in cache) throw Error('Invalid or repeated OCR request.');
    const i = parseInt(key,10);
    if (!frames[i]) throw Error('Requested frame unavailable.');
    cache[key] = await recognize(frames[i],i,true);
  }
  throw Error('OCR retry limit reached.');
}

export async function stage(signal, name, task, ms=30000) {
  signal.throwIfAborted();
  let timer, abort;
  try {
    return await Promise.race([
      new Promise((_,reject)=>{
        abort = ()=>reject(signal.reason);
        signal.addEventListener('abort',abort,{once:true});
        timer = setTimeout(()=>reject(Error(name+' timed out. Try again.')),ms);
      }),
      task()
    ]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort',abort);
  }
}

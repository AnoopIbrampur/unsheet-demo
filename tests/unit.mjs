import {test} from 'node:test';
import assert from 'node:assert/strict';
import {boxes} from '../boxes.mjs';
import {columnStrip,filterButtons} from '../filters.mjs';
import {review,stage} from '../pipeline.mjs';

test('top-left coordinates, rotated polygons and literal formula text',()=>{
  const poly = [[150,25],[50,50],[150,50],[50,25]];
  const text = '=IF($A1:B2,"O",5)';
  const raw = [{poly,text,score:.9}];
  assert.deepEqual(boxes(raw,200,100),[{x:.25,y:.25,w:.5,h:.25,confidence:.9,text}]);
  assert.deepEqual(boxes([{...raw[0],poly:poly.map(pair=>pair.map(n=>1.5*n))}],300,150),boxes(raw,200,100));
});
test('clip overflow and skip empty or invalid boxes',()=>{
  const line = {poly:[[-2,-1],[120,130]],text:' A ',score:2};
  assert.deepEqual(boxes([line,{...line,poly:[[1,1]]},{...line,text:' '}],100,100),
    [{x:0,y:0,w:1,h:1,text:'A',confidence:1}]);
  assert.throws(()=>boxes([],0,0));
});
test('prefill normal frames, retry each zoom only once and preserve the cache',async()=>{
  const calls=[];
  const output=await review(['a','b'],async(f,i,z)=>{
    calls.push([f,i,z]);return [f];
  },async cache=>{
    assert.deepEqual(cache[0],['a']);
    assert.deepEqual(cache[1],['b']);
    if (!cache['1z']) return {miss:'1z'};
    if (!cache['0z']) return {miss:'0z'};
    return cache;
  });
  assert.deepEqual(calls,[['a',0,false],['b',1,false],['b',1,true],['a',0,true]]);
  assert.deepEqual(output['0z'],['a']);
});
test('repeated, invalid and out-of-bounds misses stop', async()=>{
  for (const miss of ['0z','0','1z','-1z','__proto__']) {
    await assert.rejects(review(['a'],()=>[],()=>({miss})),/request|unavailable/);
  }
  await assert.rejects(review(Array(25)),/24/);
});
test('timeout names its stage and cancellation interrupts a pending worker',async()=>{
  const ctrl = new AbortController(), pending=()=>new Promise(()=>{});
  await assert.rejects(stage(ctrl.signal,'Recognition',pending,5),/Recognition timed out/);
  const task=stage(ctrl.signal,'Recognition',pending);
  ctrl.abort();
  await assert.rejects(task,{name:'AbortError'});
});

const letter=(text,x,y)=>({text,x,y,w:.01,h:.02,confidence:1});
test('toolbar letters are not the row of column letters',()=>{
  const toolbar=[letter('B',.1,.1),letter('A',.2,.1),letter('A',.23,.1),letter('D',.4,.1)];
  assert.equal(columnStrip(toolbar),null);
  const strip=[letter('A',.05,.25),letter('B',.15,.25),letter('D',.35,.25)];
  assert.equal(columnStrip([...toolbar,...strip]).y,.25);
  // One misread letter does not hide the strip.
  assert.equal(columnStrip([...toolbar,...strip,letter('A',.45,.25),letter('G',.6,.25)]).y,.25);
});
test('a funnel marks the filtered column and a triangle does not',()=>{
  const width=1000,height=600,data=new Uint8ClampedArray(width*height*4).fill(255);
  const paint=(x,y,w,h,v)=>{for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)data.fill(v,4*(j*width+i),4*(j*width+i)+3)};
  paint(0,140,width,20,20);                               // Column strip
  const triangle=x=>[7,5,3,1].forEach((n,i)=>paint(x-(n>>1),168+i,n,1,110));
  const funnel=x=>{[7,5,3].forEach((n,i)=>paint(x-(n>>1),166+i,n,1,110));paint(x,169,1,4,110)};
  triangle(190);funnel(290);triangle(390);
  paint(120,166,8,8,20);                                  // Black title text
  const lines=[letter('A',.145,.24),letter('B',.245,.24),letter('C',.345,.24),
    ...[1,2,3,4].map(i=>({...letter('K'+i,.03,.27+i*.03),h:.02}))];
  assert.equal(filterButtons({data,width,height},lines),'010');
  assert.equal(filterButtons({data:new Uint8ClampedArray(data.length).fill(255),width,height},lines),'');
  assert.equal(filterButtons({data,width,height},[]),'');
});

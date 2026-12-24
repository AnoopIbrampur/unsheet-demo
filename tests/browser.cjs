const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const base = process.env.BASE || 'http://127.0.0.1:8796/unsheet-demo/';
const capture = process.env.CAPTURE;
const pause = ms=>new Promise(resolve=>setTimeout(resolve,capture?ms:0));

(async()=>{
 const browser = await chromium.launch({executablePath:process.env.UNSHEET_CHROME_PATH});
 try {
  const context = await browser.newContext({viewport:{width:1280,height:700},serviceWorkers:'block'});
  const requests=[], external=[], errors=[];
  await context.route('**/*',route=>{
    const url = route.request().url();
    requests.push(url);
    if (new URL(url).origin!==new URL(base).origin) {
      external.push(url);
      return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,240))});
  await page.addInitScript(()=>{
    window.violations=[];
    document.addEventListener('securitypolicyviolation',e=>violations.push(e.blockedURI));
  });
  await page.goto(base);
  assert(!requests.some(url=>url.includes('/vendor/')));
  assert.equal(await page.evaluate(()=>typeof SharedArrayBuffer),'undefined');
  console.log('PASS lightweight launch without shared memory');
  if(capture){
    const session=await context.newCDPSession(page);
    let count=0;
    session.on('Page.screencastFrame',({sessionId,data,metadata})=>{
      session.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
      fs.writeFileSync(capture+'/'+metadata.timestamp+'-'+(count++)+'.jpg',Buffer.from(data,'base64'));
    });
    await session.send('Page.startScreencast',{format:'jpeg',quality:94});
  }
  async function run(clip,selection=clip){
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.click('[data-clip="'+selection+'"]');
    await pause(900);
    await page.click('#read');
    await page.waitForSelector('#cancel[hidden]',{state:'attached',timeout:240000});
    const status=await page.innerText('#status');
    assert(await page.isEnabled('#run'),status+' '+await page.innerText('#warning'));
    const steps=await page.locator('#steps li').allTextContents();
    assert(steps.length);
    await pause(1600);
    await page.click('#run');
    await page.waitForSelector('#output tbody',{timeout:10000});
    const actual=await page.locator('#output tr').evaluateAll(rows=>rows.map(r=>Array.from(r.cells,c=>c.textContent)));
    const expected=JSON.parse(execFileSync('python3',['-c','import csv,json,sys;print(json.dumps(list(csv.reader(open(sys.argv[1])))))','../unsheet/examples/expected_outputs/'+clip+'.csv']));
    assert.deepEqual(actual,expected);
    console.log('PASS',clip,status,'Matched',actual.length-1,'rows',steps);
    await pause(500);
    await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    await pause(2000);
    return steps;
  }
  const first=await run('formula');
  const other=await run('excel');
  assert.notDeepEqual(first,other);
  if(!capture){
    await page.route('**/samples/formula.mp4',route=>route.fulfill({path:'samples/excel.mp4',contentType:'video/mp4'}));
    assert.deepEqual(await run('excel','formula'),other);
    console.log('PASS video substitution under identical filename and selection');
    await page.unroute('**/samples/formula.mp4');
    await page.click('#read');
    await page.click('#cancel');
    await pause(200);
    assert.match(await page.innerText('#status'),/Cancelled/);
    assert(await page.isDisabled('#run'));
    assert.equal(await page.locator('#output tr').count(),0);
    console.log('PASS cancel clears workflow and output');
    await page.route('**/samples/formula.mp4',route=>route.fulfill({body:'invalid',contentType:'video/mp4'}));
    await page.click('#read');
    await page.waitForSelector('#cancel[hidden]',{state:'attached',timeout:130000});
    assert.match(await page.innerText('#status'),/Cannot decode/);
    assert(await page.isDisabled('#run'));
    assert.equal(await page.locator('#steps li').count(),0);
    console.log('PASS invalid video rejected without fallback');
  }
  for(const suffix of ['.wasm','_rec_onnx_infer.tar','_det_onnx_infer.tar','local_vision.py'])assert(requests.some(url=>url.endsWith(suffix)),suffix);
  assert.deepEqual(external,[]);
  assert.deepEqual(await page.evaluate(()=>violations),[]);
  assert.deepEqual(errors,[]);
  console.log('PASS same origin only, zero CSP violations or page errors');
 } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});

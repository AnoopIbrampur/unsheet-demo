const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.env.BASE || 'https://anoopibrampur.github.io/unsheet-demo/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.UNSHEET_CHROME_PATH});
 try{
  const page=await browser.newPage({viewport:{width:1340,height:920}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
   const req=r.request();
   if(new URL(req.url()).origin===new URL(base).origin && req.method()==='GET')return r.continue();
   errors.push(req.url());return r.abort();
  });
  await page.goto(base);
  for(const id of ['variance','totals']){
   await page.click('[data-clip='+id+']');
   await page.click('#read');
   await page.waitForSelector('#cancel[hidden]',{state:'attached',timeout:240000});
   console.log(id,await page.innerText('#status'),await page.innerText('#warning'));
   assert(await page.isEnabled('#run'));
   await page.click('#run');
   await page.waitForSelector('#output tbody');
   const rows=await page.locator('#output tr').evaluateAll(rows=>rows.map(r=>Array.from(r.cells,c=>c.textContent)));
   assert.deepEqual(rows,fs.readFileSync('tests/'+id+'.csv','utf8').trim().split(/\r?\n/).map(r=>r.split(',')));
   if(process.env.SHOT && id==='variance'){
    await page.evaluate(()=>{window.scrollTo(0,0);document.querySelector('video').currentTime=4.8});
    await page.waitForTimeout(500);
    await page.screenshot({path:process.env.SHOT,fullPage:true});
   }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS both tables and local-only network checks');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

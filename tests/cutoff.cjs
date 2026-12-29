// Read the bundled recording, then run a new file whose rows fall in the unseen part of the filter.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.BASE;
const csv=rows=>({name:'next.csv',mimeType:'text/csv',buffer:Buffer.from('Client,Billed,Paid,Market\n'+rows.map(r=>r.join(',')).join('\n')+'\n')});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.UNSHEET_CHROME_PATH});
 try{
  const page=await browser.newPage({viewport:{width:1340,height:1000}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():(errors.push(r.request().url()),r.abort()));
  const ready=()=>page.waitForSelector('#cancel[hidden]',{state:'attached',timeout:240000});
  const table=()=>page.locator('#output tbody tr').evaluateAll(rows=>rows.map(r=>Array.from(r.cells,c=>c.textContent).join()));
  await page.goto(base);
  await page.click('#read');
  await ready();
  assert.match(await page.innerText('[data-step="1"]'),/above a cutoff between 0 and 6 \(not shown\)/);
  await page.click('#run');
  await page.waitForSelector('#output tbody');
  assert.equal(await page.locator('#question form').count(),0,'the recorded file needs no answer');

  // No row between 0 and 6. The result is the same for every possible cutoff.
  await page.setInputFiles('#next',csv([['A',100,40,'North'],['B',10,10,'North']]));
  await page.click('#rerun');
  await page.waitForFunction(()=>document.querySelector('#resultTitle').textContent.includes('next.csv'));
  assert.deepEqual(await table(),['A,100,40,North,60']);
  assert.match(await page.innerText('#runMessage'),/No row in this file depends on it/);

  // C owes 3. Refuse to guess, reject an impossible cutoff, then accept the real one.
  await page.setInputFiles('#next',csv([['A',100,40,'North'],['B',10,10,'North'],['C',8,5,'East']]));
  await page.click('#rerun');
  await page.waitForSelector('#question form');
  await ready();
  assert.match(await page.innerText('#runMessage'),/One row in next.csv has a Variance between 0 and 6/);
  assert.equal(await page.locator('#output table').count(),0,'no stale table');
  if(process.env.SHOT)await page.locator('#results').screenshot({path:process.env.SHOT});
  await page.fill('#question input','50');
  await page.click('#question button[type=submit]');
  await page.waitForFunction(()=>document.querySelector('#question [role=alert]').textContent);
  assert.match(await page.innerText('#question [role=alert]'),/kept 6 and hid 0/);
  await page.click('#question .suggestion >> text="more than 0"');
  await page.waitForFunction(()=>document.querySelectorAll('#output tbody tr').length===2);
  await ready();
  assert.deepEqual(await table(),['A,100,40,North,60','C,8,5,East,3']);
  assert.match(await page.innerText('[data-step="1"]'),/Variance greater than 0/);
  assert.equal(await page.locator('.cutoff').count(),0,'answered once');
  assert.deepEqual(errors,[]);
  console.log('PASS cutoff question, rejection, answer and rerun');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

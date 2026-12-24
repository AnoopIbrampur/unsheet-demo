// Routing disables Chromium's cache. Observe this separate pass without routing.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.UNSHEET_CHROME_PATH});
  try {
    const page=await b.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'});
    const external=[];
    page.context().on('request',r=>{
      if(new URL(r.url()).origin!==new URL(process.env.BASE).origin)external.push(r.url());
    });
    await page.goto(process.env.BASE);
    console.log('Chromium',b.version());
    for (const sample of ['formula','formula','excel']) {
      await page.click('[data-clip="'+sample+'"]');
      await page.evaluate(()=>{
        window.gaps=[];
        let prev=performance.now();
        window.heartbeat=setInterval(()=>{
          const now=performance.now();
          gaps.push(now-prev);
          prev=now;
        },25);
      });
      await page.click('#read');
      await page.waitForSelector('#cancel[hidden]',{state:'attached',timeout:180000});
      const gap=await page.evaluate(()=>{clearInterval(heartbeat);return Math.round(Math.max(...gaps))});
      assert(await page.isEnabled('#run'),await page.innerText('#status'));
      assert(await page.locator('video').evaluate(v=>v.paused));
      console.log(sample,await page.innerText('#clock'),'largest 25ms timer interval',gap,'ms');
    }
    assert.deepEqual(external,[]);
    console.log('PASS reduced motion and same-origin warm reads');
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

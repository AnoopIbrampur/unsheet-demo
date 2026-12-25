// Drive the shipped personal-upload UI. Only the input and video enter Chromium.
const {chromium} = require('playwright');
const fs = require('node:fs');
const [input,video,dest] = process.argv.slice(2);
const record={events:[],status:'',error:null};
function save() {
  fs.writeFileSync(dest+'.tmp',JSON.stringify(record));
  fs.renameSync(dest+'.tmp',dest);
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.UNSHEET_CHROME_PATH});
  try {
    record.browser=browser.version();
    const context=await browser.newContext({viewport:{width:1440,height:960},serviceWorkers:'block',reducedMotion:'reduce'});
    const base=process.env.BASE;
    await context.route('**/*',route=>{
      const req=route.request(), url=new URL(req.url());
      if(url.origin!==new URL(base).origin || req.method()!=='GET' || url.search) {
        record.error='Unexpected network request';
        return route.abort();
      }
      return route.continue();
    });
    const page=await context.newPage();
    await page.exposeFunction('observeWorker',(kind,data)=>{
      record.events.push({kind,data});
      save();
    });
    await page.addInitScript(()=>{
      window.saves=[];
      window.Worker=class extends Worker {
        constructor(url,options){
          super(url,options);
          this.addEventListener('message',({data})=>{
            if(data===true)return;
            const copy=structuredClone(data);
            if(copy.csv)copy.csv=new TextDecoder().decode(copy.csv);
            window.saves.push(window.observeWorker(String(url),copy));
          });
        }
      };
    });
    await page.goto(base);
    await page.click('[data-clip=own]');
    await page.setInputFiles('#movie',video);
    await page.setInputFiles('#sheet',input);
    const started=Date.now();
    await page.click('#read',{timeout:5000});
    const ready=()=>page.waitForSelector('#cancel[hidden]',{state:'attached',timeout:300000});
    await ready();
    record.readMs=Date.now()-started;
    record.status=await page.innerText('#status');
    record.warning=await page.innerText('#warning');
    record.flags=await page.locator('.uncertain').allTextContents();
    record.runnable=await page.isEnabled('#run');
    if(record.runnable) {
      await page.click('#run');
      await ready();
      record.displayed=await page.isVisible('#results');
      record.runStatus=await page.innerText('#status');
      record.runMessage=await page.innerText('#runMessage');
    }
    await page.evaluate(()=>Promise.all(window.saves));
  } catch(e){ record.error=e.message; }
  finally {save();await browser.close()}
})().catch(e=>{record.error=e.message;save();process.exitCode=1});

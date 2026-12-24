const assert = require('node:assert/strict');
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');

module.exports = async function personal(page,shot,requests) {
  const csv = (name,content)=>({name,mimeType:'text/csv',buffer:Buffer.from(content)});
  const finish = ()=>page.waitForSelector('#cancel[hidden]',{state:'attached',timeout:180000});
  const table = ()=>page.locator('#output tbody tr').evaluateAll(rows=>rows.map(r=>Array.from(r.cells,c=>c.textContent)));
  const xlsx = execFileSync('python3',['-c',`
import sys,runpy
sys.path.insert(0,'../unsheet')
workbook=runpy.run_path('../unsheet/tests/test_intake.py')['workbook']
rows=[['Region','Units','Price','Status'],['Test',5,8,'Closed'],['Other',1,2,'Open']]
xml=''
for i,row in enumerate(rows,1):
    xml+=f'<row r="{i}">'
    for col,value in zip("ABCD",row):
        ref=col+str(i)
        xml+=f'<c r="{ref}" t="inlineStr"><is><t>{value}</t></is></c>' if isinstance(value,str) else f'<c r="{ref}"><v>{value}</v></c>'
    xml+='</row>'
sys.stdout.buffer.write(workbook(xml))
`]);
  await page.click('[data-clip=own]');
  await page.setInputFiles('#movie','samples/formula.mp4');
  await page.setInputFiles('#sheet','samples/formula.csv');
  const start=requests.length;
  await page.click('#read');
  await finish();
  assert(await page.isEnabled('#run'),await page.innerText('#status'));
  assert.equal(await page.locator('#strip button').count(),4);
  assert.equal(await page.locator('#steps mark').count(),4);
  await page.locator('#strip button').first().click();
  assert.match(await page.innerText('#raw'),/Status/);
  await page.locator('#steps summary').first().press('Enter');
  const field = page.locator('#steps textarea').first();
  const controls=await field.inputValue();
  await field.fill(controls.replace('Open','Closed'));
  assert(await page.isDisabled('#run'));
  await shot('edit',1440);
  await page.click('#rebuild');
  await finish();
  assert.match(await page.innerText('#steps'),/equals Closed/);
  await page.click('#run');
  await finish();
  assert.deepEqual(await table(),[['East','360']]);
  const download=page.waitForEvent('download',{timeout:8000});
  await page.click('#download');
  const file=await download;
  assert.equal(fs.readFileSync(await file.path(),'utf8').replaceAll('\r',''),'Region,sum_Total\nEast,360\n');
  console.log('PASS MP4 + CSV upload, frame text, keyboard edit, rebuild, changed output and exact CSV download');
  const rerun=async file=>{
    await page.setInputFiles('#next',file);
    await page.click('#rerun');
    await finish();
  };
  await rerun(csv('wrong.csv','Region,Units\nTest,2'));
  assert.match(await page.innerText('#runMessage'),/Missing Price, Status/);
  await rerun({name:'next.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:xlsx});
  assert.deepEqual(await table(),[['Test','40']],await page.innerText('#runMessage'));
  await rerun(csv('again.csv','Region,Units,Price,Status\nWest,6,9,Closed'));
  assert.deepEqual(await table(),[['West','54']]);
  console.log('PASS mismatched columns rejected, then XLSX and CSV reruns on the edited workflow');
  assert(!requests.slice(start).some(url=>url.includes('/samples/')));
  await page.locator('#steps summary').nth(1).click();
  await page.locator('#steps textarea').nth(1).fill('New column: Total\nFormula: =???');
  assert(!await page.isVisible('#results'));
  await page.click('#rebuild');
  await finish();
  assert(await page.isDisabled('#run'));
  assert.match(await page.innerText('#status'),/Unsupported/);
  console.log('PASS unsupported formula blocks stale steps and hides obsolete output');
  if (process.env.FFMPEG) {
    const movie=args=>({name:'clip.mov',mimeType:'video/quicktime',
      buffer:execFileSync(process.env.FFMPEG,['-loglevel','error',...args,'-movflags','frag_keyframe+empty_moov','-f','mov','pipe:1'])});
    await page.setInputFiles('#movie',movie(['-i','samples/formula.mp4','-c','copy']));
    await page.setInputFiles('#sheet',{name:'own.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:xlsx});
    await page.click('#read');
    await finish();
    assert(await page.isEnabled('#run'),await page.innerText('#status'));
    await page.click('#run');
    await finish();
    assert.deepEqual(await table(),[['Other','2']]);
    console.log('PASS H.264 MOV upload and XLSX input');
    await page.setInputFiles('#movie',movie(['-f','lavfi','-i','color=white:size=640x360:duration=2','-c:v','libx264']));
    await page.click('#read');
    await finish();
    assert.match(await page.innerText('#status'),/No spreadsheet text/);
    assert(await page.isDisabled('#run'));
    console.log('PASS blank recording shows no text message');
  }
};

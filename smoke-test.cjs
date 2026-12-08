const { chromium } = require('playwright');
const http = require('node:http'), fs = require('node:fs/promises'), path = require('node:path');
const assert = require('node:assert/strict');
const base = path.resolve('dist');
const mime = {'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.pdf':'application/pdf','.png':'image/png','.wasm':'application/wasm','.webmanifest':'application/manifest+json'};
const server = http.createServer(async(req,res)=>{
 try { const u=new URL(req.url,'http://localhost'); if(req.method!=='GET'||!u.pathname.startsWith('/pennant/')){res.writeHead(404).end();return;} const target=path.resolve(base,decodeURIComponent(u.pathname.slice(9))||'index.html'); if(!target.startsWith(base+path.sep)){res.writeHead(404).end();return;} const bytes=await fs.readFile(target); res.writeHead(200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream'}).end(bytes); }
 catch {res.writeHead(404).end();}
});
(async()=>{
 let browser;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r)); const url=`http://127.0.0.1:${server.address().port}/pennant/`;
  browser=await chromium.launch({headless:true,args:['--no-sandbox']}); const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true,serviceWorkers:'allow'});const page=await context.newPage(); const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(url);await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:30000});
  await page.locator('#sheet').fill('https://docs.google.com/spreadsheets/u/0/d/TEST_ONLY/htmlview?foo=private#gid=123');await page.locator('#save').click();assert.match(await page.locator('#export').getAttribute('href'),/r1=1.*c1=1.*r2=18.*c2=13/);
  await page.reload(); assert.equal(await page.locator('#urlSettings').evaluate(e=>e.open),false);assert.equal(await page.locator('#sheet').inputValue(),'https://docs.google.com/spreadsheets/d/TEST_ONLY/edit#gid=123');
  await page.locator('#advanced').evaluate(e=>e.open=true);await page.locator('#demo').click(); await page.waitForFunction(()=>!document.querySelector('#share').disabled);assert.match(await page.locator('#sourceLabel').innerText(),/架空/);
  await page.locator('#pdfDemo').click();await page.waitForFunction(()=>!document.querySelector('#share').disabled||document.querySelector('#convertStatus').classList.contains('error'),{},{timeout:60000});
  assert.equal(await page.locator('#share').isDisabled(),false,await page.locator('#convertStatus').innerText());assert.match(await page.locator('#sourceLabel').innerText(),/架空/);
  const png=await page.locator('#canvas').evaluate(c=>({w:c.width,h:c.height,nonwhite:c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4!==3&&v<150)}));assert.ok(png.w>100&&png.h>100&&png.nonwhite);
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#download').click()]);assert.match(download.suggestedFilename(),/^サンプル_.*\.png$/);const output=await fs.readFile(await download.path());assert.deepEqual([...output.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  console.log('PASS actual PDF.js sample conversion and PNG bytes',png);
  // Real browser Service Worker, multipart request and redirect. No Android OS sharing involved.
  const receive=await page.evaluate(async()=>{const blob=await(await fetch('./sample.pdf')).blob();const f=new FormData();f.append('pdf',blob,'sample.pdf');const r=await fetch('./receive',{method:'POST',body:f});return {url:r.url,status:r.status}});
  assert.equal(receive.status,200);const incoming=new URL(receive.url);const token=incoming.searchParams.get('incoming');assert.ok(token);await page.goto(receive.url);await page.waitForFunction(()=>!document.querySelector('#share').disabled||document.querySelector('#convertStatus').classList.contains('error'),{},{timeout:60000});assert.equal(await page.locator('#share').isDisabled(),false,await page.locator('#convertStatus').innerText());assert.equal(await page.evaluate(async t=>(await fetch('./incoming/'+t)).status,token),404);
  console.log('PASS real browser Service Worker PDF receipt, conversion and one-time deletion');
  const bad=await page.evaluate(async()=>{const f=new FormData();f.append('pdf',new Blob(['invalid']),'bad.txt');return (await fetch('./receive',{method:'POST',body:f})).url});assert.match(bad,/shareError=1/);
  await page.locator('#advanced').evaluate(e=>e.open=true);await page.locator('#clear').click();await context.setOffline(true);await page.reload();await page.locator('#advanced').evaluate(e=>e.open=true);await page.locator('#demo').click();await page.waitForFunction(()=>!document.querySelector('#share').disabled);assert.match(await page.locator('#sourceLabel').innerText(),/架空/);await context.setOffline(false);
  assert.deepEqual(errors,[]);console.log('PASS invalid file rejection, offline shell, URL persistence and no uncaught page errors');
 }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

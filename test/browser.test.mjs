import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
const port=43128, base='http://127.0.0.1:'+port+'/tools/watermark/';
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
function fixture(name,mimeType,buffer){return {name,mimeType,buffer:Buffer.from(buffer)};}
test('desktop image, mobile rotated PDF, offline after reload', {timeout:100000},async()=>{
 const server=spawn(process.execPath,['serve.mjs'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','inherit']});
 await once(server.stdout,'data');
 let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||(existsSync(chrome)?chrome:undefined),args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:1280,height:900}});
 const p=await ctx.newPage(), errors=[],external=[],writes=[];
 p.on('pageerror',e=>errors.push(e.message));ctx.on('request',r=>{if(!r.url().startsWith(new URL(base).origin)&&!r.url().startsWith('blob:'))external.push(r.url());if(!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
 await p.goto(base);assert.equal(await p.locator('h1').textContent(),'水印工具');
 let png=await p.evaluate(()=>{
  const c=document.createElement('canvas');c.width=600;c.height=366;const x=c.getContext('2d');x.fillStyle='#111827';x.fillRect(0,0,c.width,c.height);return c.toDataURL().split(',')[1];
 });
 await p.locator('#file').setInputFiles(fixture('photo.png','image/png',Buffer.from(png,'base64')));
 await p.locator('#preview').waitFor({state:'visible'});
 assert.equal(await p.locator('#watermark').inputValue(),'仅供租房审核使用');
 await p.locator('#lang').click();assert.equal(await p.locator('h1').textContent(),'Watermark');
 await p.locator('#watermark').fill('仅供租房审核 · اختبار 🏠');
 await p.locator('#angle').fill('-44');await p.locator('#opacity').fill('82');
 assert.equal(await p.locator('#angleVal').textContent(),'-44°');
 let download=p.waitForEvent('download');await p.locator('#export').click();let image=await download;
 assert.equal(image.suggestedFilename(),'photo-watermarked.png');
 const out=await readFile(await image.path());
 assert.equal(out.readUInt32BE(16),600);assert.equal(out.readUInt32BE(20),366);
 assert.notDeepEqual(out,Buffer.from(png,'base64'));
 assert.equal(await p.evaluate(()=>document.querySelector('#preview').getContext('2d').getImageData(0,0,1,1).data[0]),17);
 await p.locator('#offlineButton').click();await p.getByRole('button',{name:'Ready offline'}).waitFor();
 await ctx.setOffline(true);await p.reload();assert.equal(await p.locator('h1').textContent(),'Watermark');
 await p.setViewportSize({width:390,height:844});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
 const doc=await PDFDocument.create(), font=await doc.embedFont(StandardFonts.Helvetica);
 for(const r of [0,90,180,270]){
  const pg=doc.addPage([400,600]);pg.setCropBox(20,25,360,550);pg.setRotation(degrees(r));
  pg.drawRectangle({x:20,y:25,width:360,height:550,color:rgb(.1,.1,.1)});
  pg.drawText('Original selectable text',{font,x:55,y:75,size:14,color:rgb(.8,.8,.8)});
 }
 await p.locator('#file').setInputFiles(fixture('rental.pdf','application/pdf',await doc.save()));
 await p.locator('#preview').waitFor({state:'visible',timeout:20000});assert.equal(await p.locator('#page').textContent(),'1 / 4');
 await p.locator('#next').click();await p.waitForFunction(()=>document.querySelector('#preview').width>document.querySelector('#preview').height);
 await p.locator('#watermark').fill('仅供租房审批');
 download=p.waitForEvent('download');await p.locator('#export').click();const pdf=await download;
 assert.equal(pdf.suggestedFilename(),'rental-watermarked.pdf');
 const stamped=await readFile(await pdf.path());
 const check=await PDFDocument.load(stamped);
 assert.deepEqual(check.getPages().map(x=>x.getRotation().angle),[0,90,180,270]);
 assert.deepEqual(check.getPages().map(x=>x.getCropBox().width),[360,360,360,360]);
 await p.locator('#file').setInputFiles(fixture('stamped.pdf','application/pdf',stamped));
 await p.locator('#preview').waitFor({state:'visible'});
 await p.locator('#watermark').fill('');
 for(let page=1;page<=4;page++){
  if(page>1)await p.locator('#next').click();
  await p.waitForFunction(j=>{const c=document.querySelector('#preview');return (c.width>c.height)===(j%2===0);},page);
  const ink=await p.evaluate(()=>{
   const c=document.querySelector('#preview'), x=c.getContext('2d');
   const d=x.getImageData(Math.round(c.width*.28),Math.round(c.height*.32),Math.round(c.width*.44),Math.round(c.height*.36)).data;
   let lit=0;for(let i=0;i<d.length;i+=4)if(d[i]>80)lit++;return lit;
  });assert.ok(ink>300,'watermark in visible page '+page+' ('+ink+')');
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);
 } finally { await browser?.close();server.kill(); }
});

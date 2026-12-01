const $ = id => document.getElementById(id);
const ui = Object.fromEntries(['lang','stage','empty','preview','file','filebar','filename','paging','page','prev','next','pick','replace','watermark','size','angle','spacing','opacity','color','hex','export','reset','status','offline','offlineButton'].map(id=>[id,$(id)]));
const copy = {
 zh:{title:'水印工具',intro:'给照片和 PDF 加上用途说明。文件在你的设备上处理，不上传。',preview:'预览',replace:'更换文件',drop:'拖放照片或 PDF 到这里',pick:'选择文件',formats:'JPG、PNG、WebP、PDF 等。HEIC 需浏览器支持。',prev:'上一页',next:'下一页',settings:'水印设置',reset:'重置',text:'水印文字',size:'字号',angle:'倾斜角度',spacing:'水印间距',opacity:'不透明度',color:'文字颜色',export:'下载加水印的文件',pdfNote:'水印会加到 PDF 的每一页。它不是脱敏或防编辑工具。',local:'无需登录 · 不上传文件',ready:'离线已就绪',saveOffline:'准备离线使用',saving:'正在准备离线资源…',offlineError:'离线资源未能保存，请联网后重试。',example:'仅供租房审核使用',reading:'正在打开文件…',working:'正在生成文件…',done:'文件已生成。',invalid:'无法打开这个文件。加密 PDF 不支持；打不开的 HEIC 或 RAW 可先转成 JPG。',tooLarge:'这张照片太大，浏览器无法原尺寸导出。请先缩小后重试。',failed:'导出失败，请重试或换一个较小的文件。'},
 en:{title:'Watermark',intro:'Add a usage note to photos and PDFs. Files are processed on your device, never uploaded.',preview:'Preview',replace:'Replace file',drop:'Drop a photo or PDF here',pick:'Choose file',formats:'JPG, PNG, WebP, PDF and more. HEIC depends on your browser.',prev:'Previous',next:'Next',settings:'Watermark settings',reset:'Reset',text:'Watermark text',size:'Text size',angle:'Angle',spacing:'Watermark spacing',opacity:'Opacity',color:'Text color',export:'Download watermarked file',pdfNote:'The watermark appears on every PDF page. This does not redact or prevent editing.',local:'No sign-in · No file uploads',ready:'Ready offline',saveOffline:'Make available offline',saving:'Saving offline resources…',offlineError:'Could not save resources. Reconnect and try again.',example:'For rental application review only',reading:'Opening file…',working:'Generating file…',done:'File ready.',invalid:'Could not open this file. Encrypted PDFs are unsupported. Convert unreadable HEIC or RAW files to JPG first.',tooLarge:'This photo is too large to export at full resolution in this browser. Resize it and try again.',failed:'Export failed. Try again or choose a smaller file.'}
};
let lang = 'zh';
try { if(localStorage.getItem('wmLanguage')==='en') lang='en'; } catch {}
let file=null, source=null, pdf=null, bytes=null, pdfModule=null, currentPage=1, pageBitmap=null, fileVersion=0, pageVersion=0, busy=false, statusKey='', statusError=false, offlineState='saveOffline';
const t = key => copy[lang][key];
function status(key='', error=false){statusKey=key;statusError=error;ui.status.textContent=key?t(key):'';ui.status.classList.toggle('error',error);}
function translate(switching=false){
 const other=lang==='en'?'zh':'en';
 if(!switching || ui.watermark.value===copy[other].example) ui.watermark.value=t('example');
 document.documentElement.lang=lang==='en'?'en':'zh-CN';
 document.title=t('title')+' · Zane K W';
 ui.lang.textContent=lang==='en'?'中文':'English';
 document.querySelectorAll('[data-t]').forEach(el=>el.textContent=t(el.dataset.t));
 ui.preview.setAttribute('aria-label',t('preview'));
 ui.offlineButton.textContent=t(offlineState);
 status(statusKey,statusError); paint();
}
function settings(){return {text:ui.watermark.value.trim(),size:+ui.size.value,angle:+ui.angle.value,spacing:+ui.spacing.value,opacity:+ui.opacity.value/100,color:ui.color.value};}
export function draw(ctx,w,h,s){
 if(!s.text)return;
 const lines=s.text.split(/\r?\n/).filter(line=>line.trim());
 const a=s.angle*Math.PI/180;
 const font=Math.max(1,Math.min(w,h)*s.size/100);
 const short=Math.min(w,h);
 ctx.save();
 ctx.translate(w/2,h/2);ctx.rotate(a);
 ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font='700 '+font+'px system-ui, sans-serif';
 const widest=Math.max(...lines.map(line=>ctx.measureText(line).width));
 const length=lines.length*1.19*font;
 // Keep each phrase readable while leaving room to repeat in both directions.
 const fit=Math.min(1,.62*short/Math.max(1,widest),.52*short/Math.max(1,length));
 const sx=Math.max(.11*short,widest*fit+short*(.022+s.spacing*.0025));
 const sy=Math.max(.10*short,length*fit+short*(.018+s.spacing*.0021));
 const extentX=(Math.abs(Math.cos(a))*w+Math.abs(Math.sin(a))*h)/2;
 const extentY=(Math.abs(Math.sin(a))*w+Math.abs(Math.cos(a))*h)/2;
 // Prevent quadratic work on unusually elongated panoramas.
 const budgetScale=Math.max(1,Math.sqrt((2*extentX/sx+3)*(2*extentY/sy+3)/2000));
 const stepX=sx*budgetScale,stepY=sy*budgetScale;
 ctx.globalAlpha=s.opacity;ctx.fillStyle=s.color;
 ctx.shadowColor='rgba(0,0,0,.82)';ctx.shadowBlur=Math.max(1,font*.14*fit);ctx.shadowOffsetY=Math.max(1,font*.055*fit);
 ctx.font='700 '+(font*fit)+'px system-ui, sans-serif';
 const directions=lines.map(line=>/^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(line)?'rtl':'ltr');
 const maxRow=Math.ceil(extentY/stepY);
 const maxCol=Math.ceil(extentX/stepX);
 for(let row=-maxRow;row<=maxRow;row++){
  const stagger=Math.abs(row%2)*stepX*.5;
  for(let col=-maxCol;col<=maxCol;col++)lines.forEach((line,i)=>{
   ctx.direction=directions[i];
   ctx.fillText(line,col*stepX+stagger,row*stepY+(i-(lines.length-1)/2)*font*fit*1.19);
  });
 }
 ctx.restore();
}
function paint(){
 const s=settings();
 ui.sizeVal=$('sizeVal');ui.angleVal=$('angleVal');ui.opacityVal=$('opacityVal');
 ui.sizeVal.value=s.size+'%'; ui.angleVal.value=s.angle+'°'; $('spacingVal').value=s.spacing+'%';ui.opacityVal.value=ui.opacity.value+'%';ui.hex.textContent=s.color.toUpperCase();
 const item=pageBitmap||source;
 ui.export.disabled=!item||busy||!s.text;
 if(!item)return;
 const scale=Math.min(1,1280/Math.max(item.width,item.height)), c=ui.preview;
 c.width=Math.max(1,Math.round(item.width*scale));c.height=Math.max(1,Math.round(item.height*scale));
 const ctx=c.getContext('2d');ctx.drawImage(item,0,0,c.width,c.height);draw(ctx,c.width,c.height,s);
}
function fileUi(){
 ui.empty.hidden=!!file;ui.preview.hidden=!file;ui.stage.classList.toggle('filled',!!file);
 ui.filebar.hidden=!file;ui.replace.hidden=!file;ui.paging.hidden=!pdf;$('pdfNote').hidden=!pdf;
 ui.filename.textContent=file?.name||'';ui.page.textContent=pdf?currentPage+' / '+pdf.numPages:'';
 ui.prev.disabled=currentPage<=1;ui.next.disabled=!pdf||currentPage>=pdf.numPages;paint();
}
async function goPage(n){
 const doc=pdf, v=++pageVersion;
 if(!doc||n<1||n>doc.numPages)return;
 currentPage=n;fileUi();
 try{
 const result=await pdfModule.renderPage(doc,n,1280);
 if(v!==pageVersion||doc!==pdf)return;
 if(pageBitmap){pageBitmap.width=pageBitmap.height=1;}pageBitmap=result;paint();
 }catch{if(v===pageVersion)status('invalid',true);}
}
async function input(f){
 if(!f)return;
 const v=++fileVersion; ++pageVersion;
 source?.close?.();source=null;
 if(pageBitmap)pageBitmap.width=pageBitmap.height=1;
 pageBitmap=null;pdf?.destroy?.().catch(()=>{});pdf=null;bytes=null;file=null;fileUi();status('reading');
 try{
 const isPdf=f.type==='application/pdf'||/\.pdf$/i.test(f.name)||(await f.slice(0,5).text())==='%PDF-';
 if(isPdf){
   const mod=await import('./pdf.js'); const raw=new Uint8Array(await f.arrayBuffer());
   const doc=await mod.loadPreview(raw);
   if(v!==fileVersion){await doc.destroy();return;}
   const first=await mod.renderPage(doc,1,1280).catch(err=>{doc.destroy().catch(()=>{});throw err;});
   if(v!==fileVersion){await doc.destroy();return;}
   pdfModule=mod;pdf=doc;bytes=raw;pageBitmap=first;currentPage=1;
 }else{
   let bitmap;
   try{bitmap=await createImageBitmap(f);}
   catch{
    const url=URL.createObjectURL(f);
    try{const im=new Image();im.src=url;await im.decode();bitmap=im;}
    finally{URL.revokeObjectURL(url);}
   }
   if(v!==fileVersion){bitmap.close?.();return;}source=bitmap;
 }
 file=f;fileUi();status();
 }catch{if(v===fileVersion){fileUi();status('invalid',true);}}
}
function toBlob(c,type,q){return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('canvas encoding')),type,q));}
function download(blob,name){
 const a=document.createElement('a'),url=URL.createObjectURL(blob); a.href=url;a.download=name;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
ui.export.onclick=async()=>{
 if(!file||busy||!settings().text)return;
 const mine=fileVersion, f=file, s=settings();busy=true;paint();status('working');
 try{
 const name=f.name.replace(/\.[^.]+$/,'')||'watermark';
 if(pdf){const b=await pdfModule.stampPdf(bytes,s,draw,toBlob);download(b,name+'-watermarked.pdf');}
 else{
 const bitmap=source, w=bitmap.width, h=bitmap.height;
 if(w*h>32000000||w>16384||h>16384){status('tooLarge',true);return;}
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const ctx=c.getContext('2d');ctx.drawImage(bitmap,0,0,w,h);draw(ctx,w,h,s);
 const mime=/\.jpe?g$/i.test(f.name)||f.type==='image/jpeg'?'image/jpeg':'image/png';
 let b;try{b=await toBlob(c,mime,.95);}finally{c.width=c.height=1;}
 download(b,name+'-watermarked.'+(mime==='image/jpeg'?'jpg':'png'));
 }
 if(mine===fileVersion)status('done');
 }catch{if(mine===fileVersion)status('failed',true);}
 finally{busy=false;paint();}
};
for(const k of ['size','angle','spacing','opacity','color','watermark'])ui[k].addEventListener('input',paint);
ui.pick.onclick=ui.replace.onclick=()=>ui.file.click();
ui.file.onchange=()=>{input(ui.file.files[0]);ui.file.value='';};
ui.prev.onclick=()=>goPage(currentPage-1);ui.next.onclick=()=>goPage(currentPage+1);
ui.lang.onclick=()=>{lang=lang==='zh'?'en':'zh';try{localStorage.setItem('wmLanguage',lang);}catch{} translate(true);};
ui.reset.onclick=()=>{ui.watermark.value=t('example');ui.size.value='8';ui.angle.value='-32';ui.spacing.value='35';ui.opacity.value='55';ui.color.value='#ffffff';paint();};
for(const e of ['dragenter','dragover','dragleave','drop'])window.addEventListener(e,ev=>{if(ev.dataTransfer?.types.includes('Files'))ev.preventDefault();});
ui.stage.ondragover=e=>{if(e.dataTransfer?.types.includes('Files'))ui.stage.classList.add('hot');};
ui.stage.ondragleave=()=>ui.stage.classList.remove('hot');
ui.stage.ondrop=e=>{ui.stage.classList.remove('hot');input(e.dataTransfer?.files[0]);};
function offline(key){offlineState=key;ui.offlineButton.textContent=t(key);ui.offlineButton.disabled=['saving','ready'].includes(key);}
if('serviceWorker' in navigator && isSecureContext){
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(async()=>{
  const {active}=await navigator.serviceWorker.ready;
  const ask = action => new Promise((resolve,reject)=>{
   const channel=new MessageChannel(),timer=setTimeout(()=>reject(Error('offline timeout')),120000);
   channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};
   active.postMessage(action,[channel.port2]);
  });
  ui.offlineButton.hidden=false;
  ui.offlineButton.onclick=async()=>{offline('saving');try{if(!await ask('prepare'))throw Error();offline('ready');}catch{offline('saveOffline');status('offlineError',true);}};
  if(await ask('ready'))offline('ready');
 }).catch(()=>{});
}
translate();fileUi();

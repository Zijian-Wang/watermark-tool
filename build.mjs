import { build } from 'esbuild';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import { gzipSync } from 'node:zlib';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
const lib = 'node_modules/pdfjs-dist';
const compiled = await build({
 entryPoints:['src/app.js'], bundle:true, splitting:true, format:'esm',
 minify:true, target:['safari16.4','chrome117','firefox119'], outdir:'dist',
 metafile:true, legalComments:'eof', chunkNames:'chunks/[name]-[hash]',
});
for(const x of ['style.css','nav.css','index.html'])await cp('src/'+x,'dist/'+x);
await cp(lib+'/legacy/build/pdf.worker.min.mjs','dist/pdf.worker.mjs');
for(const d of ['wasm','cmaps','standard_fonts','iccs'])await cp(lib+'/'+d,'dist/'+d,{recursive:true,filter:path=>!/(?:^|\/)quickjs-eval\./.test(path)});
await mkdir('dist/licenses');
await cp(lib+'/LICENSE','dist/licenses/pdfjs.txt');
await cp('node_modules/pdf-lib/LICENSE.md','dist/licenses/pdf-lib.txt');
let core=['./','./index.html','./style.css','./nav.css','./app.js'];
for(const [name,metadata] of Object.entries(compiled.metafile.outputs)) {
 if(name.startsWith('dist/chunks/') && metadata.entryPoint!=='src/pdf.js' &&
    compiled.metafile.outputs['dist/app.js'].imports.some(i=>i.path===name&&i.kind!=='dynamic-import')) core.push('./'+name.slice(5));
}
const paths=(await readdir('dist',{recursive:true,withFileTypes:true})).filter(x=>x.isFile()).map(x=>(x.parentPath+'/'+x.name).replace(/^dist\//,'./')).sort();
const full=paths.filter(x=>!core.includes(x) && !/LICENSE|\/licenses\//i.test(x) && !/quickjs/.test(x));
const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.ttf':'font/ttf'};
const parts=await Promise.all(full.map(x=>readFile('dist/'+x.slice(2))));
let at=0;
const bundleIndex=full.map((p,i)=>{
 const size=parts[i].length, row=[p,at,size,mime[extname(p)]||'application/octet-stream']; at+=size; return row;
});
const bundle=gzipSync(Buffer.concat(parts),{level:9});
await writeFile('dist/offline.pack',bundle);
const hash=createHash('sha256');
hash.update(bundle); hash.update(JSON.stringify(bundleIndex)); hash.update(await readFile('src/sw.js')); for(const p of paths) hash.update(await readFile('dist/'+p.slice(2)));
const sw=(await readFile('src/sw.js','utf8')).replace('__CACHE_HASH__',hash.digest('hex').slice(0,14)).replace('__CORE__',JSON.stringify(core)).replace('__FULL__',JSON.stringify(bundleIndex));
await writeFile('dist/sw.js',sw);
const sum=await Promise.all(core.filter(x=>x!=='./').map(x=>readFile('dist/'+x.slice(2))));
console.log('Core: '+Math.round(sum.reduce((n,b)=>n+b.length,0)/1024)+' KB uncompressed; offline package: '+Math.round(bundle.length/1024)+' KB. PDF is lazy-loaded.');

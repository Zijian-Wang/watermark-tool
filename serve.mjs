import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'dist');
const csp = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; worker-src 'self'; connect-src 'self'; img-src 'self' blob: data:; font-src 'self' blob: data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm'};
createServer(async(req,res)=>{
 try{
  let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(p==='/tools/watermark'){res.writeHead(308,{location:p+'/'}).end();return;}
  p=p.replace(/^\/tools\/watermark\//,'/');
  const f=resolve(root,'.'+(p.endsWith('/')?p+'index.html':p));
  if(!f.startsWith(root+sep))throw Error();
  const b=await readFile(f);res.writeHead(200,{'Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','Content-Type':types[extname(f)]||'application/octet-stream'});res.end(b);
 }catch{res.writeHead(404).end();}
}).listen(+process.env.PORT||4178,'127.0.0.1',()=>console.log('Watermark on localhost'));

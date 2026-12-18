import {test} from 'node:test';
import assert from 'node:assert/strict';
import {downloadTrial} from './trial-download.mjs';
const url='https://bigfun.co.nz/download-trial.html';
test('server follows release redirect and returns attachment, not GitHub location',async()=>{
 const calls=[];
 const response=await downloadTrial(new Request(url),async(u,options)=>{
 calls.push(u);assert.equal(options.redirect,'manual');
 if(calls.length===1)return new Response(null,{status:302,headers:{Location:'https://release-assets.githubusercontent.com/file?signature=example'}});
 return new Response('zip',{headers:{'Content-Length':'3','Content-Type':'application/octet-stream','Accept-Ranges':'bytes'}});
 });
 assert.equal(calls.length,2);assert.equal(response.status,200);assert.equal(response.headers.get('Location'),null);assert.equal(response.headers.get('Content-Disposition'),'attachment; filename="Kiwi-Booth-Setup.zip"');assert.equal(await response.text(),'zip');
});
test('untrusted redirect is refused',async()=>{const r=await downloadTrial(new Request(url),async()=>new Response(null,{status:302,headers:{Location:'https://example.net/file'}}));assert.equal(r.status,503);assert.equal(r.headers.get('Location'),null);});
test('range and HEAD supported',async()=>{const response=await downloadTrial(new Request(url,{headers:{Range:'bytes=0-2'}}),async(_u,opt)=>{assert.equal(opt.headers.get('Range'),'bytes=0-2');return new Response('zip',{status:206,headers:{'Content-Range':'bytes 0-2/12','Content-Length':'3'}});});assert.equal(response.status,206);assert.equal(response.headers.get('Content-Range'),'bytes 0-2/12');const head=await downloadTrial(new Request(url,{method:'HEAD'}),async()=>new Response('zip',{headers:{'Content-Length':'3'}}));assert.equal(head.headers.get('Content-Length'),'3');assert.equal(await head.text(),'');});
test('no upstream fetch for POST',async()=>{const r=await downloadTrial(new Request(url,{method:'POST'}),async()=>{throw Error('must not fetch')});assert.equal(r.status,405);});

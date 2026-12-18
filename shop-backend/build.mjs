import {cp,mkdir,rm} from 'node:fs/promises';
const root=new URL('../',import.meta.url),dist=new URL('./dist/',import.meta.url);
await rm(dist,{recursive:true,force:true}); await mkdir(dist,{recursive:true});
for(const name of ['index.html','style.css','app.js','shop.html','shop.css','shop.js','thank-you.html','download-trial.html','404.html','robots.txt','assets']) await cp(new URL(name,root),new URL(name,dist),{recursive:true});
console.log('Public assets staged; backend, secrets and documentation excluded.');

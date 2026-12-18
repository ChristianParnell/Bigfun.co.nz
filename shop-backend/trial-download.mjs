// Fixed server-side release source. Never accept a destination URL from a visitor.
const source='https://github.com/ChristianParnell/Bigfun.co.nz/releases/download/kiwi-booth-v1.4.6-trial/Kiwi-Booth-Setup.zip';
const trusted=new Set(['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com']);
const unavailable=()=>new Response('The Kiwi-Booth trial download is temporarily unavailable. Please return to the BigFun shop and try again later.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function downloadTrial(req,fetcher=fetch){
 if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
 const headers=new Headers({'Accept-Encoding':'identity'});
 const range=req.headers.get('Range');
 if(range&&/^bytes=(?:\d+-\d*|-\d+)$/.test(range)){
   headers.set('Range',range);
   const ifRange=req.headers.get('If-Range');if(ifRange)headers.set('If-Range',ifRange);
 }
 try{
   let url=new URL(source),upstream;
   for(let i=0;i<5;i++){
     if(url.protocol!=='https:'||!trusted.has(url.hostname)||url.username||url.password||url.port)return unavailable();
     upstream=await fetcher(url.href,{method:'GET',headers,redirect:'manual'});
     if(![301,302,303,307,308].includes(upstream.status))break;
     const location=upstream.headers.get('Location');if(upstream.body)await upstream.body.cancel();
     if(!location||i===4)return unavailable();
     url=new URL(location,url);
   }
   if(![200,206,416].includes(upstream.status)){if(upstream.body)await upstream.body.cancel();return unavailable();}
   const output=new Headers({'Content-Type':'application/zip','Content-Disposition':'attachment; filename="Kiwi-Booth-Setup.zip"','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store'});
   for(const name of ['Content-Length','Content-Range','Accept-Ranges','ETag','Last-Modified','Content-Encoding']){
     const value=upstream.headers.get(name);if(value!==null)output.set(name,value);
   }
   if(req.method==='HEAD'){if(upstream.body)await upstream.body.cancel();return new Response(null,{status:upstream.status,headers:output});}
   return new Response(upstream.body,{status:upstream.status,headers:output});
 }catch{return unavailable();}
}

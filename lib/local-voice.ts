import { currentWorker } from "./account";
import { tooLarge, allowed } from "./limits";

export async function localVoice(req: Request, route:"local-speech"|"local-transcript") {
  if (process.env.NODE_ENV !== "development" || !process.env.KAARYA_LOCAL_DATA)
    return new Response(null,{status:404});
  const url=new URL(req.url);
  if(!["localhost","127.0.0.1"].includes(url.hostname) || req.headers.get("origin")!==url.origin)
    return new Response(null,{status:403});
  const user=await currentWorker();
  if(!user) return new Response(null,{status:401});
  if(!allowed("local-voice:"+user.id,120))return new Response(null,{status:429});
  const speech=route==="local-speech";
  if(tooLarge(req,speech?4095:2499999))return new Response(null,{status:413});
  const type=speech?"application/json":"audio/wav";
  if(req.headers.get("content-type")!==type)return new Response(null,{status:415});
  const origin="http://127.0.0.1:4186";
  try {
    const result=await fetch(origin+"/"+route,{
      method:"POST",headers:{"Origin":origin,"Content-Type":type,"X-Language":req.headers.get("x-language")||"auto"},
      body:await req.arrayBuffer(),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(30000)
    });
    return new Response(result.ok?result.body:null,{status:result.status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
  } catch {return new Response(null,{status:503});}
}

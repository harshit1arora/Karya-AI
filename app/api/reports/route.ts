import {get,list,put} from "@vercel/blob";
import {randomUUID} from "crypto";
import {NextResponse} from "next/server";
import {currentWorker} from "@/lib/account";
import {canReview} from "@/lib/report-access";
import {getPack} from "@/lib/taskpack";
import type {Task} from "@/lib/types";
export const dynamic="force-dynamic";
type RecordData={owner:string;worker:string;version:string;task:Task};
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const validId=(v:unknown)=>typeof v==="string" && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
async function read(path:string){
 const r=await get(path,{access:"private",useCache:false});
 if(!r?.stream)return null;
 return {record:await new Response(r.stream).json() as RecordData,etag:r.blob.etag};
}
export async function GET(req:Request){
 if(process.env.NEXT_PUBLIC_BACKEND_URL)return json({error:"Reports now live in the connected backend."},410);
 const user=currentWorker();if(!user)return json({},401);
 const queue=new URL(req.url).searchParams.get("queue")==="1";
 if(queue&&!await canReview(user))return json({},403);
 const records:RecordData[]=[];let cursor:string|undefined;
 do{
   const page=await list({prefix:queue?"reports/":"reports/"+user.id+"/",cursor});
   for(const b of page.blobs){const row=await read(b.pathname);if(row&&(!queue||row.record.owner!==user.id))records.push(row.record);}
   cursor=page.hasMore?page.cursor:undefined;
 }while(cursor);
 return json(records);
}
export async function POST(req:Request){
 if(process.env.NEXT_PUBLIC_BACKEND_URL)return json({error:"Reports now live in the connected backend."},410);
 const user=currentWorker();if(!user)return json({},401);
 if(req.headers.get("origin")!==new URL(req.url).origin)return json({},403);
 const body=await req.json();
 const submit=body.action==="submit";
 const owner=submit?user.id:body.owner;
 if(!validId(owner)||!validId(body.id))return json({},400);
 if(!submit && (owner===user.id||!await canReview(user)))return json({},403);
 const path="reports/"+owner+"/"+body.id+".json";
 const old=await read(path);
 if((old?.record.version??null)!==(body.version??null))return json({error:"This report changed. Refresh before trying again."},409);
 let task:Task;
 if(submit){
   task=body.task;
   if(task?.id!==body.id||typeof task.title!=="string"||!Array.isArray(task.evidence)||!Array.isArray(task.audit)||!task.fields||!task.stepStatus)return json({},400);
   if(old && !old.record.task.changeRequest)return json({error:"Report already submitted."},409);
   task={...task,state:"Expert Review",changeRequest:undefined,reviewer:{}};
 }else{
   if(!old||old.record.task.state!=="Expert Review")return json({},409);
   task=old.record.task;
   const note=String(body.note||"").trim().slice(0,2000);
   if(body.action==="approve")task={...task,state:"Reviewed",reviewer:{name:user.name,remarks:note,signedAt:new Date().toISOString()}};
   else if(body.action==="return"&&note&&getPack(task.packId).steps.some(s=>s.id===body.stepId)){
     task={...task,state:"In Progress",currentStepId:body.stepId,stepStatus:{...task.stepStatus,[body.stepId]:"in-progress"},changeRequest:{stepId:body.stepId,note}};
   }else return json({},400);
 }
 const version=randomUUID();
 task={...task,sharedVersion:version,updatedAt:new Date().toISOString(),audit:[...task.audit,{id:version,at:new Date().toISOString(),actor:user.name,role:submit?"worker":"reviewer",action:submit?"Submitted for review":body.action==="return"?"Changes requested":"Report approved",detail:task.changeRequest?.note,humanConfirmation:true}]};
 const record={owner,worker:old?.record.worker||user.name,version,task};
 try{await put(path,JSON.stringify(record),{access:"private",addRandomSuffix:false,allowOverwrite:!!old,ifMatch:old?.etag});}catch{return json({error:"Could not save. Refresh and try again."},409);}
 return json(record);
}

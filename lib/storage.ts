import * as blob from "@vercel/blob";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Only the loopback development server opts in. Production keeps private Blob storage.
function directory() {
  return process.env.NODE_ENV === "development" ? process.env.KAARYA_LOCAL_DATA : undefined;
}
function filename(root: string, key: string) {
  if (!/^(?:profiles|accounts|reports\/[a-f0-9]{64})\/[a-zA-Z0-9_-]{1,100}\.json$/.test(key))
    throw new Error("Invalid local record");
  return join(root,key.replaceAll("/","."));
}
function read(file: string) {
  try {
    const body = readFileSync(file,"utf8");
    return {body,etag:createHash("sha256").update(body).digest("hex")};
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
export async function get(key:string, options:{access:"private";useCache:false}) {
  const root=directory();
  if (!root) return blob.get(key,options);
  const record=read(filename(root,key));
  return record ? {stream:new Response(record.body).body,blob:{etag:record.etag}} : null;
}
export async function put(key:string,body:string,options:{access:"private";addRandomSuffix:false;allowOverwrite:boolean;ifMatch?:string}) {
  const root=directory();
  if(!root) return blob.put(key,body,options);
  mkdirSync(root,{recursive:true,mode:0o700});
  const file=filename(root,key);
  // No await between the version check and atomic replacement on this single local server.
  const old=read(file);
  if ((old && !options.allowOverwrite) || (options.ifMatch && old?.etag!==options.ifMatch))
    throw Object.assign(new Error("Record changed"),{name:"PreconditionFailed"});
  const tmp=join(root,randomUUID()+".tmp");
  writeFileSync(tmp,body,{flag:"wx",mode:0o600});
  try { renameSync(tmp,file); } catch(error) { unlinkSync(tmp); throw error; }
}
export async function list(options:{prefix:string;cursor?:string;limit:number}) {
  const root=directory();
  if(!root) return blob.list(options);
  mkdirSync(root,{recursive:true,mode:0o700});
  const keys=readdirSync(root).filter(f=>/^reports\.[a-f0-9]{64}\.[\w-]+\.json$/.test(f))
    .map(f=>f.replace(".","/").replace(".","/"))
    .filter(k=>k.startsWith(options.prefix)&&k>(options.cursor??"")).sort();
  const blobs=keys.slice(0,options.limit).map(pathname=>({pathname,etag:read(filename(root,pathname))?.etag}));
  return {blobs,hasMore:keys.length>blobs.length,cursor:blobs.at(-1)?.pathname};
}

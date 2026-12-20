import "server-only";
import {cache} from "react";
import { get } from "@vercel/blob";
export const questions = [
 {key:"profession", title:"What kind of work do you do?", choices:["Maintenance technician","Site inspector","Field operator","Other field work"]},
 {key:"language", title:"Which language should the copilot use?", choices:["Hindi","English","Tamil","Telugu","Bengali","Marathi","Gujarati","Kannada","Malayalam","Punjabi"]},
 {key:"input", title:"How do you prefer to record observations?", choices:["Speak a note","Type a note"]},
 {key:"guidance", title:"How much guidance would you like?", choices:["Guide me step by step","Keep it brief"]}
] as const;
export type Profile = Record<typeof questions[number]["key"], string> & {displayName?:string};
export const profileFor=cache(async (id:string):Promise<Profile|null>=>{
 const result=await get("profiles/"+id+".json",{access:"private",useCache:false});
 return result?.stream ? await new Response(result.stream).json() : null;
});

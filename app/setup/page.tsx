import {redirect} from "next/navigation";
import {currentWorker} from "@/lib/account";
import {profileFor,questions} from "@/lib/worker-profile";
import { put } from "@vercel/blob";
import {Brand} from "@/components/Brand";
export default async function Setup(){
 const worker=currentWorker();
 if(!worker) redirect("/login");
 if(await profileFor(worker.id)) redirect("/app");
 async function save(form:FormData){
   "use server";
   const account=currentWorker();
   if(!account) redirect("/login");
   const entries=questions.map(q=>{
     const answer=String(form.get(q.key)||"");
     if(!(q.choices as readonly string[]).includes(answer)) throw new Error("Choose an answer for each question.");
     return [q.key,answer];
   });
   await put("profiles/"+account.id+".json",JSON.stringify(Object.fromEntries(entries)),{access:"private",allowOverwrite:true,addRandomSuffix:false});
   redirect("/app");
 }
 return <main className="worker-setup"><Brand/><h1>Set up your workspace</h1><p>Four quick choices to tailor your field checklist.</p><form action={save}>{questions.map((q,i)=><fieldset key={q.key}><legend>{i+1}. {q.title}</legend><div>{q.choices.map(choice=><label key={choice}><input type="radio" name={q.key} value={choice} required/>{choice}</label>)}</div></fieldset>)}<button className="worker-button">Open my workspace →</button></form></main>;
}

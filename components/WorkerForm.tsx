import {revalidatePath} from "next/cache";
import {redirect} from "next/navigation";
import {currentWorker} from "@/lib/account";
import {profileFor,questions} from "@/lib/worker-profile";
import { put } from "@vercel/blob";
import {Brand} from "@/components/Brand";
export default async function WorkerForm({editing=false}:{editing?:boolean}){
 const worker=currentWorker();
 if(!worker) redirect("/login");
 const profile=await profileFor(worker.id);
 if(profile && !editing) redirect("/app");
 async function save(form:FormData){
   "use server";
   const account=currentWorker();
   if(!account) redirect("/login");
   const entries=questions.map(q=>{
     const answer=String(form.get(q.key)||"");
     if(!(q.choices as readonly string[]).includes(answer)) throw new Error("Choose an answer for each question.");
     return [q.key,answer];
   });
   const displayName=editing?String(form.get("displayName")||"").trim():account.name;
   if(!displayName || displayName.length>80) throw new Error("Enter a name of up to 80 characters.");
   await put("profiles/"+account.id+".json",JSON.stringify({...Object.fromEntries(entries),displayName}),{access:"private",allowOverwrite:true,addRandomSuffix:false});
   revalidatePath("/app","layout");
   redirect("/app");
 }
 return <main className="worker-setup">{!editing&&<Brand/>}<h1>{editing?"My profile":"Set up your workspace"}</h1><p>{editing?"Update your name and work preferences.":"Four quick choices to tailor your field checklist."}</p><form action={save}>{editing&&<label className="profile-name">Display name<input name="displayName" defaultValue={profile?.displayName||worker.name} required maxLength={80}/></label>}{questions.map((q,i)=><fieldset key={q.key}><legend>{i+1}. {q.title}</legend><div>{q.choices.map(choice=><label key={choice}><input type="radio" name={q.key} value={choice} defaultChecked={profile?.[q.key]===choice} required/>{choice}</label>)}</div></fieldset>)}<button className="worker-button">{editing?"Save changes":"Open my workspace →"}</button></form></main>;
}

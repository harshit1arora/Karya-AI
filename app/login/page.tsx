import { ThemeSwitch } from "@/components/ThemeSwitch";
import { GoogleSignIn } from "@/components/GoogleSignIn";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, Mic, Camera, ClipboardCheck } from "lucide-react";
import { currentWorker } from "@/lib/account";
import { Brand } from "@/components/Brand";

const errors: Record<string,string> = { google: "Google sign-in is unavailable. Use email and password to continue.", fields: "Check your details and try again.", exists: "An account already uses this email. Choose Log in.", credentials: "Check your email and password and try again.", service: "Sign-in is temporarily unavailable. Please try again." };
export default async function Login(props: { searchParams: Promise<{ mode?: string; error?: string }> }) {
  const searchParams=await props.searchParams;
  if (await currentWorker()) redirect("/app");
  const signup = searchParams.mode === "signup";
  return <main className="entry"><ThemeSwitch/><Link href="/" className="absolute left-4 top-4 z-10 flex items-center gap-2 rounded-full bg-black/80 px-4 py-2 text-sm font-semibold text-white"><ArrowLeft size={17}/>Back to home</Link><div className="entry-frame"><aside className="field-cover"><Brand/><div className="cover-story"><div className="voice-strip" aria-hidden>{[12,24,38,21,54,76,42,61,28,47,72,96,54,32,61,82,44,25,50,31,16].map((v,i)=><i key={i} style={{height:v+"%"}}/>)}</div><h2>Fieldwork, one step at a time.</h2><p>Speak your notes, capture evidence and finish your checklist in one place.</p></div><div className="cover-icons" aria-hidden><Mic/><Camera/><ClipboardCheck/></div></aside>
  <section className="entry-form"><div className="mobile-brand"><Brand/></div><div className="switcher">{[["login","Log in"],["signup","Sign up"]].map(([mode,label])=><Link key={mode} href={"/login?mode="+mode} aria-current={(signup ? "signup":"login")===mode?"page":undefined}>{label}</Link>)}</div>
  <h1>{signup?"Create your account":"Welcome back"}</h1><p>{signup?"Set up your worker workspace.":"Log in to pick up your next task."}</p>
  <form action="/api/account" method="post" className="guest-entry"><input type="hidden" name="mode" value="guest"/><button className="worker-button" style={{width:"100%",justifyContent:"center"}}>Try it now as a guest <ArrowRight size={18}/></button><small style={{display:"block",marginTop:8,color:"var(--muted)"}}>No sign-up. Opens a private practice workspace with the voice copilot.</small></form>
  <div style={{display:"flex",alignItems:"center",gap:10,margin:"18px 0",color:"var(--muted)",fontSize:12}}><span style={{flex:1,height:1,background:"var(--line)"}}/>or use an account<span style={{flex:1,height:1,background:"var(--line)"}}/></div>
  {process.env.GOOGLE_CLIENT_ID && <GoogleSignIn id={process.env.GOOGLE_CLIENT_ID.trim()}/>}
  <form action="/api/account" method="post" key={signup?"signup":"login"}><input type="hidden" name="mode" value={signup?"signup":"login"}/>{signup&&<label>Your name<input autoComplete="name" name="name" required maxLength={80}/></label>}
  <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254}/></label><label>Password<input type="password" name="password" autoComplete={signup?"new-password":"current-password"} required minLength={signup?10:1} maxLength={256}/></label>{signup&&<small>Use at least 10 characters.</small>}
  {searchParams.error&&<p role="alert" className="text-critical">{errors[searchParams.error]}</p>}<button className="worker-button">{signup?"Create account":"Log in"}<ArrowRight size={18}/></button></form></section></div></main>;
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, AudioLines, Camera, Check, ClipboardCheck, Mic } from "lucide-react";
import { currentWorker } from "@/lib/account";
import { Brand } from "@/components/Brand";
export default function Home() {
  if (currentWorker()) redirect("/app");
  return <main className="public-home"><header><Link href="/"><Brand/></Link><nav><a href="#workflow">How it works</a><Link href="/login">Log in</Link><Link className="worker-button" href="/login?mode=signup">Sign up <ArrowRight size={15}/></Link></nav></header>
  <section className="landing-hero"><div className="hero-inner"><article><h1>Finish fieldwork<br/>in your language.</h1><p>Speak your readings, add a photo and follow your checklist. Karya keeps the evidence with the task.</p><div className="hero-actions"><Link className="worker-button" href="/login"><Mic size={17}/>Log in to work</Link><Link className="outline-action" href="/login?mode=signup">Create account <ArrowRight size={16}/></Link></div></article>
  <aside className="voice-demo" aria-label="Example field note"><div className="demo-label"><AudioLines size={17}/> Field note <span>Example</span></div><div className="demo-wave" aria-hidden>{Array.from({length:50},(_,i)=><i key={i} style={{height:12+Math.abs(Math.sin(i*2.1)*Math.cos(i*.14))*65}}/>)}</div><small>Worker transcript</small><blockquote>“Motor ka temperature seventy-eight degrees hai.”</blockquote><footer><Check size={15}/> Motor temperature <b>78 °C</b></footer></aside></div></section>
  <section className="landing-steps" id="workflow"><h2>How it works</h2><div>{[[Mic,"Speak a field note","Record your observations in the voice copilot."],[Camera,"Capture evidence","Attach a photo to the checklist step."],[ClipboardCheck,"Submit for review","Check missing details before handing off your work."]].map(([Item,title,description])=>{const Icon=Item as typeof Mic;return <article key={String(title)}><Icon size={22}/><h3>{String(title)}</h3><p>{String(description)}</p></article>})}</div></section></main>;
}

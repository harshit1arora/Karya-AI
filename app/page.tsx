import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, AudioLines, Check, Mic } from "lucide-react";
import { currentWorker } from "@/lib/account";
import { FloatingNav } from "@/components/FloatingNav";
import { FieldPreview } from "@/components/FieldPreview";
import { ProductGuide } from "@/components/ProductGuide";
export default function Home() {
  if (currentWorker()) redirect("/app");
  return <><div id="page-top" tabIndex={-1}/><FloatingNav/><main className="public-home">
  <section className="landing-hero"><div className="hero-inner"><article><h1>Finish fieldwork<br/>in your language.</h1><p>Speak your readings, add a photo and follow your checklist. Karya keeps the evidence with the task.</p><div className="hero-actions"><Link className="worker-button" href="/login"><Mic size={17}/>Log in to work</Link><Link className="outline-action" href="/login?mode=signup">Create account <ArrowRight size={16}/></Link></div></article>
  <aside className="voice-demo" aria-label="Example field note"><div className="demo-label"><AudioLines size={17}/> Field note <span>Example</span></div><div className="demo-wave" aria-hidden>{Array.from({length:50},(_,i)=><i key={i} style={{height:12+Math.abs(Math.sin(i*2.1)*Math.cos(i*.14))*65}}/>)}</div><small>Worker transcript</small><blockquote>“Motor ka temperature seventy-eight degrees hai.”</blockquote><footer><Check size={15}/> Motor temperature <b>78 °C</b></footer></aside></div></section>
  <FieldPreview/><ProductGuide/></main></>;
}

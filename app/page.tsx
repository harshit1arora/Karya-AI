import { LiveFieldNote } from "@/components/LiveFieldNote";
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
  <section className="landing-hero"><div className="hero-inner"><article><h1>Finish fieldwork<br/>in your language.</h1><p>Speak your readings, add a photo and follow your checklist. Karya keeps the evidence with the task.</p><div className="hero-actions"><form action="/api/account" method="post"><input type="hidden" name="mode" value="guest"/><button className="worker-button"><Mic size={17}/>Try the voice copilot</button></form><Link className="outline-action" href="/login">Log in <ArrowRight size={16}/></Link></div><p style={{marginTop:12,fontSize:13,opacity:.75}}>No sign-up needed · Hindi, English, Hinglish + 8 Indian languages · powered by Sarvam AI</p></article>
  <LiveFieldNote/></div></section>
  <FieldPreview/><ProductGuide/></main></>;
}

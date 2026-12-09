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
  <section className="landing-hero"><div className="hero-inner"><article><h1>Finish fieldwork<br/>in your language.</h1><p>Speak your readings, add a photo and follow your checklist. Karya keeps the evidence with the task.</p><div className="hero-actions"><Link className="worker-button" href="/login"><Mic size={17}/>Log in to work</Link><Link className="outline-action" href="/login?mode=signup">Create account <ArrowRight size={16}/></Link></div></article>
  <LiveFieldNote/></div></section>
  <FieldPreview/><ProductGuide/></main></>;
}

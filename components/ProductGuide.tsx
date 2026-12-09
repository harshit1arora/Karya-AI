import Link from "next/link";
import { ArrowRight, ArrowUp, AudioLines, Camera, ClipboardCheck, FileSearch, ListChecks, MessagesSquare, ScanLine, ShieldCheck } from "lucide-react";
import { Brand } from "./Brand";
const steps = [
 {icon:ListChecks,title:"Open a task",text:"Choose an assigned inspection. The checklist shows which readings and photos to collect."},
 {icon:AudioLines,title:"Describe what you see",text:"Speak a reading or type a note. Keep the original observation alongside the extracted value."},
 {icon:Camera,title:"Check the evidence",text:"Add a photo. If the gauge is hard to read, capture it again while you’re still on site."},
 {icon:ClipboardCheck,title:"Hand it over",text:"Send the dossier for review with missing fields and conflicting observations in view."}
];
const questions=[
 ["What do I need to start?", "Create a worker account, open your dashboard and choose a task. Allow microphone or camera access when you want to record evidence."],
 ["Can I type a note instead of speaking?", "Yes. Open the copilot and enter your observation as text."],
 ["Can I mix Hindi and English?","Yes. You can speak a code-mixed field note and check the transcript before moving on. Typed notes are also available."],
 ["What happens if two readings disagree?","The workspace flags the conflict. Open the linked evidence, confirm the supported reading or leave the question for the reviewer."],
 ["Where is my task progress saved?","Task progress and captured evidence stay in the browser where you worked. Return to the same browser and worker account to continue."],
 ["Who signs off on the inspection?","A qualified reviewer examines the dossier and records the conclusion. The worker can flag a safety or technical question for review."],
];
export function ProductGuide(){
 return <>
 <section id="workflow" className="product-section"><small className="section-label">How it works</small><h2>From site visit to sign-off.</h2><div className="workflow-grid">{steps.map(({icon:Icon,title,text},i)=><article key={title}><div><Icon size={21}/><small>0{i+1}</small></div><h3>{title}</h3><p>{text}</p></article>)}</div></section>
 <section id="features" className="feature-band"><div className="product-section"><small className="section-label">Inside the copilot</small><h2>Keep the evidence with the reading.</h2><div className="feature-grid">{[{icon:MessagesSquare,title:"Voice guidance",text:"Listen to the prompt for the current step and record a reply in your working language."},{icon:ScanLine,title:"Photo capture",text:"Check image quality before you leave the equipment. A retake stays linked to the original observation."},{icon:FileSearch,title:"Field validation",text:"See which required values are missing and where the logbook and spoken notes disagree."},{icon:ShieldCheck,title:"Expert review",text:"Hand a reviewer the exact open question, the evidence and the decisions already recorded."}].map(({icon:Icon,title,text})=><article key={title}><Icon size={22}/><h3>{title}</h3><p>{text}</p></article>)}</div></div></section>
 <section className="product-section review-story"><div className="field-photo" role="img" aria-label="Industrial fieldwork"/><article><small className="section-label">Worker and reviewer</small><h2>When a reading needs a second look.</h2><p>A motor sounds unusual. The worker records the noise, photographs the gauge and flags the discrepancy. The reviewer gets both observations with the question that needs a decision.</p><Link href="/login" className="text-link">Open your workspace <ArrowRight size={16}/></Link></article></section>
 <section id="faq" className="product-section faq-section"><div><small className="section-label">FAQ</small><h2>Questions field workers ask.</h2></div><div>{questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
 <section className="signup-band"><div><h2>Ready for your next inspection?</h2><Link className="worker-button" href="/login?mode=signup">Create a worker account <ArrowRight size={17}/></Link></div></section>
 <footer className="site-footer"><div><Brand/><p>Voice and vision for fieldwork.</p></div><nav aria-label="Product links"><strong>Explore</strong><a href="#preview">Workspace preview</a><a href="#workflow">How it works</a><a href="#features">Features</a><a href="#faq">FAQ</a></nav><nav aria-label="Account links"><strong>Workspace</strong><Link href="/login">Log in</Link><Link href="/login?mode=signup">Create account</Link></nav><a className="footer-up" href="#page-top"><ArrowUp size={16}/>Back to top</a></footer></>;
}

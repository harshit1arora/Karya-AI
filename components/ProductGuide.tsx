import { ReviewExamples } from "./ReviewExamples";
import { WorkflowGallery } from "./WorkflowGallery";
import Link from "next/link";
import { ArrowRight, ArrowUp } from "lucide-react";
import { Brand } from "./Brand";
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
 <WorkflowGallery/>
 <ReviewExamples/>
 <section id="faq" className="product-section faq-section"><div><small className="section-label">FAQ</small><h2>Questions field workers ask.</h2></div><div>{questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
 <section className="signup-band"><div><h2>Ready for your next inspection?</h2><Link className="worker-button" href="/login?mode=signup">Create a worker account <ArrowRight size={17}/></Link></div></section>
 <footer className="site-footer"><div><Brand/><p>Voice and vision for fieldwork.</p></div><nav aria-label="Product links"><strong>Explore</strong><a href="#preview">Workspace preview</a><a href="#workflow">How it works</a><a href="#features">Features</a><a href="#faq">FAQ</a></nav><nav aria-label="Account links"><strong>Workspace</strong><Link href="/login">Log in</Link><Link href="/login?mode=signup">Create account</Link></nav><a className="footer-up" href="#page-top"><ArrowUp size={16}/>Back to top</a></footer></>;
}

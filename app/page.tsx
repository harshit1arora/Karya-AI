import { CompanionPreview } from "@/components/CompanionPreview";
import Link from "next/link";
import { ArrowRight, Mic } from "lucide-react";
import { FloatingNav } from "@/components/FloatingNav";
import { FieldPreview } from "@/components/FieldPreview";
import { ProductGuide } from "@/components/ProductGuide";
export default async function Home() {
  return (
    <>
      <div id="page-top" tabIndex={-1} />
      <FloatingNav />
      <main className="public-home">
        <section className="landing-hero">
          <div className="hero-inner">
            <article>
              <div className="hero-kicker">Voice &amp; vision copilot</div>
              <h1>
                Talk through
                <br />
                your work.
              </h1>
              <p>
                Choose your profession. Talk to your companion, share photos and check your notes before expert review.
              </p>
              <div className="hero-actions">
                <form style={{margin:0}} action="/api/account" method="post">
                  <input type="hidden" name="mode" value="guest" />
                  <input type="hidden" name="start" value="setup" />
                  <button className="worker-button">
                    <Mic size={17} />
                    Try the voice copilot
                  </button>
                </form>
                <Link className="outline-action" href="/login">
                  Log in <ArrowRight size={16} />
                </Link>
              </div>
              <p style={{ marginTop: 12, fontSize: 13 }}>
                No sign-up needed · Speak in Hindi, English or Hinglish
              </p>
            </article>
            <CompanionPreview />
          </div>
        </section>
        <FieldPreview />
        <ProductGuide />
      </main>
    </>
  );
}

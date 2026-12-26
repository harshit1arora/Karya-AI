import { ThemeSwitch } from "@/components/ThemeSwitch";
import { GoogleSignIn } from "@/components/GoogleSignIn";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { currentWorker } from "@/lib/account";
import { AccessPortrait, PasswordField } from "@/components/Account";
import { Brand } from "@/components/Brand";

const errors: Record<string, string> = {
  google: "Google sign-in is unavailable. Use email and password to continue.",
  fields: "Check your details and try again.",
  exists: "An account already uses this email. Choose Log in.",
  credentials: "Check your email and password and try again.",
  service: "Sign-in is temporarily unavailable. Please try again.",
};
export default async function Login(props: {
  searchParams: Promise<{ mode?: string; error?: string }>;
}) {
  const searchParams = await props.searchParams;
  if (await currentWorker()) redirect("/app");
  const signup = searchParams.mode === "signup";
  const mode = signup ? "signup" : "login";
  const google = process.env.GOOGLE_CLIENT_ID?.trim();
  return (
    <main className="space-shell ka-access">
      <header className="space-header">
        <Link href="/" className="space-brand" aria-label="Kaarya AI home">
          <Brand />
        </Link>
        <div>
          <ThemeSwitch />
          <Link href="/" className="space-link">
            <ArrowLeft size={17} />
            Home
          </Link>
        </div>
      </header>
      <div className="ka-gate">
        <AccessPortrait />
        <section className="ka-login">
          <nav aria-label="Account access">
            {[
              ["login", "Log in"],
              ["signup", "Sign up"],
            ].map(([id, label]) => (
              <Link
                key={id}
                href={"/login?mode=" + id}
                aria-current={mode === id ? "page" : undefined}
              >
                {label}
              </Link>
            ))}
          </nav>
          <h1>{signup ? "Create your account" : "Welcome back"}</h1>
          <p>
            {signup
              ? "Choose your profession and companion next."
              : "Log in to continue your work."}
          </p>
          {searchParams.error && (
            <p role="alert">
              {Object.hasOwn(errors, searchParams.error)
                ? errors[searchParams.error]
                : errors.fields}
            </p>
          )}
          {google && (
            <>
              <div className="ka-google">
                <GoogleSignIn id={google} />
              </div>
              <div className="ka-divider">or use email</div>
            </>
          )}
          <form action="/api/account" method="post" key={mode}>
            <input type="hidden" name="mode" value={mode} />
            {signup && (
              <label>
                Your name
                <input
                  autoComplete="name"
                  name="name"
                  required
                  maxLength={80}
                />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
              />
            </label>
            <PasswordField signup={signup} />
            <button className="space-action">
              {signup ? "Create account" : "Log in"}
              <ArrowRight size={18} />
            </button>
          </form>
          <form action="/api/account" method="post" className="ka-guest">
            <input type="hidden" name="mode" value="guest" />
            <button>
              Try it now as a guest <ArrowRight size={16} />
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

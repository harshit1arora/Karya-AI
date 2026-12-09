import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: "KAARYA AI — Every worker. Every language. Every task.",
  description:
    "Multilingual voice & vision copilot that guides frontline workers through a prescribed task, captures evidence, validates observations and produces a review-ready dossier. AI assists; qualified humans decide.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f8fc" },
    { media: "(prefers-color-scheme: dark)", color: "#070b16" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased">
        {/* Apply the saved theme before first paint so dark mode never flashes white. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var raw=localStorage.getItem('kaarya-ai-v1');var s=raw?JSON.parse(raw):{};var t=(s.state||s).theme||'light';var el=document.documentElement;if(t==='dark'){el.classList.add('dark')}el.style.colorScheme=t;}catch(e){}})();",
          }}
        />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

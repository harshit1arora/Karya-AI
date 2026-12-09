import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource-variable/inter-tight/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "./worker.css";
import "./reference.css";
import "./product.css";
import "./screens.css";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: "KAARYA AI â€” Every worker. Every language. Every task.",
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
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

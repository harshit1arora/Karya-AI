"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, LogOut } from "lucide-react";
import { Brand } from "@/components/Brand";
import { NAV } from "@/lib/nav";
import { t } from "@/lib/i18n";
import { useAppStore } from "@/store/useAppStore";

export function AppShell({ children, name }: { children: React.ReactNode; name: string }) {
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const lang = useAppStore(s=>s.voice.lang);
  useEffect(()=>{ menu.current?.removeAttribute("open"); },[path]);
  return <><header className="worker-header no-print"><div><Link href="/app"><Brand/></Link><nav aria-label="Workspace">{[["/app","Home"],["/app/tasks","Tasks"]].map(([url,label])=><Link key={url} href={url} aria-current={path===url?"page":undefined}>{label}</Link>)}
  <details ref={menu} onKeyDown={e=>{if(e.key==="Escape"){menu.current?.removeAttribute("open");menu.current?.querySelector("summary")?.focus();}}}><summary>More <ChevronDown size={14}/></summary><div className="worker-menu"><strong>{name}</strong>{NAV.slice(2).map(({href,key,icon:Icon})=><Link href={href} key={href}><Icon size={16}/>{t(key,lang)}</Link>)}<form method="post" action="/api/logout"><button><LogOut size={16}/>Log out</button></form></div></details></nav></div></header><aside className="work-rail no-print"><Link href="/app"><Brand/></Link><nav aria-label="Worker tools">{NAV.slice(0,4).map(({href,key,icon:Icon})=><Link key={href} href={href} aria-current={path===href?"page":undefined}><Icon size={17}/>{t(key,lang)}</Link>)}</nav><Link className="rail-settings" href="/app/settings">Settings</Link></aside><main className="work-content mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-8 lg:py-10">{children}</main></>;
}

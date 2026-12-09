import { FloatingNav } from "@/components/FloatingNav";
export function AppShell({ children, name }: { children: React.ReactNode; name: string }) {
 return <><FloatingNav worker={name}/><main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-8 lg:py-10">{children}</main></>;
}

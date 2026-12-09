import { redirect } from "next/navigation";
import { currentWorker } from "@/lib/account";
import { AppShell } from "@/components/shell/AppShell";
export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const worker = currentWorker();
  if (!worker) redirect("/login");
  return <AppShell name={worker.name}>{children}</AppShell>;
}

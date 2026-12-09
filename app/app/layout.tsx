import {canReview} from "@/lib/report-access";
import { redirect } from "next/navigation";
import { currentWorker } from "@/lib/account";
import { AppShell } from "@/components/shell/AppShell";
import {profileFor} from "@/lib/worker-profile";
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const worker = currentWorker();
  if (!worker) redirect("/login");
  const profile=await profileFor(worker.id);
  if (!profile) redirect("/setup");
  return <AppShell reviewer={canReview(worker)} name={profile.displayName || worker.name} profile={profile} id={worker.id}>{children}</AppShell>;
}

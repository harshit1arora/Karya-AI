import {completeProfile} from "@/lib/professions";
import {canReview} from "@/lib/report-access";
import { redirect } from "next/navigation";
import { currentWorker } from "@/lib/account";
import { AppShell } from "@/components/shell/AppShell";
import {profileFor} from "@/lib/worker-profile";
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const worker = await currentWorker();
  if (!worker) redirect("/login");
  const profile=await profileFor(worker.id);
  if (!profile||!completeProfile(profile)) redirect("/setup");
  const number=process.env.BOLNA_INBOUND_NUMBER?.trim();
  return <AppShell callNumber={number&&/^\+[1-9]\d{6,14}$/.test(number)?number:undefined} reviewer={canReview(worker)} name={profile.displayName || worker.name} profile={profile} id={worker.id}>{children}</AppShell>;
}

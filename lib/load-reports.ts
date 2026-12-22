import { workspaceId } from "./workspace-key";
import type { Task } from "./types";
export async function loadReports(
  queue: boolean,
  tags = new Map<string, string>(),
) {
  const rows: { owner: string; worker: string; version: string; task: Task }[] =
    [];
  let cursor = "";
  const updates = new Map<string, string>();
  do {
    const r = await fetch(
      "/api/reports?" +
        new URLSearchParams({ queue: queue ? "1" : "0", cursor }),
      {
        cache: "no-store",
        headers: {
          "x-workspace": workspaceId,
          ...(tags.has(cursor) ? { "If-None-Match": tags.get(cursor)! } : {}),
        },
      },
    );
    if (!r.ok) throw Error("Report sync failed");
    const page = await r.json();
    if (page.invalid) console.warn("Skipped a malformed report.");
    if (page.record) {
      if (!queue || page.record.task.state === "Expert Review")
        rows.push(page.record);
      if (page.etag) updates.set(cursor, page.etag);
    }
    cursor = page.next;
  } while (cursor);
  updates.forEach((v, k) => tags.set(k, v));
  return rows;
}

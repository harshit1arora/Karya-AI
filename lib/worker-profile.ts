import "server-only";
import { cache } from "react";
import { get } from "../lib/storage";
import type { Profile } from "./professions";
export type { Profile } from "./professions";
export const profileFor = cache(async (id: string): Promise<Profile | null> => {
  const result = await get("profiles/" + id + ".json", {
    access: "private",
    useCache: false,
  });
  return result?.stream ? await new Response(result.stream).json() : null;
});

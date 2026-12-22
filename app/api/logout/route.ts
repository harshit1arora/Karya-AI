import { cookies } from "next/headers";
import { NextResponse } from "next/server";
export async function POST(req: Request) {
  if (req.headers.get("origin") !== new URL(req.url).origin) return new Response(null,{status:403});
  (await cookies()).delete("worker_session");
  (await cookies()).delete("worker_space");
  return NextResponse.redirect(new URL("/login",req.url),303);
}

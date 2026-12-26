import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  if (!process.env.NEXT_PUBLIC_BACKEND_URL) return NextResponse.next();
  const path = request.nextUrl.pathname;
  if (path === "/app/live" || path.startsWith("/app/live/") ||
      path === "/app/settings" || path === "/app/profile" || path.startsWith("/app/profile/")) return NextResponse.next();
  const destination = request.nextUrl.clone();
  destination.pathname = "/app/live";
  destination.search = "";
  return NextResponse.redirect(destination);
}

export const config = { matcher: ["/app", "/app/:path*"] };

import { NextResponse, type NextRequest } from "next/server";

/**
 * With a database this is somebody's own installation: the first page is the
 * sign-in page, not the website of the project. The static site has no middleware.
 */
export function middleware(req: NextRequest) {
  if (!process.env.DATABASE_URL) return NextResponse.next();
  return req.nextUrl.pathname === "/" ? NextResponse.rewrite(new URL("/demo", req.url)) : NextResponse.redirect(new URL("/", process.env.APP_URL ?? req.url));
}

export const config = { runtime: "nodejs", matcher: ["/", "/nl", "/tr"] };

import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/** Student pages that need a signed-in user (optimistic check; the server re-verifies). */
const PROTECTED = [
  "/dashboard",
  "/scenarios",
  "/session",
  "/sessions",
  "/progress",
  "/settings",
  "/billing",
];

/** Files every mode may serve (icons, manifest). */
const SHARED_ASSETS =
  /^\/(favicon\.ico|icon\.svg|apple-icon\.png|manifest\.webmanifest|icons\/.*|.*\.(png|svg|ico|webp))$/;

const isAdminPath = (p: string) =>
  p === "/admin" || p.startsWith("/admin/") || p === "/api/admin" || p.startsWith("/api/admin/");

const notFound = () =>
  new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain" } });

/**
 * Splits one build into two apps. With APP_MODE=admin (the admin container on the LAN) only the
 * admin panel, its API, health and static assets are served. Otherwise the admin panel does not
 * exist. Admin routes also check the mode themselves, so this is not the only line of defence.
 */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const adminMode = process.env.APP_MODE?.trim().toLowerCase() === "admin";

  if (adminMode) {
    if (path === "/") return NextResponse.redirect(new URL("/admin", request.url));
    if (isAdminPath(path) || path === "/api/health" || SHARED_ASSETS.test(path)) {
      return NextResponse.next();
    }
    return notFound();
  }

  if (isAdminPath(path)) return notFound();

  if (PROTECTED.some((p) => path === p || path.startsWith(`${p}/`)) && !getSessionCookie(request)) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Everything except Next's own build assets.
  matcher: ["/((?!_next/static|_next/image).*)"],
};

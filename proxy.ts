import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

const PUBLIC_PATHS = ["/login", "/forgot-password", "/auth/confirm", "/api/cron"];
// Signed in with a password but not yet the second factor: only these pages.
const AAL1_PATHS = ["/mfa", "/set-password", "/auth/signout"];
const ACTIVITY_COOKIE = "thrive_active";
const IDLE_MS = Number(process.env.IDLE_TIMEOUT_MINUTES || 30) * 60_000;

const startsWith = (path: string, list: string[]) => list.some((p) => path === p || path.startsWith(p + "/"));

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const redirect = (path: string) => {
    const url = request.nextUrl.clone();
    const [pathname, query] = path.split("?");
    url.pathname = pathname;
    url.search = query ? `?${query}` : "";
    const r = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  // Validates the session with Supabase and refreshes it if needed.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;

  if (!user) {
    if (startsWith(path, PUBLIC_PATHS)) return response;
    return redirect("/login");
  }

  // Sign out after a period without activity.
  const last = Number(request.cookies.get(ACTIVITY_COOKIE)?.value || 0);
  if (last && Date.now() - last > IDLE_MS && !path.startsWith("/auth/")) {
    await supabase.auth.signOut();
    const r = redirect("/login?reason=timeout");
    r.cookies.delete(ACTIVITY_COOKIE);
    return r;
  }

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const hasSecondFactor = aal?.currentLevel === "aal2";

  let result: NextResponse = response;
  if (!hasSecondFactor && !startsWith(path, AAL1_PATHS) && !startsWith(path, PUBLIC_PATHS)) {
    result = redirect("/mfa");
  } else if (hasSecondFactor && (path === "/login" || path === "/mfa")) {
    result = redirect("/");
  }

  result.cookies.set(ACTIVITY_COOKIE, String(Date.now()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  return result;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};

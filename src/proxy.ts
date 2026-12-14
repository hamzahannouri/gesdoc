import { NextResponse, type NextRequest } from "next/server";

// Vérification optimiste: pas de cookie de session -> page de connexion.
// La vraie vérification (signature, utilisateur actif, cabinet) se fait dans requireUser().
const PUBLIC = ["/", "/login", "/register"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC.includes(pathname)) return NextResponse.next();
  if (!request.cookies.has("gesdoc_session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|.*\\.(?:png|jpg|svg|ico|webp)$).*)"],
};

import "server-only";
import { NextResponse } from "next/server";
import { getViewer, type Viewer } from "@/features/identity/server/viewer";

export function jsonError(status: number, message: string, headers?: HeadersInit) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

const MAX_BODY_BYTES = 32 * 1024;

/**
 * Common checks of every assistant endpoint: same-origin request, signed-in user, client role.
 * Authorisation is decided here, on the server, from the session, never from anything the model
 * or the request body says. Returns the viewer or the response to send.
 */
export async function authorizeAssistantRequest(request: Request): Promise<{ viewer: Viewer } | { response: NextResponse }> {
  // Cookie-authenticated POST: accept only requests that come from this same site.
  const origin = request.headers.get("origin");
  if (origin) {
    let sameSite = false;
    try {
      sameSite = new URL(origin).host === new URL(request.url).host;
    } catch {
      sameSite = false;
    }
    if (!sameSite) return { response: jsonError(403, "Origem não permitida.") };
  }

  const viewer = await getViewer();
  if (!viewer) return { response: jsonError(401, "Entre na sua conta para usar o assistente.") };
  if (viewer.role !== "client") return { response: jsonError(403, "O assistente é para contratantes.") };
  return { viewer };
}

/** Reads a small JSON body or answers with the right error. */
export async function readJson(request: Request): Promise<{ body: unknown } | { response: NextResponse }> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY_BYTES) return { response: jsonError(413, "Pedido grande demais.") };
  try {
    return { body: await request.json() };
  } catch {
    return { response: jsonError(400, "Pedido inválido.") };
  }
}

/** A short, stable, non-reversible reference of a user for logs (never the id or the e-mail). */
export async function userRef(id: string): Promise<string> {
  const data = new TextEncoder().encode(id);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Buffer.from(digest).toString("hex").slice(0, 12);
}

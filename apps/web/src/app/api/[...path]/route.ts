import { fetchWithRetry } from "@/lib/fetch-with-retry";
import { apiCacheControl } from "@/lib/api-cache-control";
import { resolveApiProxyTarget } from "@/lib/api-proxy-target";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "transfer-encoding",
  "upgrade",
  "host",
  "content-length",
]);

async function proxy(request: Request, pathSegments: string[]): Promise<Response> {
  let targetBase: string;
  try {
    targetBase = resolveApiProxyTarget();
  } catch (err) {
    const message = err instanceof Error ? err.message : "API proxy misconfigured";
    return Response.json({ error: message }, { status: 500 });
  }

  const incoming = new URL(request.url);
  const upstreamPath = `/api/${pathSegments.map(encodeURIComponent).join("/")}`;
  const upstreamUrl = `${targetBase}${upstreamPath}${incoming.search}`;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });

  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: "manual",
  };

  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }

  let upstream: Response;
  try {
    upstream = await fetchWithRetry(upstreamUrl, init);
  } catch (err) {
    console.error("API proxy could not reach the server", upstreamUrl.split("?")[0], err);
    return Response.json(
      { error: { message: "The server is busy. Please try again in a moment." } },
      { status: 502, headers: { "cache-control": "no-store" } }
    );
  }
  const outHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase())) {
      outHeaders.set(key, value);
    }
  });

  outHeaders.set(
    "cache-control",
    apiCacheControl(request.method, upstream.headers.get("cache-control"))
  );

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outHeaders,
  });
}

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(request: Request, context: Ctx): Promise<Response> {
  const { path } = await context.params;
  return proxy(request, path ?? []);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const OPTIONS = handle;
export const HEAD = handle;

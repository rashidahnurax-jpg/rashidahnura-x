type RouteModule = Record<string, unknown>;

type RouteDefinition = {
  pattern: string;
  load: () => Promise<unknown>;
};

const routes: RouteDefinition[] = [
  { pattern: "admin/galleries/:id", load: () => import("../admin/galleries/[id]/handler") },
  { pattern: "admin/studios", load: () => import("../admin/studios/handler") },
  { pattern: "admin/studios/:id", load: () => import("../admin/studios/[id]/handler") },
  { pattern: "admin/studios/:id/invite", load: () => import("../admin/studios/[id]/invite/handler") },
  { pattern: "auth/invite/:token", load: () => import("../auth/invite/[token]/handler") },
  { pattern: "auth/login", load: () => import("../auth/login/handler") },
  { pattern: "auth/logout", load: () => import("../auth/logout/handler") },
  { pattern: "auth/password-reset/:action", load: () => import("../auth/password-reset/handler") },
  { pattern: "auth/signup", load: () => import("../auth/signup/handler") },
  { pattern: "g/:slug/access/email", load: () => import("../g/[slug]/access/email/handler") },
  { pattern: "g/:slug/access/otp/request", load: () => import("../g/[slug]/access/otp/request/handler") },
  { pattern: "g/:slug/access/otp/verify", load: () => import("../g/[slug]/access/otp/verify/handler") },
  { pattern: "g/:slug/access/password", load: () => import("../g/[slug]/access/password/handler") },
  { pattern: "g/:slug/download-zip", load: () => import("../g/[slug]/download-zip/handler") },
  { pattern: "g/:slug/media/:itemId/:variant", load: () => import("../g/[slug]/media/[itemId]/[variant]/handler") },
  { pattern: "g/:slug/selection", load: () => import("../g/[slug]/selection/handler") },
  { pattern: "g/:slug/view", load: () => import("../g/[slug]/view/handler") },
  { pattern: "public/cover/:slug", load: () => import("../public/cover/[slug]/handler") },
  { pattern: "studio/chapters/:id", load: () => import("../studio/chapters/[id]/handler") },
  { pattern: "studio/galleries", load: () => import("../studio/galleries/handler") },
  { pattern: "studio/galleries/:id", load: () => import("../studio/galleries/[id]/handler") },
  { pattern: "studio/galleries/:id/chapters", load: () => import("../studio/galleries/[id]/chapters/handler") },
  { pattern: "studio/galleries/:id/order", load: () => import("../studio/galleries/[id]/order/handler") },
  { pattern: "studio/galleries/:id/publish", load: () => import("../studio/galleries/[id]/publish/handler") },
  { pattern: "studio/galleries/:id/unpublish", load: () => import("../studio/galleries/[id]/unpublish/handler") },
  { pattern: "studio/galleries/:id/uploads", load: () => import("../studio/galleries/[id]/uploads/handler") },
  { pattern: "studio/galleries/:id/youtube", load: () => import("../studio/galleries/[id]/youtube/handler") },
  { pattern: "studio/items/:id", load: () => import("../studio/items/[id]/handler") },
  { pattern: "studio/items/:id/poster", load: () => import("../studio/items/[id]/poster/handler") },
  { pattern: "studio/uploads/:uploadId", load: () => import("../studio/uploads/[uploadId]/handler") },
  { pattern: "studio/uploads/:uploadId/complete", load: () => import("../studio/uploads/[uploadId]/complete/handler") },
  { pattern: "studio/uploads/:uploadId/fail", load: () => import("../studio/uploads/[uploadId]/fail/handler") },
];

const supportedMethods = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"] as const;
type SupportedMethod = (typeof supportedMethods)[number];

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isRouteModule(value: unknown): value is RouteModule {
  return typeof value === "object" && value !== null;
}

function matchPattern(pattern: string, segments: string[]): Record<string, string> | null {
  const expected = pattern.split("/");
  if (expected.length !== segments.length) return null;

  const params: Record<string, string> = {};
  for (let index = 0; index < expected.length; index += 1) {
    const segment = expected[index];
    if (segment.startsWith(":")) {
      params[segment.slice(1)] = segments[index];
    } else if (segment !== segments[index]) {
      return null;
    }
  }
  return params;
}

async function dispatch(request: Request, requestedMethod = request.method): Promise<Response> {
  let segments: string[];
  try {
    segments = new URL(request.url).pathname
      .split("/")
      .filter(Boolean)
      .slice(1)
      .map((segment) => decodeURIComponent(segment));
  } catch {
    return new Response("Bad Request", { status: 400 });
  }

  for (const route of routes) {
    const params = matchPattern(route.pattern, segments);
    if (!params) continue;

    const loaded = await route.load();
    if (!isRouteModule(loaded)) throw new TypeError(`Invalid API handler module for ${route.pattern}`);

    const method = requestedMethod as SupportedMethod;
    let handler = loaded[method];
    if (method === "HEAD" && typeof handler !== "function") handler = loaded.GET;

    if (method === "OPTIONS") {
      const allowed = supportedMethods.filter((candidate) => typeof loaded[candidate] === "function" && candidate !== "OPTIONS");
      if (allowed.includes("GET")) allowed.push("HEAD");
      allowed.push("OPTIONS");
      return new Response(null, { status: 204, headers: { Allow: allowed.join(", ") } });
    }

    if (typeof handler !== "function") {
      const allowed = supportedMethods.filter((candidate) => typeof loaded[candidate] === "function" && candidate !== "OPTIONS");
      if (allowed.includes("GET")) allowed.push("HEAD");
      allowed.push("OPTIONS");
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: allowed.join(", ") } });
    }

    const response: unknown = await Reflect.apply(handler, undefined, [
      request,
      { params: Promise.resolve(params) },
    ]);
    if (!(response instanceof Response)) {
      throw new TypeError(`API handler for ${route.pattern} did not return a Response`);
    }
    if (method === "HEAD") {
      return new Response(null, { status: response.status, statusText: response.statusText, headers: response.headers });
    }
    return response;
  }

  return new Response("Not Found", { status: 404 });
}

export async function GET(request: Request) {
  return dispatch(request);
}

export async function POST(request: Request) {
  return dispatch(request);
}

export async function PUT(request: Request) {
  return dispatch(request);
}

export async function PATCH(request: Request) {
  return dispatch(request);
}

export async function DELETE(request: Request) {
  return dispatch(request);
}

export async function OPTIONS(request: Request) {
  return dispatch(request);
}

export async function HEAD(request: Request) {
  return dispatch(request);
}

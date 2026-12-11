import { handleFinancialRequest } from "./financial";

interface Env {
  DB: D1Database;
  ADMIN_API_TOKEN: string;
  CORS_ORIGIN?: string;
}

const PROGRAMS = [
  "orphan_support", "widow_support", "youth_empowerment", "health_awareness",
  "blood_donation", "mental_health", "refugee_outreach", "orphanage_partnerships",
  "women_in_tech", "environmental_awareness", "partnerships"
];

const CONTACTS = {
  phones: ["+256700709940", "+256783409327", "+256759902139"],
  email: "igahussein4@gmail.com",
  tiktok: "@stramoswisdomcharity"
};

const EVENTS = [
  { slug: "run-for-hope", title: "Stramos Run For Hope", category: "youth_empowerment", summary: "Community fundraising and outreach" },
  { slug: "lifeshare-blood-drive", title: "Stramos LifeShare Blood Drive", category: "blood_donation", summary: "Blood donation awareness and drives" },
  { slug: "mind-and-hope", title: "Stramos Mind & Hope Conference", category: "mental_health", summary: "Mental health awareness and support" },
  { slug: "future-builders", title: "Stramos Future Builders Summit", category: "youth_empowerment", summary: "Youth empowerment and skills" },
  { slug: "refugee-hope", title: "Stramos Refugee Hope Outreach", category: "refugee_outreach", summary: "Refugee community outreach" },
  { slug: "women-in-tech", title: "Stramos Women in Tech Summit", category: "women_in_tech", summary: "Women and girls in technology" },
  { slug: "green-future", title: "Stramos Green Future Initiative", category: "environmental_awareness", summary: "Environmental awareness and action" }
];

const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers }
  });

const clean = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= max
    ? value.trim()
    : null;

const optional = (value: unknown, max: number): string | null =>
  value === undefined || value === null || value === "" ? null : clean(value, max);

async function authorized(request: Request, env: Env): Promise<boolean> {
  const supplied = request.headers.get("x-admin-token") ?? "";
  const expected = env.ADMIN_API_TOKEN ?? "";
  if (!expected || supplied.length !== expected.length) return false;
  const a = new TextEncoder().encode(supplied);
  const b = new TextEncoder().encode(expected);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function bodyJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();
    return value && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function cors(request: Request, env: Env): Headers {
  const origin = request.headers.get("origin");
  const headers = new Headers({
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "Content-Type,X-Admin-Token",
    "vary": "Origin"
  });
  // Fail closed: no wildcard or implicit allow when CORS_ORIGIN is unset.
  if (origin && env.CORS_ORIGIN && origin === env.CORS_ORIGIN) {
    headers.set("access-control-allow-origin", origin);
  }
  return headers;
}

async function privateList(request: Request, env: Env, sql: string, values: unknown[] = []) {
  if (!(await authorized(request, env))) return json({ detail: "Unauthorized" }, 401);
  const result = await env.DB.prepare(sql).bind(...values).all();
  return json(result.results ?? []);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const headers = cors(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      let response: Response;
      if (path.startsWith("/api/admin/financial/")) {
        response = (await handleFinancialRequest(request, env, path)) ?? json({ detail: "Not found" }, 404);
      } else if (request.method === "GET" && path === "/health") {
        response = json({ status: "ok", service: "stramos-wisdom-api" });
      } else if (request.method === "GET" && path === "/api/contact") {
        response = json(CONTACTS);
      } else if (request.method === "GET" && path === "/api/programs") {
        response = json(PROGRAMS.map(name => ({ name })));
      } else if (request.method === "GET" && path === "/api/events") {
        response = json(EVENTS);
      } else if (request.method === "GET" && path.startsWith("/api/events/")) {
        const event = EVENTS.find(item => item.slug === path.slice("/api/events/".length));
        response = event ? json(event) : json({ detail: "Event not found" }, 404);
      } else if (request.method === "POST" && path === "/api/volunteers") {
        const body = await bodyJson(request);
        const fullName = clean(body?.full_name, 160);
        const phone = clean(body?.phone, 40);
        const interests = Array.isArray(body?.interests) ? body!.interests : [];
        if (!fullName || fullName.length < 2 || !phone || phone.length < 7 ||
            interests.some(item => typeof item !== "string" || !PROGRAMS.includes(item))) {
          response = json({ detail: "Invalid volunteer payload" }, 422);
        } else {
          const item = {
            id: crypto.randomUUID(), full_name: fullName, phone,
            email: optional(body?.email, 255), location: optional(body?.location, 160),
            interests, message: optional(body?.message, 4000)
          };
          await env.DB.prepare(
            "INSERT INTO volunteers (id,full_name,phone,email,location,interests_json,message) VALUES (?,?,?,?,?,?,?)"
          ).bind(item.id,item.full_name,item.phone,item.email,item.location,JSON.stringify(item.interests),item.message).run();
          response = json({ ...item, status: "new" }, 201);
        }
      } else if (request.method === "GET" && path === "/api/volunteers") {
        response = await privateList(request, env,
          "SELECT id,full_name,phone,email,location,interests_json AS interests,message,status,created_at FROM volunteers ORDER BY created_at DESC LIMIT 200");
      } else if (request.method === "POST" && path === "/api/partners") {
        const body = await bodyJson(request);
        const organization = clean(body?.organization_name, 180);
        const contact = clean(body?.contact_person, 160);
        const phone = clean(body?.phone, 40);
        const area = clean(body?.partnership_area, 80);
        if (!organization || organization.length < 2 || !contact || contact.length < 2 ||
            !phone || phone.length < 7 || !area || !PROGRAMS.includes(area)) {
          response = json({ detail: "Invalid partner payload" }, 422);
        } else {
          const item = { id: crypto.randomUUID(), organization_name: organization,
            contact_person: contact, phone, email: optional(body?.email,255),
            partnership_area: area, message: optional(body?.message,4000) };
          await env.DB.prepare(
            "INSERT INTO partners (id,organization_name,contact_person,phone,email,partnership_area,message) VALUES (?,?,?,?,?,?,?)"
          ).bind(item.id,item.organization_name,item.contact_person,item.phone,item.email,item.partnership_area,item.message).run();
          response = json({ ...item, status: "received" }, 201);
        }
      } else if (request.method === "GET" && path === "/api/partners") {
        response = await privateList(request, env,
          "SELECT id,organization_name,contact_person,phone,email,partnership_area,message,status,created_at FROM partners ORDER BY created_at DESC LIMIT 200");
      } else if (request.method === "POST" && path === "/api/donations/intent") {
        const body = await bodyJson(request);
        const fullName = clean(body?.full_name, 160);
        const phone = clean(body?.phone, 40);
        const amount = Number(body?.amount_ugx);
        if (!fullName || fullName.length < 2 || !phone || phone.length < 7 ||
            !Number.isSafeInteger(amount) || amount <= 0) {
          response = json({ detail: "Invalid donation intent" }, 422);
        } else {
          const item = { id: crypto.randomUUID(), full_name: fullName, phone, amount_ugx: amount,
            campaign: optional(body?.campaign,160), message: optional(body?.message,4000) };
          await env.DB.prepare(
            "INSERT INTO donations (id,full_name,phone,amount_ugx,campaign,message) VALUES (?,?,?,?,?,?)"
          ).bind(item.id,item.full_name,item.phone,item.amount_ugx,item.campaign,item.message).run();
          response = json({ ...item, status: "received" }, 201);
        }
      } else if (request.method === "GET" && path === "/api/donations") {
        response = await privateList(request, env,
          "SELECT id,full_name,phone,amount_ugx,campaign,message,status,created_at FROM donations ORDER BY created_at DESC LIMIT 200");
      } else if (request.method === "POST" && path === "/api/outreach-reports") {
        if (!(await authorized(request, env))) response = json({ detail: "Unauthorized" }, 401);
        else {
          const body = await bodyJson(request);
          const title = clean(body?.title, 220);
          const category = clean(body?.category, 80);
          const summary = clean(body?.summary, 10000);
          const location = optional(body?.location, 160);
          const people = Number(body?.people_reached ?? 0);
          const media = Array.isArray(body?.media_urls) ? body!.media_urls : [];
          if (!title || title.length < 3 || !category || !PROGRAMS.includes(category) ||
              !summary || summary.length < 10 || !Number.isSafeInteger(people) || people < 0 ||
              media.some(item => typeof item !== "string" || item.length > 2048)) {
            response = json({ detail: "Invalid outreach report" }, 422);
          } else {
            const item = { id: crypto.randomUUID(), title, category, location, summary, people_reached: people, media_urls: media };
            await env.DB.prepare(
              "INSERT INTO outreach_reports (id,title,category,location,summary,people_reached,media_urls_json) VALUES (?,?,?,?,?,?,?)"
            ).bind(item.id,item.title,item.category,item.location,item.summary,item.people_reached,JSON.stringify(item.media_urls)).run();
            response = json(item, 201);
          }
        }
      } else if (request.method === "GET" && path === "/api/outreach-reports") {
        response = await privateList(request, env,
          "SELECT id,title,category,location,summary,people_reached,media_urls_json AS media_urls,created_at FROM outreach_reports ORDER BY created_at DESC LIMIT 200");
      } else {
        response = json({ detail: "Not found" }, 404);
      }
      const merged = new Headers(response.headers);
      headers.forEach((value, key) => merged.set(key, value));
      merged.set("x-content-type-options", "nosniff");
      return new Response(response.body, { status: response.status, headers: merged });
    } catch {
      return json({ detail: "Internal server error" }, 500, headers);
    }
  }
};

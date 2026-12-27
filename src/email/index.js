// pneumaform-email-capture — shared $0 email capture + instant lead-magnet delivery.
// Cloudflare Workers + D1. Zero-build ESM, no dependencies. Local staging only; no deploy.
import { LEAD_MAGNET_FILES } from "./lead-magnets.generated.js";
import COPY from "./copy-manifest.generated.js";

export const PROJECTS = ["specform", "port-of-call", "ready-prompts", "waterway-atlas"];

// Strict (project, lead_magnet) allowlist. Unknown or mismatched keys are rejected.
export const LEAD_MAGNETS = {
  "specform-calibration-tolerance-test": {
    project: "specform",
    file: "specform-calibration-tolerance-test.stl",
    downloadName: "specform-calibration-tolerance-test.stl",
    contentType: "model/stl",
    title: "3D Tolerance & Fit Calibration STL",
    extraDownloads: [
      { slug: "specform-calibration-notes", label: "Print notes (.txt)" },
    ],
  },
  "port-of-call-mcp-quickstart-checklist": {
    project: "port-of-call",
    file: "port-of-call-mcp-quickstart-checklist.md",
    downloadName: "port-of-call-mcp-quickstart-checklist.md",
    contentType: "text/markdown; charset=utf-8",
    title: "Agent-Directory & MCP Quickstart Checklist",
    extraDownloads: [],
  },
  "ready-prompts-bank-csv-redaction-checklist": {
    project: "ready-prompts",
    file: "ready-prompts-bank-csv-redaction-checklist.md",
    downloadName: "ready-prompts-bank-csv-redaction-checklist.md",
    contentType: "text/markdown; charset=utf-8",
    title: "Bank-CSV Redaction Checklist",
    extraDownloads: [],
  },
};

// Extra download slugs that are not themselves opt-in lead magnets.
const EXTRA_FILES = {
  "specform-calibration-notes": {
    file: "specform-calibration-notes.txt",
    downloadName: "specform-calibration-notes.txt",
    contentType: "text/plain; charset=utf-8",
  },
};

const HONEYPOT_FIELDS = ["website", "company_url"];
const MAX_BODY_BYTES = 16 * 1024;
const MAX_UTM = 200;
const TOKEN_RE = /^[a-f0-9]{64}$/;
const SLUG_RE = /^[a-z0-9-]{1,80}$/;

export const SECURITY_HEADERS = {
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "no-store",
};

function withHeaders(res) {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
}

function json(body, status = 200) {
  return withHeaders(new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  }));
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function html(body, status = 200) {
  return withHeaders(new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  }));
}

// ---------- validation ----------

const LOCAL_RE = /^[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+)*$/;
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD_RE = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;

export function normalizeEmail(raw) {
  if (typeof raw !== "string") return null;
  if (/[\r\n\t\x00-\x1f\x7f]/.test(raw)) return null;
  const email = raw.trim().toLowerCase();
  if (!email || email.length > 254) return null;
  if (/\s/.test(email)) return null;
  const at = email.indexOf("@");
  if (at < 1 || at !== email.lastIndexOf("@")) return null;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length > 64 || !LOCAL_RE.test(local)) return null;
  const labels = domain.split(".");
  if (labels.length < 2) return null;
  if (!labels.every((l) => LABEL_RE.test(l))) return null;
  if (!TLD_RE.test(labels[labels.length - 1])) return null;
  return email;
}

function cleanUtm(value) {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false };
  const v = value.trim();
  if (!v) return { ok: true, value: null };
  if (v.length > MAX_UTM || /[\x00-\x1f\x7f]/.test(v)) return { ok: false };
  return { ok: true, value: v };
}

function randomHex(bytes) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

function nowIso() {
  return new Date().toISOString();
}

// ---------- body parsing ----------

async function readBody(request) {
  const declared = Number(request.headers.get("content-length") || "0");
  if (declared > MAX_BODY_BYTES) return { error: "payload_too_large" };
  const buf = await request.arrayBuffer();
  if (buf.byteLength > MAX_BODY_BYTES) return { error: "payload_too_large" };
  const type = (request.headers.get("content-type") || "").toLowerCase();
  if (type.includes("application/json")) {
    let parsed;
    try {
      parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buf));
    } catch {
      return { error: "invalid_json", mode: "json" };
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { error: "invalid_json", mode: "json" };
    return { mode: "json", fields: parsed };
  }
  if (type.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(new TextDecoder().decode(buf));
    return { mode: "form", fields: Object.fromEntries(params.entries()) };
  }
  if (type.includes("multipart/form-data")) {
    try {
      const form = await new Response(buf, { headers: { "content-type": type } }).formData();
      const fields = {};
      for (const [k, v] of form.entries()) {
        if (typeof v !== "string") return { error: "unsupported_media_type", mode: "form" };
        fields[k] = v;
      }
      return { mode: "form", fields };
    } catch {
      return { error: "invalid_form", mode: "form" };
    }
  }
  return { error: "unsupported_media_type", mode: type.includes("json") ? "json" : "form" };
}

// ---------- pages ----------

const PAGE_CSS = {
  specform: "body{margin:0;background:#fbfaf8;color:#141a24;font-family:Inter,system-ui,sans-serif;line-height:1.55}.wrap{max-width:720px;margin:0 auto;padding:2rem 1.2rem}.card{background:#fff;border:1px solid #e3e6ee;border-radius:16px;padding:1.6rem 1.6rem;box-shadow:0 1px 3px rgba(20,26,36,.06)}h1{font-family:Fraunces,Georgia,serif;font-weight:600;font-size:1.8rem;margin:.2rem 0 .6rem}.brand{font-weight:650;color:#1f4fd1}.btn{display:inline-block;background:#1f4fd1;color:#fff;text-decoration:none;padding:.7rem 1.2rem;border-radius:12px;font-weight:650;margin:.3rem .5rem .3rem 0}.btn.alt{background:#fff;color:#173a9e;border:1px solid #c9d3f3}.note{background:#fffaf0;border:1px solid #f0d9a6;border-radius:12px;padding:.7rem .9rem;font-size:.9rem;color:#4a4332}.muted{color:#5b6577;font-size:.9rem}a{color:#173a9e}.ribbon{display:inline-block;border:1px solid #d9a323;border-radius:999px;padding:.2rem .8rem;background:#fffbeb;color:#78350f;font-size:.75rem;letter-spacing:.12em;text-transform:uppercase;font-weight:650}",
  "port-of-call": "body{margin:0;background:#07090d;color:#e6f1f7;font-family:system-ui,sans-serif;line-height:1.55}.wrap{max-width:720px;margin:0 auto;padding:2rem 1.2rem}.card{background:#0f141c;border:1px solid #2f4557;border-radius:14px;padding:1.6rem}.brand{font-weight:650;color:#38e8ff}h1{font-size:1.8rem;margin:.2rem 0 .6rem;color:#e6f1f7}.btn{display:inline-block;background:#d9a323;color:#0b0e12;text-decoration:none;padding:.7rem 1.2rem;border-radius:8px;font-weight:700;margin:.3rem .5rem .3rem 0}.btn.alt{background:#0d2a36;color:#7df3ff;border:1px solid #1f4a5c}.note{background:#151c27;border:1px solid #2f4557;border-radius:12px;padding:.7rem .9rem;font-size:.9rem;color:#b8c7d3}.muted{color:#8b9bab;font-size:.9rem}a{color:#7df3ff}.ribbon{display:inline-block;border:1px solid #d9a323;border-radius:999px;padding:.2rem .8rem;background:#151c27;color:#f2c28b;font-size:.75rem;letter-spacing:.12em;text-transform:uppercase;font-weight:650}",
  "ready-prompts": "body{margin:0;background:#f6f4ef;color:#1b1f24;font-family:system-ui,sans-serif;line-height:1.55}.wrap{max-width:720px;margin:0 auto;padding:2rem 1.2rem}.card{background:#fffdf9;border:1px solid #ddd6c8;border-radius:16px;padding:1.6rem}h1{font-family:Georgia,serif;font-size:1.8rem;margin:.2rem 0 .6rem}.brand{font-weight:650;color:#7a3e12}.btn{display:inline-block;background:#8a4513;color:#fff;text-decoration:none;padding:.7rem 1.2rem;border-radius:12px;font-weight:650;margin:.3rem .5rem .3rem 0}.btn.alt{background:#fff;color:#7a3e12;border:1px solid #d8c3a8}.note{background:#fbf3e4;border:1px solid #e6d3b3;border-radius:12px;padding:.7rem .9rem;font-size:.9rem;color:#4a3b28}.muted{color:#5d5a52;font-size:.9rem}a{color:#7a3e12}.ribbon{display:inline-block;border:1px solid #b7791f;border-radius:999px;padding:.2rem .8rem;background:#fffbeb;color:#78350f;font-size:.75rem;letter-spacing:.12em;text-transform:uppercase;font-weight:650}",
};
PAGE_CSS.neutral = PAGE_CSS["ready-prompts"];

function page(theme, title, inner) {
  const css = PAGE_CSS[theme] || PAGE_CSS.neutral;
  return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"robots\" content=\"noindex,nofollow\"><title>" +
    escapeHtml(title) + "</title><link rel=\"stylesheet\" href=\"/email-confirm.css\"></head><body><div class=\"wrap\"><main class=\"card\">" +
    inner + "</main></div></body></html>";
}

function errorPage(theme, status, code, message) {
  return html(page(theme, "Request not completed", "<h1>Request not completed</h1><p>" + escapeHtml(message) + "</p><p class=\"muted\">Reference: " + escapeHtml(code) + "</p>"), status);
}

const ERROR_TEXT = {
  spam_rejected: "This submission was rejected by the spam check.",
  invalid_email: "Please enter a valid email address.",
  invalid_project: "This signup form is not recognized.",
  invalid_lead_magnet: "This download is not available for this signup form.",
  invalid_utm: "A tracking value in this form is not valid.",
  payload_too_large: "This submission is too large.",
  invalid_json: "The request body could not be read.",
  invalid_form: "The form submission could not be read.",
  unsupported_media_type: "This request format is not supported.",
  storage_unavailable: "Signups are temporarily unavailable. Please try again later.",
};

function reject(mode, theme, status, code) {
  if (mode === "json") return json({ ok: false, error: code }, status);
  return errorPage(theme, status, code, ERROR_TEXT[code] || "This request could not be completed.");
}


function renderConfirmation(project, magnetKey, magnet, result) {
  const copy = COPY.projects[project] || {};
  const downloadPath = "/downloads/" + magnetKey;
  const unsubPath = "/api/unsubscribe?token=" + result.unsubscribe_token;
  let inner = "<p class=\"brand\">" + escapeHtml(copy.brand || project) + "</p>";
  inner += "<h1>Your download is ready</h1>";
  inner += "<p>" + escapeHtml(copy.confirmation || "") + "</p>";
  inner += "<p>No email is needed: your free download is available right here.</p>";
  inner += "<p><a class=\"btn\" href=\"" + escapeHtml(downloadPath) + "\" download>Download: " + escapeHtml(magnet.title) + "</a>";
  for (const extra of magnet.extraDownloads) {
    inner += "<a class=\"btn alt\" href=\"/downloads/" + escapeHtml(extra.slug) + "\" download>" + escapeHtml(extra.label) + "</a>";
  }
  inner += "</p>";
  if (result.duplicate) inner += "<p class=\"muted\">You were already on this list. Your signup is up to date.</p>";
  if (copy.pre_release_note) inner += "<p class=\"note\">" + escapeHtml(copy.pre_release_note) + "</p>";
  inner += "<p class=\"muted\">Changed your mind? <a href=\"" + escapeHtml(unsubPath) + "\">Unsubscribe in one click</a>.</p>";
  return html(page(project, "Your download is ready", inner), 200);
}

// ---------- handlers ----------

const UPSERT_SQL = "INSERT INTO subscribers (id, email, project, lead_magnet, utm_source, utm_medium, utm_campaign, created_at, unsubscribed_at, unsubscribe_token) " +
  "VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?) " +
  "ON CONFLICT(email, project) DO UPDATE SET " +
  "lead_magnet = excluded.lead_magnet, " +
  "utm_source = COALESCE(excluded.utm_source, subscribers.utm_source), " +
  "utm_medium = COALESCE(excluded.utm_medium, subscribers.utm_medium), " +
  "utm_campaign = COALESCE(excluded.utm_campaign, subscribers.utm_campaign), " +
  "unsubscribed_at = NULL " +
  "RETURNING id, created_at, unsubscribe_token, lead_magnet";

async function handleSubscribe(request, env, origin) {
  const body = await readBody(request);
  if (body.error) return reject(body.mode || "form", "neutral", body.error === "payload_too_large" ? 413 : body.error === "unsupported_media_type" ? 415 : 400, body.error);
  const f = body.fields;
  const mode = body.mode;
  const projectRaw = typeof f.project === "string" ? f.project.trim() : "";
  const theme = PROJECTS.includes(projectRaw) ? projectRaw : "neutral";

  for (const hp of HONEYPOT_FIELDS) {
    const v = f[hp];
    if (v !== undefined && v !== null && String(v).trim() !== "") return reject(mode, theme, 400, "spam_rejected");
  }
  if (projectRaw !== "port-of-call") return reject(mode, theme, 400, "invalid_project");
  const magnetKey = typeof f.lead_magnet === "string" ? f.lead_magnet.trim() : "";
  const magnet = Object.prototype.hasOwnProperty.call(LEAD_MAGNETS, magnetKey) ? LEAD_MAGNETS[magnetKey] : null;
  if (!magnet || magnet.project !== projectRaw) return reject(mode, theme, 400, "invalid_lead_magnet");
  const email = normalizeEmail(f.email);
  if (!email) return reject(mode, theme, 400, "invalid_email");
  const utm = {};
  for (const k of ["utm_source", "utm_medium", "utm_campaign"]) {
    const c = cleanUtm(f[k]);
    if (!c.ok) return reject(mode, theme, 400, "invalid_utm");
    utm[k] = c.value;
  }
  if (!env || !env.DB) return reject(mode, theme, 503, "storage_unavailable");

  let row;
  let duplicate;
  try {
    const existing = await env.DB.prepare("SELECT id FROM subscribers WHERE email = ? AND project = ?").bind(email, projectRaw).first();
    duplicate = Boolean(existing);
    row = await env.DB.prepare(UPSERT_SQL)
      .bind(crypto.randomUUID(), email, projectRaw, magnetKey, utm.utm_source, utm.utm_medium, utm.utm_campaign, nowIso(), randomHex(32))
      .first();
  } catch {
    return reject(mode, theme, 503, "storage_unavailable");
  }
  if (!row || !row.unsubscribe_token) return reject(mode, theme, 503, "storage_unavailable");

  if (mode === "json") {
    return json({
      ok: true,
      status: duplicate ? "updated" : "subscribed",
      duplicate,
      project: projectRaw,
      lead_magnet: magnetKey,
      download_url: origin + "/downloads/" + magnetKey,
      unsubscribe_url: origin + "/api/unsubscribe?token=" + row.unsubscribe_token,
    }, 200);
  }
  return renderConfirmation(projectRaw, magnetKey, magnet, { duplicate, unsubscribe_token: row.unsubscribe_token });
}

function decodeFile(entry) {
  if (entry.encoding === "base64") {
    const bin = atob(entry.body);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new TextEncoder().encode(entry.body);
}

function handleDownload(slug, method) {
  if (slug !== "port-of-call-mcp-quickstart-checklist") return json({ ok: false, error: "not_found" }, 404);
  if (!SLUG_RE.test(slug)) return json({ ok: false, error: "not_found" }, 404);
  let meta = null;
  if (Object.prototype.hasOwnProperty.call(LEAD_MAGNETS, slug)) meta = LEAD_MAGNETS[slug];
  else if (Object.prototype.hasOwnProperty.call(EXTRA_FILES, slug)) meta = EXTRA_FILES[slug];
  if (!meta) return json({ ok: false, error: "not_found" }, 404);
  const entry = LEAD_MAGNET_FILES[meta.file];
  if (!entry) return json({ ok: false, error: "not_found" }, 404);
  const bytes = decodeFile(entry);
  const res = new Response(method === "HEAD" ? null : bytes, {
    status: 200,
    headers: {
      "Content-Type": meta.contentType,
      "Content-Disposition": "attachment; filename=\"" + meta.downloadName + "\"",
      "Content-Length": String(bytes.byteLength),
    },
  });
  return withHeaders(res);
}

function wantsJson(request) {
  return (request.headers.get("accept") || "").toLowerCase().includes("application/json");
}

async function handleUnsubscribe(request, env, url) {
  const token = url.searchParams.get("token") || "";
  const asJson = wantsJson(request);
  const notFound = () => asJson
    ? json({ ok: false, error: "unknown_token" }, 404)
    : errorPage("neutral", 404, "unknown_token", "This unsubscribe link is not valid.");
  if (!TOKEN_RE.test(token)) return notFound();
  if (!env || !env.DB) return asJson ? json({ ok: false, error: "storage_unavailable" }, 503) : errorPage("neutral", 503, "storage_unavailable", ERROR_TEXT.storage_unavailable);
  let row;
  try {
    row = await env.DB.prepare("SELECT project, unsubscribed_at FROM subscribers WHERE unsubscribe_token = ?").bind(token).first();
    if (!row) return notFound();
    if (row.unsubscribed_at === null) {
      await env.DB.prepare("UPDATE subscribers SET unsubscribed_at = ? WHERE unsubscribe_token = ? AND unsubscribed_at IS NULL").bind(nowIso(), token).run();
    }
    row = await env.DB.prepare("SELECT project, unsubscribed_at FROM subscribers WHERE unsubscribe_token = ?").bind(token).first();
  } catch {
    return asJson ? json({ ok: false, error: "storage_unavailable" }, 503) : errorPage("neutral", 503, "storage_unavailable", ERROR_TEXT.storage_unavailable);
  }
  if (asJson) return json({ ok: true, status: "unsubscribed", project: row.project, unsubscribed_at: row.unsubscribed_at }, 200);
  const copy = COPY.projects[row.project] || {};
  const inner = "<p class=\"brand\">" + escapeHtml(copy.brand || row.project) + "</p><h1>You are unsubscribed</h1>" +
    "<p>This email address has been removed from this list. You will not receive further updates from it.</p>" +
    "<p class=\"muted\">If this was a mistake, you can sign up again from the same page.</p>";
  return html(page(COPY.projects[row.project] ? row.project : "neutral", "You are unsubscribed", inner), 200);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = url.origin;
    const path = url.pathname;
    const method = request.method.toUpperCase();

    if (path === "/health") {
      if (method !== "GET" && method !== "HEAD") return json({ ok: false, error: "method_not_allowed" }, 405);
      return json({ ok: true, service: "pneumaform-email-capture", projects: PROJECTS }, 200);
    }
    if (path === "/api/subscribe") {
      if (method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
      return handleSubscribe(request, env, origin);
    }
    if (path === "/api/unsubscribe") {
      if (method !== "GET" && method !== "HEAD") return json({ ok: false, error: "method_not_allowed" }, 405);
      return handleUnsubscribe(request, env, url);
    }
    if (path.startsWith("/downloads/")) {
      if (method !== "GET" && method !== "HEAD") return json({ ok: false, error: "method_not_allowed" }, 405);
      return handleDownload(path.slice("/downloads/".length), method);
    }
    return json({ ok: false, error: "not_found" }, 404);
  },
};

import { Readable } from "node:stream";

export default async function handler(req, res) {
  const required = ["DATABASE_URL", "VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (required.some((key) => !process.env[key])) {
    res.setHeader("Cache-Control", "no-store");
    res.statusCode = 503;
    res.end(JSON.stringify({ error: "Configure the preview database and Supabase Auth in Vercel." }));
    return;
  }
  const { api } = await import("../server/api.mjs");
  if (req.body === undefined) return api(req, res);
  const body = typeof req.body === "string" || Buffer.isBuffer(req.body)
    ? req.body : JSON.stringify(req.body);
  const input = Object.assign(Readable.from([body]), {
    method: req.method, url: req.url, headers: req.headers,
  });
  return api(input, res);
}

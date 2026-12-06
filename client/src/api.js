// In development Vite proxies /api to the Express server.
// In production set VITE_API_URL to the backend URL (e.g. your Railway app).
const BASE = import.meta.env.VITE_API_URL || "";

async function request(path, options) {
  const res = await fetch(`${BASE}${path}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  health: () => request("/api/health"),
  stats: () => request("/api/stats"),
  sample: () => request("/api/sample"),
  capture: (file) => {
    const form = new FormData();
    form.append("image", file);
    return request("/api/capture", { method: "POST", body: form });
  },
  explain: (body) =>
    request("/api/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
};

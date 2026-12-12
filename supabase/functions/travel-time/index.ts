// travel-time: driving time with live traffic (Google Maps Routes API).
// The key lives in the GOOGLE_MAPS_KEY secret; only logged-in users can call it (verify_jwt).
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const key = Deno.env.get("GOOGLE_MAPS_KEY");
  if (!key) return json({ error: "GOOGLE_MAPS_KEY not set" }, 500);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const lat = Number(body?.origin?.lat), lng = Number(body?.origin?.lng);
  const dests = Array.isArray(body?.destinations) ? body.destinations.slice(0, 5) : [];
  if (!isFinite(lat) || !isFinite(lng) || !dests.length) return json({ error: "bad input" }, 400);

  const results = await Promise.all(dests.map(async (d: any) => {
    const address = String(d?.address || "").slice(0, 300).trim();
    if (!address) return { key: d?.key, ok: false };
    try {
      const r = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": "routes.duration,routes.distanceMeters",
        },
        body: JSON.stringify({
          origin: { location: { latLng: { latitude: lat, longitude: lng } } },
          destination: { address },
          travelMode: "DRIVE",
          routingPreference: "TRAFFIC_AWARE_OPTIMAL",
          languageCode: "ca",
          regionCode: "es",
        }),
      });
      const j = await r.json();
      const route = j?.routes?.[0];
      if (!r.ok || !route?.duration) return { key: d.key, ok: false };
      return { key: d.key, ok: true, seconds: parseInt(route.duration, 10), meters: route.distanceMeters ?? null };
    } catch {
      return { key: d.key, ok: false };
    }
  }));
  return json({ results });
});

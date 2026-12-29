// Vercel Serverless Function: Global Leaderboard backed by Firestore REST API.
// No Firebase Auth required on client (login stays local in localStorage).
// Strictly validates and clamps inputs server-side.

const ALLOWED_ORIGIN = "https://www.goldenodds.co.tz";
const PROJECT_ID = "com-aistudio-goldenodds-a18ed";
const DATABASE_ID = "ai-studio-android-goldenod-2e628a51-ad69-4668-981f-184e1a5d0f38";
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;
const COLLECTION = "leaderboard";
const RATE_LIMIT_MS = 3000;
const MAX_POINTS_DELTA = 5000;
const MAX_WINS_DELTA = 10;

const lastWriteByKey = new Map();

function setCors(res, reqOrigin) {
  const origin =
    reqOrigin === "https://goldenodds.co.tz" ||
    reqOrigin === "https://www.goldenodds.co.tz" ||
    reqOrigin === "https://baru24.goldenodds.co.tz" ||
    reqOrigin === "https://www.baru24.goldenodds.co.tz"
      ? reqOrigin
      : ALLOWED_ORIGIN;
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function safeDocId(username) {
  return String(username || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

function cleanDisplayUsername(raw) {
  return String(raw || "")
    .replace(/[^a-zA-Z0-9_.\- ]/g, "")
    .trim()
    .slice(0, 30);
}

function fromFirestoreFields(doc) {
  const f = doc?.fields || {};
  const idPart = String(doc?.name || "").split("/").pop() || "";
  const username = String(f.username?.stringValue || idPart || "Player").trim();
  const points = Number(f.points?.integerValue ?? f.points?.doubleValue ?? 0);
  const wins = Number(f.wins?.integerValue ?? f.wins?.doubleValue ?? 0);
  const date = String(f.date?.stringValue || "");
  return {
    id: idPart,
    username,
    points: Number.isFinite(points) ? Math.max(0, Math.round(points)) : 0,
    wins: Number.isFinite(wins) ? Math.max(0, Math.round(wins)) : 0,
    date
  };
}

function sortTop10(entries) {
  return [...entries]
    .filter((e) => e && e.username)
    .sort((a, b) => (b.points - a.points) || (b.wins - a.wins) || a.username.localeCompare(b.username))
    .slice(0, 10);
}

async function fetchAllEntries() {
  const res = await fetch(`${FIRESTORE_BASE}/${COLLECTION}?pageSize=100`, {
    method: "GET",
    headers: { Accept: "application/json" }
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Firestore read failed (${res.status}): ${txt.slice(0, 160)}`);
  }
  const json = await res.json();
  const docs = Array.isArray(json?.documents) ? json.documents : [];
  return docs.map(fromFirestoreFields);
}

export default async function handler(req, res) {
  setCors(res, req.headers?.origin);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method === "GET") {
    try {
      const entries = await fetchAllEntries();
      const top10 = sortTop10(entries);
      return res.status(200).json({
        success: true,
        source: "firestore",
        leaderboard: top10
      });
    } catch (e) {
      console.log("[leaderboard] GET error:", e?.message || e);
      return res.status(502).json({
        success: false,
        error: "Could not load global leaderboard right now."
      });
    }
  }

  if (req.method === "POST") {
    let body = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body || "{}");
      } catch {
        return res.status(400).json({ success: false, error: "Invalid JSON body." });
      }
    }
    body = body && typeof body === "object" ? body : {};

    const username = cleanDisplayUsername(body.username);
    const docId = safeDocId(username);
    if (!docId || username.length < 2) {
      return res.status(400).json({ success: false, error: "Valid username required (2-30 chars)." });
    }

    const ip = String(req.headers?.["x-forwarded-for"] || "").split(",")[0].trim() || "anon";
    const rateKey = `${ip}:${docId}`;
    const now = Date.now();
    if (now - (lastWriteByKey.get(rateKey) || 0) < RATE_LIMIT_MS) {
      return res.status(429).json({ success: false, error: "Please wait a moment before updating rank again." });
    }

    const addPoints = Math.min(MAX_POINTS_DELTA, Math.max(0, Math.round(Number(body.points) || 0)));
    const addWins = Math.min(MAX_WINS_DELTA, Math.max(0, Math.round(Number(body.wins ?? 1) || 0)));
    if (addPoints <= 0 && addWins <= 0) {
      return res.status(400).json({ success: false, error: "Points or wins must be greater than zero." });
    }
    const isoDate = new Date().toISOString();
    lastWriteByKey.set(rateKey, now);

    try {
      // Read existing entry (if any) so winning slips accumulate cleanly
      let prevPoints = 0;
      let prevWins = 0;
      const getRes = await fetch(`${FIRESTORE_BASE}/${COLLECTION}/${encodeURIComponent(docId)}`, {
        method: "GET",
        headers: { Accept: "application/json" }
      });
      if (getRes.ok) {
        const existing = fromFirestoreFields(await getRes.json());
        prevPoints = existing.points;
        prevWins = existing.wins;
      }

      const nextPoints = Math.min(10000000, prevPoints + addPoints);
      const nextWins = Math.min(100000, prevWins + addWins);

      const patchUrl =
        `${FIRESTORE_BASE}/${COLLECTION}/${encodeURIComponent(docId)}` +
        `?updateMask.fieldPaths=username&updateMask.fieldPaths=points&updateMask.fieldPaths=wins&updateMask.fieldPaths=date`;
      const patchRes = await fetch(patchUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            username: { stringValue: username },
            points: { integerValue: String(nextPoints) },
            wins: { integerValue: String(nextWins) },
            date: { stringValue: isoDate }
          }
        })
      });

      if (!patchRes.ok) {
        const txt = await patchRes.text().catch(() => "");
        console.log("[leaderboard] PATCH failed:", patchRes.status, txt.slice(0, 180));
        return res.status(502).json({
          success: false,
          error: "Could not save score to global leaderboard right now."
        });
      }

      const entry = { id: docId, username, points: nextPoints, wins: nextWins, date: isoDate };
      const all = await fetchAllEntries().catch(() => [entry]);
      return res.status(200).json({
        success: true,
        source: "firestore",
        entry,
        leaderboard: sortTop10(all)
      });
    } catch (e) {
      console.log("[leaderboard] POST error:", e?.message || e);
      return res.status(502).json({
        success: false,
        error: "Could not update global leaderboard right now."
      });
    }
  }

  return res.status(405).json({ success: false, error: "Method not allowed" });
}

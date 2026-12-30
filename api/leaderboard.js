// Vercel Serverless Function: Global Top 20 Leaderboard & Public Profile Avatars
// Backed by Firestore REST API (no Firebase Auth required).

const ALLOWED_ORIGIN = "https://www.goldenodds.co.tz";
const PROJECT_ID =
  process.env.VITE_FIREBASE_PROJECT_ID ||
  process.env.FIREBASE_PROJECT_ID ||
  "com-aistudio-goldenodds-a18ed";
const DATABASE_ID =
  process.env.VITE_FIREBASE_DATABASE_ID ||
  process.env.FIREBASE_DATABASE_ID ||
  "ai-studio-android-goldenod-2e628a51-ad69-4668-981f-184e1a5d0f38";
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;
const LEADERBOARD_COLLECTION = "leaderboard";
const PROFILES_COLLECTION = "profiles";
const RATE_LIMIT_MS = 1500;
const MAX_POINTS_DELTA = 5000;
const MAX_WINS_DELTA = 10;
const MAX_SLIPS_DELTA = 20;
const MAX_PHOTO_CHARS = 280000; // ~200KB JPEG encoded as base64 data URI

// Exact reserved demo names only (does NOT block real names like testuser1)
const BLOCKED_DEMO_IDS = new Set(["demo", "test", "john", "jane", "admin"]);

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

function cleanPhotoBase64(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.length > MAX_PHOTO_CHARS) return "";
  if (!s.startsWith("data:image/")) return "";
  return s;
}

const GOLDEN_AI_UID = "golden-ai-bot";
const GOLDEN_AI_NAME = "Golden AI 🤖";
const GOLDEN_AI_AVATAR = "/icons/golden-ai-avatar.svg";

function cleanPhotoUrl(raw) {
  const s = String(raw || "").trim();
  if (!s || s.length > 500) return "";
  if (s === GOLDEN_AI_AVATAR) return s;
  if (!s.startsWith("https://")) return "";
  return s;
}

function fromFirestoreFields(doc) {
  const f = doc?.fields || {};
  const idPart = String(doc?.name || "").split("/").pop() || "";
  const isAi = idPart === GOLDEN_AI_UID || String(f.username?.stringValue || "").toLowerCase().includes("golden ai");
  const username = isAi ? GOLDEN_AI_NAME : cleanDisplayUsername(f.username?.stringValue || idPart);
  const points = Number(f.points?.integerValue ?? f.points?.doubleValue ?? 0);
  const wins = Number(f.wins?.integerValue ?? f.wins?.doubleValue ?? 0);
  const slips = Number(f.slips?.integerValue ?? f.slips?.doubleValue ?? 0);
  const lastActive = String(f.lastActive?.stringValue || f.date?.stringValue || "");
  const photoBase64 = cleanPhotoBase64(f.photoBase64?.stringValue || "");
  const photoURL = isAi ? GOLDEN_AI_AVATAR : cleanPhotoUrl(f.photoURL?.stringValue || "");
  return {
    id: isAi ? GOLDEN_AI_UID : (idPart || safeDocId(username)),
    username,
    photoURL,
    photoBase64,
    points: Number.isFinite(points) ? Math.max(0, Math.round(points)) : 0,
    wins: Number.isFinite(wins) ? Math.max(0, Math.round(wins)) : 0,
    slips: Number.isFinite(slips) ? Math.max(0, Math.round(slips)) : 0,
    lastActive
  };
}

function sortTop20(entries) {
  return [...entries]
    .filter((e) => e && e.username && (e.id === GOLDEN_AI_UID || !BLOCKED_DEMO_IDS.has(safeDocId(e.username))))
    .sort((a, b) => (b.points - a.points) || (b.wins - a.wins) || a.username.localeCompare(b.username))
    .slice(0, 20);
}

async function fetchAllEntries() {
  const res = await fetch(`${FIRESTORE_BASE}/${LEADERBOARD_COLLECTION}?pageSize=100`, {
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
      const top20 = sortTop20(entries);
      return res.status(200).json({
        success: true,
        source: "firestore",
        leaderboard: top20
      });
    } catch (e) {
      console.log("[leaderboard] GET error:", e?.message || e);
      return res.status(502).json({
        success: false,
        error: "Offline - showing this phone only"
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
    if (BLOCKED_DEMO_IDS.has(docId)) {
      return res.status(400).json({ success: false, error: "Reserved username cannot be ranked." });
    }

    const ip = String(req.headers?.["x-forwarded-for"] || "").split(",")[0].trim() || "anon";
    const rateKey = `${ip}:${docId}`;
    const now = Date.now();
    if (now - (lastWriteByKey.get(rateKey) || 0) < RATE_LIMIT_MS) {
      return res.status(429).json({ success: false, error: "Please wait a moment before updating rank again." });
    }

    const addPoints = Math.min(MAX_POINTS_DELTA, Math.max(0, Math.round(Number(body.points) || 0)));
    const addWins = Math.min(MAX_WINS_DELTA, Math.max(0, Math.round(Number(body.wins ?? 0) || 0)));
    const addSlips = Math.min(MAX_SLIPS_DELTA, Math.max(0, Math.round(Number(body.slips ?? 0) || 0)));
    const incomingPhoto = cleanPhotoBase64(body.photoBase64);
    const incomingPhotoUrl = cleanPhotoUrl(body.photoURL);
    const isoNow = new Date().toISOString();
    lastWriteByKey.set(rateKey, now);

    try {
      let prevPoints = 0;
      let prevWins = 0;
      let prevSlips = 0;
      let prevPhoto = "";
      let prevPhotoUrl = "";
      const getRes = await fetch(`${FIRESTORE_BASE}/${LEADERBOARD_COLLECTION}/${encodeURIComponent(docId)}`, {
        method: "GET",
        headers: { Accept: "application/json" }
      });
      if (getRes.ok) {
        const existing = fromFirestoreFields(await getRes.json());
        prevPoints = existing.points;
        prevWins = existing.wins;
        prevSlips = existing.slips;
        prevPhoto = existing.photoBase64;
        prevPhotoUrl = existing.photoURL;
      }

      const nextPoints = Math.min(10000000, prevPoints + addPoints);
      const nextWins = Math.min(100000, prevWins + addWins);
      const nextSlips = Math.min(100000, prevSlips + addSlips);
      const finalPhoto = incomingPhoto || prevPhoto;
      const finalPhotoUrl = incomingPhotoUrl || prevPhotoUrl;

      // Keep Firestore public profile doc in sync when photo is provided
      if (incomingPhoto) {
        const profileUrl =
          `${FIRESTORE_BASE}/${PROFILES_COLLECTION}/${encodeURIComponent(docId)}` +
          `?updateMask.fieldPaths=username&updateMask.fieldPaths=photoBase64&updateMask.fieldPaths=updatedAt`;
        await fetch(profileUrl, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fields: {
              username: { stringValue: username },
              photoBase64: { stringValue: incomingPhoto },
              updatedAt: { stringValue: isoNow }
            }
          })
        }).catch(() => {});
      }

      const fields = {
        username: { stringValue: username },
        points: { integerValue: String(nextPoints) },
        wins: { integerValue: String(nextWins) },
        slips: { integerValue: String(nextSlips) },
        lastActive: { stringValue: isoNow },
        date: { stringValue: isoNow }
      };
      const masks = ["username", "points", "wins", "slips", "lastActive", "date"];
      if (finalPhoto) {
        fields.photoBase64 = { stringValue: finalPhoto };
        masks.push("photoBase64");
      }
      if (finalPhotoUrl) {
        fields.photoURL = { stringValue: finalPhotoUrl };
        masks.push("photoURL");
      }
      const patchUrl =
        `${FIRESTORE_BASE}/${LEADERBOARD_COLLECTION}/${encodeURIComponent(docId)}` +
        `?${masks.map((m) => `updateMask.fieldPaths=${m}`).join("&")}`;

      const patchRes = await fetch(patchUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields })
      });

      if (!patchRes.ok) {
        const txt = await patchRes.text().catch(() => "");
        console.log("[leaderboard] PATCH failed:", patchRes.status, txt.slice(0, 180));
        return res.status(502).json({
          success: false,
          error: "Could not save score to global leaderboard right now."
        });
      }

      const entry = {
        id: docId,
        username,
        photoURL: finalPhotoUrl,
        photoBase64: finalPhoto,
        points: nextPoints,
        wins: nextWins,
        slips: nextSlips,
        lastActive: isoNow
      };
      const all = await fetchAllEntries().catch(() => [entry]);
      return res.status(200).json({
        success: true,
        source: "firestore",
        entry,
        leaderboard: sortTop20(all)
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

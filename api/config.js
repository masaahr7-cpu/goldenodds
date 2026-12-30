// Vercel Serverless Function: Runtime Firebase web config from environment variables.
// Never hardcodes apiKey and never logs secret values.

const ALLOWED_ORIGINS = new Set([
  "https://www.goldenodds.co.tz",
  "https://goldenodds.co.tz",
  "https://www.baru24.goldenodds.co.tz",
  "https://baru24.goldenodds.co.tz"
]);

const DEFAULT_DATABASE_ID = "ai-studio-android-goldenod-2e628a51-ad69-4668-981f-184e1a5d0f38";

function setCors(res, reqOrigin) {
  const origin = String(reqOrigin || "");
  if (ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  } else {
    res.setHeader("Access-Control-Allow-Origin", "https://www.goldenodds.co.tz");
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

export default function handler(req, res) {
  setCors(res, req.headers?.origin);
  res.setHeader("Cache-Control", "no-store, max-age=0");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "GET") {
    return res.status(405).json({ configured: false, error: "Method not allowed" });
  }

  const apiKey = String(process.env.VITE_FIREBASE_API_KEY || "").trim();
  const authDomain = String(process.env.VITE_FIREBASE_AUTH_DOMAIN || "").trim();
  const projectId = String(process.env.VITE_FIREBASE_PROJECT_ID || "").trim();
  const storageBucket = String(process.env.VITE_FIREBASE_STORAGE_BUCKET || "").trim();
  const messagingSenderId = String(process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "").trim();
  const appId = String(process.env.VITE_FIREBASE_APP_ID || "").trim();
  const measurementId = String(process.env.VITE_FIREBASE_MEASUREMENT_ID || "").trim();
  const databaseId = String(
    process.env.VITE_FIREBASE_DATABASE_ID || process.env.FIREBASE_DATABASE_ID || DEFAULT_DATABASE_ID
  ).trim();

  const useEspn = String(process.env.VITE_USE_ESPN ?? "true").trim().toLowerCase() !== "false";
  const apiFootballConfigured = Boolean(
    String(process.env.VITE_API_FOOTBALL_KEY || process.env.API_FOOTBALL_KEY || "").trim()
  );

  const configured = Boolean(apiKey && projectId);

  return res.status(200).json({
    configured,
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
    measurementId,
    databaseId,
    useEspn,
    apiFootballConfigured
  });
}

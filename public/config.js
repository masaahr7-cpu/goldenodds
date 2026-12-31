// Shared GOLDENODDS configuration for Web & iOS PWA (same backend as Android app).
// No private API keys or third-party provider names are stored in client code.

const PROD_AUTH_DOMAIN = "www.goldenodds.co.tz";
const ALLOWED_AUTH_HOSTS = new Set([
  "www.goldenodds.co.tz",
  "goldenodds.co.tz",
  "www.baru24.goldenodds.co.tz",
  "baru24.goldenodds.co.tz",
  "www.goldenoddz.com",
  "goldenoddz.com"
]);
const resolvedAuthDomain =
  typeof window !== "undefined" && ALLOWED_AUTH_HOSTS.has(window.location.hostname.toLowerCase())
    ? window.location.hostname
    : PROD_AUTH_DOMAIN;

const metaEnv = (typeof import.meta !== "undefined" && import.meta.env) ? import.meta.env : {};

function readGlobalConfig() {
  return (typeof window !== "undefined" && window.__FIREBASE_CONFIG__) || {};
}

export function getFirebaseConfigFromEnv() {
  const winCfg = readGlobalConfig();
  return {
    apiKey: metaEnv.VITE_FIREBASE_API_KEY || winCfg.apiKey || "",
    authDomain: metaEnv.VITE_FIREBASE_AUTH_DOMAIN || winCfg.authDomain || resolvedAuthDomain,
    projectId: metaEnv.VITE_FIREBASE_PROJECT_ID || winCfg.projectId || "",
    storageBucket: metaEnv.VITE_FIREBASE_STORAGE_BUCKET || winCfg.storageBucket || "",
    messagingSenderId: metaEnv.VITE_FIREBASE_MESSAGING_SENDER_ID || winCfg.messagingSenderId || "",
    appId: metaEnv.VITE_FIREBASE_APP_ID || winCfg.appId || "",
    measurementId: metaEnv.VITE_FIREBASE_MEASUREMENT_ID || winCfg.measurementId || ""
  };
}

export const FIREBASE_CONFIG = getFirebaseConfigFromEnv();

export const DATABASE_ID =
  metaEnv.VITE_FIREBASE_DATABASE_ID ||
  readGlobalConfig().databaseId ||
  "ai-studio-android-goldenod-2e628a51-ad69-4668-981f-184e1a5d0f38";

export async function loadFirebaseConfig() {
  const envCfg = getFirebaseConfigFromEnv();
  if (envCfg.apiKey && envCfg.projectId) {
    return { firebaseConfig: envCfg, databaseId: DATABASE_ID, configured: true };
  }

  try {
    const res = await fetch("/api/config", {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    if (res.ok) {
      const remote = await res.json();
      const merged = {
        apiKey: envCfg.apiKey || remote?.apiKey || "",
        authDomain: remote?.authDomain || envCfg.authDomain || resolvedAuthDomain,
        projectId: envCfg.projectId || remote?.projectId || "",
        storageBucket: envCfg.storageBucket || remote?.storageBucket || "",
        messagingSenderId: envCfg.messagingSenderId || remote?.messagingSenderId || "",
        appId: envCfg.appId || remote?.appId || "",
        measurementId: envCfg.measurementId || remote?.measurementId || ""
      };
      const databaseId = remote?.databaseId || DATABASE_ID;
      const useEspn = remote?.useEspn !== false;
      return {
        firebaseConfig: merged,
        databaseId,
        useEspn,
        configured: Boolean(merged.apiKey && merged.projectId)
      };
    }
  } catch {}

  const envUseEspn = String(metaEnv.VITE_USE_ESPN ?? "true").toLowerCase() !== "false";
  return { firebaseConfig: envCfg, databaseId: DATABASE_ID, useEspn: envUseEspn, configured: false };
}

export const SLIP_PROXY_BASE_URL = "https://us-central1-com-aistudio-goldenodds-a18ed.cloudfunctions.net";
export const SITE_ORIGIN = "https://goldenoddz.com";
export const ADMIN_EMAILS = new Set([
  "masaahr7@gmail.com",
  "ibrahimmkwela@gmail.com",
  "nelson@gmail.com"
]);
export const GUEST_DAILY_LIMIT = 5;
export const GENERIC_SLIP_ERROR = "Slip haijapatikana, check code";

export const BOOKIES = [
  {
    key: "sportybet",
    name: "SportyBet TZ",
    short: "SportyBet",
    initials: "SB",
    badge: "Direct Link",
    domains: ["sportybet", "sporty.bet"],
    homeUrl: "https://www.sportybet.com/tz/",
    deepLink: (code, country = "tz") =>
      `https://www.sportybet.com/${country || "tz"}/?shareCode=${encodeURIComponent(code)}&c=${country || "tz"}`
  },
  {
    key: "1xbet",
    name: "1xBet TZ",
    short: "1xBet",
    initials: "1X",
    badge: "Slip Ready",
    domains: ["1xbet", "onexbet"],
    homeUrl: "https://1xbet.co.tz/",
    deepLink: (code) => `https://1xbet.co.tz/?code=${encodeURIComponent(code)}`
  },
  {
    key: "melbet",
    name: "Melbet",
    short: "Melbet",
    initials: "MB",
    badge: "Slip Ready",
    domains: ["melbet"],
    homeUrl: "https://melbet.com/",
    deepLink: (code) => `https://melbet.com/en?code=${encodeURIComponent(code)}`
  },
  {
    key: "betwinner",
    name: "BetWinner",
    short: "BetWinner",
    initials: "BW",
    badge: "Slip Ready",
    domains: ["betwinner"],
    homeUrl: "https://betwinner.com/",
    deepLink: (code) => `https://betwinner.com/en?code=${encodeURIComponent(code)}`
  },
  {
    key: "msport",
    name: "MSport",
    short: "MSport",
    initials: "MS",
    badge: "Slip Ready",
    domains: ["msport"],
    homeUrl: "https://www.msport.com/tz/",
    deepLink: (code, country = "tz") =>
      `https://www.msport.com/${country || "tz"}/?shareCode=${encodeURIComponent(code)}`
  },
  {
    key: "betway",
    name: "Betway",
    short: "Betway",
    initials: "BY",
    badge: "Slip Ready",
    domains: ["betway"],
    homeUrl: "https://www.betway.co.tz/",
    deepLink: (code) => `https://www.betway.co.tz/sport/soccer?bookingCode=${encodeURIComponent(code)}`
  }
];

export const DEFAULT_BOOKIE = BOOKIES[0].name;

export function findBookie(nameOrKey) {
  const q = String(nameOrKey || "").trim().toLowerCase();
  return (
    BOOKIES.find((b) => b.key === q || b.name.toLowerCase() === q || b.short.toLowerCase() === q) ||
    BOOKIES[0]
  );
}

// Tanzania manual first, Europe big second, Africa third
export const LEAGUE_ORDER = [
  "Tanzania Premier League",
  "Premier League",
  "La Liga",
  "Serie A",
  "Bundesliga",
  "Ligue 1",
  "Champions League",
  "Europa League",
  "Eredivisie",
  "Primeira Liga",
  "Super Lig",
  "CAF Champions",
  "CAF Confederation",
  "South Africa",
  "Egypt",
  "Morocco",
  "Algeria",
  "Tunisia",
  "Nigeria",
  "Ghana"
];

export const MORE_AFRICA_LEAGUES = ["Algeria", "Tunisia", "Nigeria", "Ghana", "CAF Confederation"];

export function eatDateKey(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Dar_es_Salaam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(d);
  return parts.replace(/-/g, "");
}

export function eatTodayLabel() {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Dar_es_Salaam",
    weekday: "short",
    day: "2-digit",
    month: "short"
  }).format(new Date());
}

export function safeId(raw) {
  return String(raw || "doc").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120) || "doc_1";
}

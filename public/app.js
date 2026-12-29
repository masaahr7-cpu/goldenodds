// GOLDENODDS Web & iOS PWA — shared One Account backend with Android app.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithRedirect,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

import {
  ADMIN_EMAILS,
  BOOKIES,
  DATABASE_ID,
  DEFAULT_BOOKIE,
  eatDateKey,
  findBookie,
  FIREBASE_CONFIG,
  GENERIC_SLIP_ERROR,
  safeId,
  SITE_ORIGIN,
  SLIP_PROXY_BASE_URL
} from "./config.js";
import { clear, copyText, el, fmtDate, fmtOdds, fmtTzs, openExternal, showToast } from "./dom.js";
import { fetchLiveMatches, mapManualFixtureToLive } from "./live-feed.js";
import {
  bookSelectionsViaBackend,
  consumeGuestQuota,
  convertSlipViaBackend,
  createNewSportyBetCode,
  downloadSlipImage,
  enrichSlipWithLive,
  formatSlipShareText,
  getCachedSportyBetSlip,
  getGuestQuotaRemaining,
  parseSlipInput,
  viewSlipViaBackend
} from "./slip-service.js";
import {
  renderAccount,
  renderAdminSystem,
  renderCompose,
  renderConverter,
  renderHome,
  renderLive,
  renderMyAccaContent,
  renderMySlips,
  renderPasteSlip,
  renderTipsters
} from "./views.js";

// Local-only fast auth flag (no Firebase Auth calls when true; Firebase files stay intact)
const USE_LOCAL_AUTH = true;
const LOCAL_USERS_KEY = "goldenodds_users";
const LOCAL_SESSION_KEY = "goldenodds_session";
const LOCAL_USER_DATA_PREFIX = "goldenodds_userdata_";
const LEADERBOARD_LOCAL_KEY = "goldenodds_leaderboard";
const LEADERBOARD_REST_URL = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/${DATABASE_ID}/documents/leaderboard`;

const fbApp = initializeApp(FIREBASE_CONFIG);
const auth = USE_LOCAL_AUTH ? null : getAuth(fbApp);
const STAY_LOGGED_KEY = "go_stay_logged_in";
const SESSION_BACKUP_KEY = "go_auth_session";
const LOCAL_SLIPS_KEY = "go_manual_slips";

function safeLeaderboardDocId(username) {
  return String(username || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

function cleanLeaderboardUsername(raw) {
  return String(raw || "")
    .replace(/[^a-zA-Z0-9_.\- ]/g, "")
    .trim()
    .slice(0, 30);
}

function sortLeaderboardTop10(entries) {
  return [...(Array.isArray(entries) ? entries : [])]
    .filter((e) => e && e.username)
    .map((e) => ({
      id: e.id || safeLeaderboardDocId(e.username),
      username: cleanLeaderboardUsername(e.username) || "Player",
      points: Math.max(0, Math.round(Number(e.points) || 0)),
      wins: Math.max(0, Math.round(Number(e.wins) || 0)),
      date: String(e.date || "")
    }))
    .sort((a, b) => (b.points - a.points) || (b.wins - a.wins) || a.username.localeCompare(b.username))
    .slice(0, 10);
}

function loadLocalLeaderboard() {
  try {
    const raw = JSON.parse(localStorage.getItem(LEADERBOARD_LOCAL_KEY) || "[]");
    return sortLeaderboardTop10(Array.isArray(raw) ? raw : []);
  } catch {
    return [];
  }
}

function saveLocalLeaderboard(entries) {
  const top10 = sortLeaderboardTop10(entries);
  try {
    localStorage.setItem(LEADERBOARD_LOCAL_KEY, JSON.stringify(top10));
  } catch {}
  return top10;
}

function parseFirestoreLeaderboardDoc(docItem) {
  const f = docItem?.fields || {};
  const idPart = String(docItem?.name || "").split("/").pop() || "";
  const username = cleanLeaderboardUsername(f.username?.stringValue || idPart || "Player") || "Player";
  const points = Number(f.points?.integerValue ?? f.points?.doubleValue ?? 0);
  const wins = Number(f.wins?.integerValue ?? f.wins?.doubleValue ?? 0);
  return {
    id: idPart || safeLeaderboardDocId(username),
    username,
    points: Number.isFinite(points) ? Math.max(0, Math.round(points)) : 0,
    wins: Number.isFinite(wins) ? Math.max(0, Math.round(wins)) : 0,
    date: String(f.date?.stringValue || "")
  };
}

function isWinningSlip(slip) {
  if (!slip) return false;
  if (String(slip.status || "").toUpperCase() === "WON") return true;
  const legs = Array.isArray(slip.legs) ? slip.legs : [];
  return legs.length > 0 && legs.every((l) => String(l?.status || l?.result || "").toUpperCase() === "WON");
}

function upsertLocalLeaderboardEntry({ username, points, wins = 1, date = new Date().toISOString() }) {
  const cleanName = cleanLeaderboardUsername(username);
  const id = safeLeaderboardDocId(cleanName);
  if (!id || cleanName.length < 2) return loadLocalLeaderboard();
  const current = loadLocalLeaderboard();
  const existing = current.find((e) => safeLeaderboardDocId(e.username) === id);
  const addPts = Math.min(5000, Math.max(0, Math.round(Number(points) || 0)));
  const addWins = Math.min(10, Math.max(0, Math.round(Number(wins) || 0)));
  const nextEntry = {
    id,
    username: cleanName,
    points: Math.min(10000000, (existing ? existing.points : 0) + addPts),
    wins: Math.min(100000, (existing ? existing.wins : 0) + addWins),
    date
  };
  const merged = [nextEntry, ...current.filter((e) => safeLeaderboardDocId(e.username) !== id)];
  return saveLocalLeaderboard(merged);
}

async function fetchGlobalLeaderboard() {
  state.leaderboardLoading = true;
  if (state.route === "/ranks") render();

  // 1) Try Vercel serverless API (/api/leaderboard)
  try {
    const apiRes = await fetch("/api/leaderboard", { method: "GET", headers: { Accept: "application/json" } });
    if (apiRes.ok) {
      const data = await apiRes.json();
      if (data && data.success && Array.isArray(data.leaderboard)) {
        state.leaderboard = saveLocalLeaderboard(data.leaderboard);
        state.leaderboardSource = "global";
        state.leaderboardLoading = false;
        if (state.route === "/ranks") render();
        return state.leaderboard;
      }
    }
  } catch {}

  // 2) Fallback: Direct Firestore REST API (no Auth required)
  try {
    const fsRes = await fetch(`${LEADERBOARD_REST_URL}?pageSize=100`, {
      method: "GET",
      headers: { Accept: "application/json" }
    });
    if (fsRes.ok) {
      const data = await fsRes.json();
      const docs = Array.isArray(data?.documents) ? data.documents : [];
      const parsed = docs.map(parseFirestoreLeaderboardDoc);
      state.leaderboard = saveLocalLeaderboard(parsed);
      state.leaderboardSource = "global";
      state.leaderboardLoading = false;
      if (state.route === "/ranks") render();
      return state.leaderboard;
    }
  } catch {}

  // 3) Offline / failure fallback: localStorage goldenodds_leaderboard (never blank if cached)
  state.leaderboard = loadLocalLeaderboard();
  state.leaderboardSource = "local";
  state.leaderboardLoading = false;
  if (state.route === "/ranks") render();
  return state.leaderboard;
}

async function submitLeaderboardWin({ username, points, wins = 1, date = new Date().toISOString() }) {
  const cleanName = cleanLeaderboardUsername(username);
  const docId = safeLeaderboardDocId(cleanName);
  const addPts = Math.min(5000, Math.max(10, Math.round(Number(points) || 10)));
  const addWins = Math.min(10, Math.max(1, Math.round(Number(wins) || 1)));
  if (!docId || cleanName.length < 2) return { ok: false, source: "invalid" };

  // Immediately update local cache so offline users never lose their rank
  state.leaderboard = upsertLocalLeaderboardEntry({ username: cleanName, points: addPts, wins: addWins, date });
  render();

  // 1) Try Vercel serverless API (/api/leaderboard)
  try {
    const apiRes = await fetch("/api/leaderboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: cleanName, points: addPts, wins: addWins, date })
    });
    if (apiRes.ok) {
      const data = await apiRes.json();
      if (data && data.success && Array.isArray(data.leaderboard)) {
        state.leaderboard = saveLocalLeaderboard(data.leaderboard);
        state.leaderboardSource = "global";
        render();
        return { ok: true, source: "global" };
      }
    }
  } catch {}

  // 2) Fallback: Direct Firestore REST API (no Auth required)
  try {
    let prevPoints = 0;
    let prevWins = 0;
    const getRes = await fetch(`${LEADERBOARD_REST_URL}/${encodeURIComponent(docId)}`, {
      method: "GET",
      headers: { Accept: "application/json" }
    });
    if (getRes.ok) {
      const existing = parseFirestoreLeaderboardDoc(await getRes.json());
      prevPoints = existing.points;
      prevWins = existing.wins;
    }
    const nextPoints = Math.min(10000000, prevPoints + addPts);
    const nextWins = Math.min(100000, prevWins + addWins);
    const patchUrl =
      `${LEADERBOARD_REST_URL}/${encodeURIComponent(docId)}` +
      `?updateMask.fieldPaths=username&updateMask.fieldPaths=points&updateMask.fieldPaths=wins&updateMask.fieldPaths=date`;
    const patchRes = await fetch(patchUrl, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: {
          username: { stringValue: cleanName },
          points: { integerValue: String(nextPoints) },
          wins: { integerValue: String(nextWins) },
          date: { stringValue: date }
        }
      })
    });
    if (patchRes.ok) {
      await fetchGlobalLeaderboard();
      return { ok: true, source: "global" };
    }
  } catch {}

  state.leaderboardSource = "local";
  render();
  return { ok: false, source: "local" };
}

function formatLocalDisplayName(raw) {
  const s = String(raw || "").trim();
  if (!s) return "Member";
  return s === s.toLowerCase() ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

async function hashPasswordSha256(password) {
  const data = new TextEncoder().encode(String(password || ""));
  if (typeof crypto !== "undefined" && crypto.subtle && typeof crypto.subtle.digest === "function") {
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  throw new Error("SHA-256 not available in this browser.");
}

function readLocalUsers() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_USERS_KEY) || "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function saveLocalUsers(users) {
  localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users || {}));
}

function readLocalSession() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_SESSION_KEY) || "null");
    return raw && raw.username ? raw : null;
  } catch {
    return null;
  }
}

function saveLocalSession(session) {
  if (!session) {
    localStorage.removeItem(LOCAL_SESSION_KEY);
    return;
  }
  localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(session));
}

function buildLocalUser(session) {
  const key = String(session.username || "").toLowerCase().trim();
  const displayName = session.displayName || formatLocalDisplayName(session.username);
  return {
    uid: key,
    username: key,
    displayName,
    email: "",
    emailVerified: false,
    isLocal: true
  };
}

function loadLocalUserData(usernameKey) {
  try {
    const raw = JSON.parse(localStorage.getItem(`${LOCAL_USER_DATA_PREFIX}${usernameKey}`) || "null");
    if (raw && typeof raw === "object") {
      return {
        savedSlips: Array.isArray(raw.savedSlips) ? raw.savedSlips : [],
        mySlips: Array.isArray(raw.mySlips) ? raw.mySlips : [],
        convertedCodes: Array.isArray(raw.convertedCodes) ? raw.convertedCodes : [],
        history: Array.isArray(raw.history) ? raw.history : []
      };
    }
  } catch {}
  return { savedSlips: [], mySlips: [], convertedCodes: [], history: [] };
}

function saveLocalUserData(usernameKey) {
  if (!usernameKey) return;
  try {
    localStorage.setItem(
      `${LOCAL_USER_DATA_PREFIX}${usernameKey}`,
      JSON.stringify({
        savedSlips: (state.savedSlips || []).slice(0, 50),
        mySlips: (state.mySlips || []).slice(0, 50),
        convertedCodes: (state.convertedCodes || []).slice(0, 50),
        history: (state.history || []).slice(0, 50)
      })
    );
  } catch {}
}

function applyLocalSessionToState(session) {
  const user = buildLocalUser(session);
  state.user = user;
  state.profile = {
    name: user.displayName,
    username: user.username,
    role: "USER",
    defaultBookie: state.defaultBookie
  };
  const data = loadLocalUserData(user.uid);
  state.savedSlips = data.savedSlips;
  state.mySlips = data.mySlips;
  state.convertedCodes = data.convertedCodes;
  state.history = data.history;
  state.devices = [];
  state.authError = "";
  state.authNotice = "";
}

function readStayLoggedIn() {
  return localStorage.getItem(STAY_LOGGED_KEY) !== "0";
}

function saveSessionBackup(user) {
  try {
    if (!user) {
      localStorage.removeItem(SESSION_BACKUP_KEY);
      return;
    }
    localStorage.setItem(
      SESSION_BACKUP_KEY,
      JSON.stringify({
        uid: user.uid,
        email: user.email || "",
        displayName: user.displayName || "",
        phoneNumber: user.phoneNumber || "",
        savedAt: Date.now()
      })
    );
  } catch {}
}

function loadSessionBackup() {
  try {
    const raw = JSON.parse(localStorage.getItem(SESSION_BACKUP_KEY) || "null");
    return raw && raw.uid ? raw : null;
  } catch {
    return null;
  }
}

function loadLocalManualSlips() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_SLIPS_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveLocalManualSlips(list) {
  try {
    localStorage.setItem(LOCAL_SLIPS_KEY, JSON.stringify(list.slice(0, 40)));
  } catch {}
}

function applyAuthPersistence(stay = readStayLoggedIn()) {
  if (USE_LOCAL_AUTH || !auth) return Promise.resolve();
  const mode = stay ? browserLocalPersistence : browserSessionPersistence;
  return setPersistence(auth, mode).catch(() => {});
}

function formatAuthError(err, mode = "login") {
  const code = err?.code || "";
  if (code === "auth/invalid-credential" || code === "auth/wrong-password") {
    return "Wrong email or password. Please double-check and try again.";
  }
  if (code === "auth/user-not-found") {
    return "No account found for this email. Tap Register to create one.";
  }
  if (code === "auth/invalid-email") {
    return "Invalid email address format.";
  }
  if (code === "auth/email-already-in-use") {
    return "Account already exists for this email. Tap Sign In instead.";
  }
  if (code === "auth/weak-password") {
    return "Password is too weak. Use at least 6 characters.";
  }
  if (code === "auth/network-request-failed") {
    return "Network error. Check your internet connection and try again.";
  }
  if (code === "auth/too-many-requests") {
    return "Too many attempts. Wait a minute and try again.";
  }
  if (code === "auth/user-disabled") {
    return "This account has been disabled. Contact support.";
  }
  if (code === "auth/unauthorized-domain") {
    return `Domain (${window.location.hostname}) is not authorized in Firebase Console > Authentication > Authorized Domains.`;
  }
  const rawMsg = String(err?.message || "").toLowerCase();
  const isDisabledProvider =
    code === "auth/operation-not-allowed" ||
    rawMsg.includes("operation-not-allowed") ||
    rawMsg.includes("operation is not allowed") ||
    rawMsg.includes("sign-in provider is disabled") ||
    rawMsg.includes("provider is disabled");
  if (isDisabledProvider) {
    if (mode === "google") {
      return "Google login haija-washwa kwenye Firebase. Mmiliki awashe Google kwenye Firebase Console > Authentication > Sign-in method.";
    }
    return "Email login haija-washwa kwenye Firebase. Mmiliki awashe Email/Password kwenye Firebase Console > Authentication > Sign-in method.";
  }
  if (mode === "register") return "Could not create account. Check your email, password, and internet connection.";
  if (mode === "reset") return "Could not send reset email. Check the address and try again.";
  if (mode === "google") return "Google sign-in failed - please use Email login or allow popups for goldenodds.co.tz";
  return "Could not sign in. Check your details and internet connection.";
}

const authPersistenceReady = USE_LOCAL_AUTH ? Promise.resolve() : applyAuthPersistence(readStayLoggedIn());
const db = initializeFirestore(fbApp, {}, DATABASE_ID);

// ---------- Device Identity ----------
function getOrCreateDeviceId() {
  let id = localStorage.getItem("go_device_id");
  if (!id) {
    id = "web_" + Math.random().toString(36).slice(2, 12) + "_" + Date.now().toString(36);
    localStorage.setItem("go_device_id", id);
  }
  return id;
}

function detectDeviceName() {
  const ua = navigator.userAgent || "";
  if (/iPhone/i.test(ua)) return "iPhone Safari";
  if (/iPad/i.test(ua)) return "iPad Safari";
  if (/Android/i.test(ua)) return "Android Browser";
  if (/Mac/i.test(ua)) return "Mac Browser";
  if (/Win/i.test(ua)) return "Windows Browser";
  if (/Linux/i.test(ua)) return "Linux Browser";
  return "Web Browser";
}

function isIosSafariNotStandalone() {
  const ua = navigator.userAgent || "";
  const isIos = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  return isIos && isSafari && !standalone;
}

function loadLocalAcca() {
  try {
    const raw = JSON.parse(localStorage.getItem("go_active_acca") || "null");
    if (raw && Array.isArray(raw.legs)) {
      return {
        legs: raw.legs,
        stakeTzs: Number(raw.stakeTzs) || 2000,
        defaultBookie: raw.defaultBookie || DEFAULT_BOOKIE
      };
    }
  } catch {}
  return { legs: [], stakeTzs: 2000, defaultBookie: DEFAULT_BOOKIE };
}

function saveLocalAcca() {
  try {
    localStorage.setItem(
      "go_active_acca",
      JSON.stringify({ legs: state.legs, stakeTzs: state.stakeTzs, defaultBookie: state.defaultBookie })
    );
  } catch {}
}

// ---------- App State ----------
const localDraft = loadLocalAcca();
const state = {
  route: "/",
  slipRouteParams: null,
  user: null,
  profile: null,
  deviceId: getOrCreateDeviceId(),
  deviceName: detectDeviceName(),
  defaultBookie: localDraft.defaultBookie,
  legs: localDraft.legs,
  stakeTzs: localDraft.stakeTzs,
  publicSlips: [],
  tipsters: [],
  leaderboard: loadLocalLeaderboard(),
  leaderboardSource: "local",
  leaderboardLoading: false,
  notifications: [],
  trendingSlips: [],
  manualFixtures: [],
  liveApiMatches: [],
  liveMatches: [],
  liveDayOffset: 0,
  liveLeagueFilter: "All",
  liveSearch: "",
  liveLoading: false,
  liveUpdatedAt: 0,
  liveOffline: false,
  homeSearch: "",
  mySlips: [],
  savedAccas: [],
  savedSlips: [],
  favourites: [],
  followedTipsters: [],
  convertedCodes: [],
  history: [],
  devices: [],
  likedSlipIds: new Set(),
  pasteRaw: "",
  pasteBookie: localDraft.defaultBookie,
  pasteLoading: false,
  pasteError: "",
  extractedSlipCode: "",
  extractedSlipBookie: "",
  showManualSlipFallback: false,
  manualSlipCode: "",
  manualSlipOdds: "",
  manualSlipLegs: "",
  localSavedSlips: loadLocalManualSlips(),
  activePastedSlip: null,
  editingLegIdx: -1,
  editedSlipSaved: false,
  creatingNewCode: false,
  createdSlipResult: null,
  createdSlipError: null,
  lastCreateCodeAt: 0,
  activeConversions: {},
  convertingTo: "",
  convertTargetKey: "1xbet",
  guestRemaining: getGuestQuotaRemaining(),
  convInput: "",
  convFromBookie: "SportyBet TZ",
  convToBookie: "1xBet TZ",
  convLoading: false,
  convResult: null,
  authTab: "login",
  useLocalAuth: USE_LOCAL_AUTH,
  ageOk: false,
  stayLoggedIn: readStayLoggedIn(),
  authError: "",
  authNotice: "",
  googleLoading: false,
  systemMetrics: null,
  modal: null,
  deferredPrompt: null,
  readNotifsAt: Number(localStorage.getItem("go_notif_read_at") || 0)
};

let userUnsubs = [];
let ownDeviceSeen = false;
let localAccaUpdatedAt = 0;
let stakeSyncTimer = null;
let liveRefreshTimer = null;

// ---------- Route Metadata & History API Router ----------
const ROUTE_META = {
  "/": ["GOLDENODDS — Read the Game. Beat the Odds.", "Daily football slips, live scores, tipster rankings, My Acca, Paste Slip viewer, and booking code converter."],
  "/live": ["Live Stats — GOLDENODDS", "Today's live football scores across Tanzania, Premier League, La Liga, Serie A, Bundesliga, Champions League, and Africa."],
  "/paste-slip": ["Paste Slip / Weka Code — GOLDENODDS", "Paste any booking link or code across SportyBet TZ, 1xBet TZ, Melbet, BetWinner, MSport, and Betway to inspect legs and convert."],
  "/converter": ["Slip Code Converter — GOLDENODDS", "Convert booking codes cleanly between SportyBet TZ, 1xBet TZ, Melbet, BetWinner, MSport, and Betway."],
  "/ranks": ["Tipsters & Ranks — GOLDENODDS", "Ranked football tipsters, statistical picks, and Challengers ordered by verified ROI."],
  "/tipsters": ["Tipsters & Ranks — GOLDENODDS", "Ranked football tipsters, statistical picks, and Challengers ordered by verified ROI."],
  "/my-slips": ["My Slips — GOLDENODDS", "Your published slips, saved accas, saved pasted slips, favourites, followed tipsters, and history synced with Android."],
  "/compose": ["Compose Slip — GOLDENODDS", "Publish a new football slip live to both Android and Web feeds."],
  "/account": ["One Account — GOLDENODDS", "Sign in with Email or Google to sync your profile, slips, My Acca, and devices across Android, Web, and iOS."],
  "/admin/system": ["System Status — GOLDENODDS", "Service status and daily usage metrics."]
};

function parseRoute(pathname) {
  const clean = (pathname || "/").replace(/\/+$/, "") || "/";
  const slipMatch = clean.match(/^\/slip\/([^/]+)\/([^/]+)$/i);
  if (slipMatch) {
    return {
      route: "/paste-slip",
      slipParams: {
        bookieKey: decodeURIComponent(slipMatch[1]),
        code: decodeURIComponent(slipMatch[2]).toUpperCase()
      }
    };
  }
  if (clean === "/tipsters") return { route: "/ranks", slipParams: null };
  if (ROUTE_META[clean]) return { route: clean, slipParams: null };
  return { route: "/", slipParams: null };
}

function updateSeoForRoute(route, slipParams) {
  const [title, desc] = slipParams
    ? [`${findBookie(slipParams.bookieKey).short} Slip ${slipParams.code} — GOLDENODDS`, `View legs, live status, and convert booking code ${slipParams.code} on GOLDENODDS.`]
    : ROUTE_META[route] || ROUTE_META["/"];
  document.title = title;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute("content", desc);
  const canon = document.getElementById("canonical-link");
  const path = slipParams ? `/slip/${encodeURIComponent(slipParams.bookieKey)}/${encodeURIComponent(slipParams.code)}` : route;
  if (canon) canon.setAttribute("href", `${SITE_ORIGIN}${path}`);
}

function go(path, replace = false) {
  const prevRoute = state.route;
  const parsed = parseRoute(path);
  state.route = parsed.route;
  state.slipRouteParams = parsed.slipParams;
  state.modal = null;
  if (replace) history.replaceState({}, "", path);
  else if (location.pathname !== path) history.pushState({}, "", path);
  updateSeoForRoute(parsed.route, parsed.slipParams);
  render();
  if (prevRoute !== parsed.route) {
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  if (parsed.slipParams) {
    const b = findBookie(parsed.slipParams.bookieKey);
    state.pasteBookie = b.name;
    state.pasteRaw = parsed.slipParams.code;
    viewPastedSlip(false);
  }
  if (parsed.route === "/ranks") {
    fetchGlobalLeaderboard();
  }
  if (parsed.route === "/admin/system") {
    refreshSystemMetrics();
  }
}

window.addEventListener("popstate", () => {
  const parsed = parseRoute(location.pathname);
  state.route = parsed.route;
  state.slipRouteParams = parsed.slipParams;
  updateSeoForRoute(parsed.route, parsed.slipParams);
  render();
});

// ---------- Live Fixtures Merge ----------
function rebuildLiveMatches() {
  const manual = state.liveDayOffset === 0 ? state.manualFixtures : [];
  state.liveMatches = [...manual, ...state.liveApiMatches];
  if (state.activePastedSlip) {
    const prevJson = JSON.stringify((state.activePastedSlip.legs || []).map((l) => [l.status, l.liveScore, l.liveMinute]));
    const enriched = enrichSlipWithLive(state.activePastedSlip, state.liveMatches);
    const nextJson = JSON.stringify((enriched.legs || []).map((l) => [l.status, l.liveScore, l.liveMinute]));
    state.activePastedSlip = enriched;
    return prevJson !== nextJson;
  }
  return false;
}

async function refreshLive(showMsg = false) {
  state.liveLoading = true;
  if (showMsg && state.route === "/live") render();
  const res = await fetchLiveMatches(state.liveDayOffset);
  state.liveApiMatches = res.matches || [];
  state.liveUpdatedAt = res.updatedAt || Date.now();
  state.liveOffline = Boolean(res.isOffline);
  state.liveLoading = false;
  const slipChanged = rebuildLiveMatches();
  // Only re-render if user is viewing Live/Home, explicitly hit Refresh, or active slip live score changed
  if (showMsg || state.route === "/live" || state.route === "/" || slipChanged) {
    render();
  }
  if (showMsg) {
    showToast(res.isOffline ? "Showing cached live fixtures (offline)." : `Updated ${state.liveMatches.length} matches.`);
  }
}

// ---------- Firestore Sync Helpers ----------
function clearUserListeners() {
  userUnsubs.forEach((fn) => {
    try { fn(); } catch {}
  });
  userUnsubs = [];
  ownDeviceSeen = false;
}

async function ensureUserProfile(user) {
  const ref = doc(db, "users", user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const isFounder = user.emailVerified && ADMIN_EMAILS.has(String(user.email || "").toLowerCase());
      await setDoc(ref, {
        uid: user.uid,
        name: user.displayName || (user.email ? user.email.split("@")[0] : "GOLDENODDS Member"),
        email: user.email || "",
        phone: user.phoneNumber || "",
        role: isFounder ? "founder" : "user",
        defaultBookie: state.defaultBookie || DEFAULT_BOOKIE,
        ageConfirmed18: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  } catch {}
}

async function registerThisDevice(user) {
  try {
    await setDoc(
      doc(db, "users", user.uid, "devices", state.deviceId),
      {
        deviceId: state.deviceId,
        deviceName: state.deviceName,
        platform: /iPhone|iPad|iPod/i.test(navigator.userAgent || "") ? "ios-web" : "web",
        lastActiveAt: serverTimestamp()
      },
      { merge: true }
    );
  } catch {}
}

async function logHistory(type, title, meta = "") {
  if (!state.user) return;
  if (state.user.isLocal) {
    state.history = [{ type, title, meta, createdAt: Date.now() }, ...(state.history || [])].slice(0, 50);
    saveLocalUserData(state.user.uid);
    return;
  }
  try {
    await addDoc(collection(db, "users", state.user.uid, "history"), {
      type,
      title,
      meta,
      createdAt: serverTimestamp()
    });
  } catch {}
}

async function pushActiveAccaToCloud() {
  saveLocalAcca();
  if (!state.user || state.user.isLocal) return;
  localAccaUpdatedAt = Date.now();
  try {
    await setDoc(doc(db, "users", state.user.uid, "active_acca", "current"), {
      legs: state.legs.slice(0, 30),
      stakeTzs: Number(state.stakeTzs) || 2000,
      defaultBookie: state.defaultBookie || DEFAULT_BOOKIE,
      updatedByDeviceId: state.deviceId,
      updatedAt: serverTimestamp()
    });
  } catch {}
}

function attachUserListeners(user) {
  clearUserListeners();

  // Profile
  userUnsubs.push(
    onSnapshot(doc(db, "users", user.uid), (snap) => {
      if (!snap.exists()) return;
      state.profile = snap.data();
      if (state.profile?.defaultBookie) {
        state.defaultBookie = state.profile.defaultBookie;
        saveLocalAcca();
      }
      render();
    }, () => {})
  );

  // Active My Acca (echo-guarded two-way sync with Android)
  userUnsubs.push(
    onSnapshot(doc(db, "users", user.uid, "active_acca", "current"), (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() || {};
      if (d.updatedByDeviceId === state.deviceId && Date.now() - localAccaUpdatedAt < 5000) return;
      if (Array.isArray(d.legs)) state.legs = d.legs;
      if (Number.isFinite(Number(d.stakeTzs))) state.stakeTzs = Number(d.stakeTzs);
      if (d.defaultBookie) state.defaultBookie = d.defaultBookie;
      saveLocalAcca();
      render();
    }, () => {})
  );

  // Devices + Remote Logout Revocation
  userUnsubs.push(
    onSnapshot(collection(db, "users", user.uid, "devices"), (snap) => {
      const list = snap.docs.map((d) => ({ deviceId: d.id, ...d.data() }));
      state.devices = list;
      const hasSelf = list.some((d) => d.deviceId === state.deviceId);
      if (hasSelf) ownDeviceSeen = true;
      else if (ownDeviceSeen && state.user) {
        showToast("This device was logged out from another device.");
        signOut(auth).catch(() => {});
        return;
      }
      render();
    }, () => {})
  );

  // Saved Accas
  userUnsubs.push(
    onSnapshot(query(collection(db, "my_accas"), where("userId", "==", user.uid)), (snap) => {
      state.savedAccas = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      render();
    }, () => {})
  );

  // Published Slips
  userUnsubs.push(
    onSnapshot(query(collection(db, "slips"), where("userId", "==", user.uid)), (snap) => {
      state.mySlips = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      render();
    }, () => {})
  );

  // Saved Pasted Slips
  userUnsubs.push(
    onSnapshot(collection(db, "users", user.uid, "saved_slips"), (snap) => {
      state.savedSlips = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.savedAt?.toMillis?.() || 0) - (a.savedAt?.toMillis?.() || 0));
      render();
    }, () => {})
  );

  // Favourites
  userUnsubs.push(
    onSnapshot(collection(db, "users", user.uid, "favourites"), (snap) => {
      state.favourites = snap.docs.map((d) => ({ favId: d.id, ...d.data() }));
      render();
    }, () => {})
  );

  // Followed Tipsters
  userUnsubs.push(
    onSnapshot(collection(db, "follows"), (snap) => {
      state.followedTipsters = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((f) => f.userId === user.uid);
      render();
    }, () => {})
  );

  // Likes
  userUnsubs.push(
    onSnapshot(query(collection(db, "likes"), where("userId", "==", user.uid)), (snap) => {
      state.likedSlipIds = new Set(snap.docs.map((d) => d.data()?.slipId).filter(Boolean));
      render();
    }, () => {})
  );

  // Converted Codes
  userUnsubs.push(
    onSnapshot(collection(db, "users", user.uid, "converted_codes"), (snap) => {
      state.convertedCodes = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      render();
    }, () => {})
  );

  // History
  userUnsubs.push(
    onSnapshot(
      query(collection(db, "users", user.uid, "history"), orderBy("createdAt", "desc"), limit(30)),
      (snap) => {
        state.history = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        render();
      },
      () => {}
    )
  );
}

// ---------- Public Real-Time Listeners ----------
function attachPublicListeners() {
  onSnapshot(
    query(collection(db, "slips"), orderBy("createdAt", "desc"), limit(40)),
    (snap) => {
      state.publicSlips = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      render();
    },
    () => {}
  );

  onSnapshot(collection(db, "tipsters"), (snap) => {
    state.tipsters = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    render();
  }, () => {});

  onSnapshot(
    query(collection(db, "notifications"), orderBy("createdAt", "desc"), limit(20)),
    (snap) => {
      state.notifications = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      updateHeaderAndNav();
    },
    () => {}
  );

  onSnapshot(
    query(collection(db, "pasted_slips"), orderBy("viewCount", "desc"), limit(5)),
    (snap) => {
      state.trendingSlips = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderRightPanel();
    },
    () => {}
  );

  onSnapshot(collection(db, "cached_fixtures"), (snap) => {
    state.manualFixtures = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((f) => String(f.league || "").toLowerCase().includes("tanzania") || f.isManualTanzania === true)
      .map(mapManualFixtureToLive);
    rebuildLiveMatches();
    render();
  }, () => {});
}

// ---------- Slip & Converter Actions ----------
async function viewPastedSlip(forceRefresh = false) {
  const parsed = parseSlipInput(state.pasteRaw, state.pasteBookie);
  if (!parsed) {
    state.pasteError = "Paste a SportyBet link or booking code first.";
    render();
    return;
  }
  if (parsed.invalidBookieUrl) {
    state.extractedSlipCode = "";
    state.extractedSlipBookie = "";
    state.pasteError = parsed.error || "This is not a SportyBet link, please paste SportyBet share link";
    render();
    return;
  }
  if (!parsed.code) {
    state.pasteBookie = parsed.bookie.name;
    state.extractedSlipCode = "";
    state.extractedSlipBookie = parsed.bookie.short;
    state.showManualSlipFallback = true;
    state.pasteError = "SportyBet blocked auto-read. Paste your Bet Code + Odds manually";
    render();
    return;
  }
  if (!state.user && getGuestQuotaRemaining() <= 0) {
    state.pasteError = "Daily guest limit reached (5/5). Sign in for unlimited slip views.";
    render();
    return;
  }

  // Instant display if SportyBet code is already cached in localStorage (key: sportybet_5AP5QE)
  if (!forceRefresh && parsed.bookie.key === "sportybet") {
    const cached = getCachedSportyBetSlip(parsed.code);
    if (cached) {
      state.pasteBookie = parsed.bookie.name;
      state.extractedSlipCode = parsed.code;
      state.extractedSlipBookie = parsed.bookie.short;
      state.manualSlipCode = parsed.code;
      state.pasteLoading = false;
      state.pasteError = "";
      state.pasteAutoReadFailed = false;
      state.showManualSlipFallback = false;
      state.activeConversions = {};
      state.editingLegIdx = -1;
      state.editedSlipSaved = false;
      state.createdSlipResult = null;
      state.createdSlipError = null;
      state.activePastedSlip = enrichSlipWithLive(cached, state.liveMatches);
      render();
      requestAnimationFrame(() => {
        document.getElementById("active-pasted-slip-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      return;
    }
  }

  state.pasteBookie = parsed.bookie.name;
  state.extractedSlipCode = parsed.code;
  state.extractedSlipBookie = parsed.bookie.short;
  state.manualSlipCode = parsed.code;
  state.pasteLoading = true;
  state.pasteError = "";
  state.pasteAutoReadFailed = false;
  state.showManualSlipFallback = false;
  state.activeConversions = {};
  render();

  const res = await viewSlipViaBackend({
    db,
    getDoc,
    doc,
    bookie: parsed.bookie,
    code: parsed.code,
    country: parsed.country,
    forceRefresh
  });

  state.pasteLoading = false;
  if (!res.ok) {
    state.pasteAutoReadFailed = true;
    state.showManualSlipFallback = false;
    state.manualSlipCode = parsed.code;
    state.pasteError = `Could not auto-read ${parsed.bookie.short} ${parsed.code} right now. Tap Retry or Open ${parsed.bookie.short}.`;
    render();
    return;
  }

  if (!state.user) {
    consumeGuestQuota();
    state.guestRemaining = getGuestQuotaRemaining();
  }

  state.pasteAutoReadFailed = false;
  state.showManualSlipFallback = false;
  state.editingLegIdx = -1;
  state.editedSlipSaved = false;
  state.createdSlipResult = null;
  state.createdSlipError = null;
  state.activePastedSlip = enrichSlipWithLive(res.slip, state.liveMatches);
  logHistory("view_slip", `Viewed ${parsed.bookie.short} ${parsed.code}`, `${(res.slip.legs || []).length} legs`);
  render();
  // Scroll smoothly ONCE when user explicitly loads a slip (never on Live refresh)
  requestAnimationFrame(() => {
    document.getElementById("active-pasted-slip-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

async function convertActiveSlip(targetBookie) {
  const slip = state.activePastedSlip;
  if (!slip) return;
  if (!state.user && getGuestQuotaRemaining() <= 0) {
    showToast("Sign in for unlimited conversions.");
    return;
  }
  state.convertingTo = targetBookie.name;
  render();
  const fromB = findBookie(slip.bookmakerKey || slip.bookmakerName);
  const res = await convertSlipViaBackend({
    db,
    getDoc,
    doc,
    fromBookie: fromB,
    toBookie: targetBookie,
    code: slip.code,
    country: slip.country || "tz"
  });
  state.convertingTo = "";
  state.activeConversions[targetBookie.name] = res;
  if (res.ok) {
    if (!state.user) {
      consumeGuestQuota();
      state.guestRemaining = getGuestQuotaRemaining();
    } else if (state.user.isLocal) {
      state.convertedCodes = [
        {
          userId: state.user.uid,
          fromBookie: fromB.name,
          toBookie: targetBookie.name,
          sourceCode: slip.code,
          convertedCode: res.code,
          totalOdds: res.totalOdds,
          createdAt: Date.now()
        },
        ...(state.convertedCodes || [])
      ].slice(0, 50);
      state.history = [
        { type: "convert", title: `${fromB.short} ${slip.code} → ${targetBookie.short} ${res.code}`, createdAt: Date.now() },
        ...(state.history || [])
      ].slice(0, 50);
      saveLocalUserData(state.user.uid);
    } else {
      try {
        await addDoc(collection(db, "users", state.user.uid, "converted_codes"), {
          fromBookie: fromB.name,
          toBookie: targetBookie.name,
          sourceCode: slip.code,
          convertedCode: res.code,
          totalOdds: res.totalOdds,
          createdAt: serverTimestamp()
        });
      } catch {}
      logHistory("convert", `${fromB.short} ${slip.code} → ${targetBookie.short} ${res.code}`);
    }
    showToast(`Converted to ${targetBookie.short}: ${res.code}`);
  } else {
    showToast(res.failedLeg || res.error || GENERIC_SLIP_ERROR);
  }
  render();
}

async function runStandaloneConvert() {
  const parsed = parseSlipInput(state.convInput, state.convFromBookie);
  if (!parsed || !parsed.code) return showToast("Enter a valid booking code or link.");
  if (!state.user && getGuestQuotaRemaining() <= 0) {
    showToast("Sign in for unlimited conversions.");
    return go("/account");
  }
  const fromB = parsed.autoDetected ? parsed.bookie : findBookie(state.convFromBookie);
  const toB = findBookie(state.convToBookie);
  if (fromB.key === toB.key) return showToast("Choose a different target bookie.");

  state.convFromBookie = fromB.name;
  state.convLoading = true;
  state.convResult = null;
  render();

  const res = await convertSlipViaBackend({
    db,
    getDoc,
    doc,
    fromBookie: fromB,
    toBookie: toB,
    code: parsed.code,
    country: parsed.country || "tz"
  });
  state.convLoading = false;
  state.convResult = res;

  if (res.ok) {
    if (!state.user) {
      consumeGuestQuota();
      state.guestRemaining = getGuestQuotaRemaining();
    } else if (state.user.isLocal) {
      state.convertedCodes = [
        {
          userId: state.user.uid,
          fromBookie: fromB.name,
          toBookie: toB.name,
          sourceCode: parsed.code,
          convertedCode: res.code,
          totalOdds: res.totalOdds,
          createdAt: Date.now()
        },
        ...(state.convertedCodes || [])
      ].slice(0, 50);
      saveLocalUserData(state.user.uid);
      logHistory("convert", `${fromB.short} ${parsed.code} → ${toB.short} ${res.code}`);
    } else {
      try {
        await addDoc(collection(db, "users", state.user.uid, "converted_codes"), {
          fromBookie: fromB.name,
          toBookie: toB.name,
          sourceCode: parsed.code,
          convertedCode: res.code,
          totalOdds: res.totalOdds,
          createdAt: serverTimestamp()
        });
      } catch {}
      logHistory("convert", `${fromB.short} ${parsed.code} → ${toB.short} ${res.code}`);
    }
  }
  render();
}

async function refreshSystemMetrics() {
  if (!state.user) return;
  try {
    const token = await state.user.getIdToken();
    const res = await fetch(`${SLIP_PROXY_BASE_URL}/systemStatus`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) {
      state.systemMetrics = await res.json();
      render();
      return;
    }
  } catch {}
  try {
    const d = eatDateKey(0);
    const isoDay = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
    const snap = await getDoc(doc(db, "system_metrics", isoDay));
    state.systemMetrics = snap.exists()
      ? snap.data()
      : { online: false, creditsRemaining: null, viewsToday: 0, conversionsToday: 0 };
  } catch {
    state.systemMetrics = { online: false, creditsRemaining: null, viewsToday: 0, conversionsToday: 0 };
  }
  render();
}

// ---------- Actions Bound to Views ----------
const actions = {
  go,
  refreshLive,
  refreshSystemMetrics,

  setHomeSearch(v) {
    state.homeSearch = v;
    render();
  },
  setLiveDay(off) {
    state.liveDayOffset = off;
    refreshLive(false);
  },
  setLiveSearch(v) {
    state.liveSearch = v;
    render();
  },
  setLiveLeague(name) {
    state.liveLeagueFilter = name;
    render();
  },

  toggleLeg(leg) {
    const idx = state.legs.findIndex((l) => l.id === leg.id);
    if (idx >= 0) state.legs.splice(idx, 1);
    else state.legs.push(leg);
    pushActiveAccaToCloud();
    render();
  },
  removeLeg(id) {
    state.legs = state.legs.filter((l) => l.id !== id);
    pushActiveAccaToCloud();
    render();
  },
  clearAcca() {
    state.legs = [];
    pushActiveAccaToCloud();
    render();
  },
  setStake(val, shouldSync = true) {
    state.stakeTzs = val;
    saveLocalAcca();
    clearTimeout(stakeSyncTimer);
    if (shouldSync) {
      pushActiveAccaToCloud();
    } else {
      stakeSyncTimer = setTimeout(() => pushActiveAccaToCloud(), 700);
    }
  },
  async setDefaultBookie(name) {
    state.defaultBookie = name;
    pushActiveAccaToCloud();
    if (state.user) {
      try {
        await setDoc(doc(db, "users", state.user.uid), { defaultBookie: name, updatedAt: serverTimestamp() }, { merge: true });
      } catch {}
    }
    showToast(`Default bookie: ${name}`);
    render();
  },
  async betMyAcca(bookie) {
    if (state.legs.length === 0) return showToast("Add at least one leg first.");
    showToast(`Preparing ${bookie.short} slip...`);
    const selections = state.legs.map((l) => ({
      fixtureId: l.fixtureId,
      match: l.matchLabel,
      market: l.market,
      selection: l.selection,
      odds: l.odds
    }));
    const booked = await bookSelectionsViaBackend(bookie, selections, "tz");
    if (booked.ok && booked.code) {
      copyText(booked.code, `${bookie.short} code copied: ${booked.code}`);
      logHistory("bet_acca", `Booked ${bookie.short} ${booked.code}`, `${state.legs.length} legs`);
      openExternal(bookie.deepLink(booked.code, "tz"));
    } else {
      showToast(`Could not auto-book code right now — opening ${bookie.short}.`);
      openExternal(bookie.homeUrl);
    }
  },
  async saveAcca() {
    if (!state.user) {
      showToast("Sign in to save your accumulator.");
      return go("/account");
    }
    if (state.legs.length === 0) return;
    const totalOdds = state.legs.reduce((a, l) => a * (Number(l.odds) || 1), 1);
    const title = `My Acca (${state.legs.length} legs)`;
    try {
      await addDoc(collection(db, "my_accas"), {
        userId: state.user.uid,
        title,
        legs: state.legs,
        stakeTzs: state.stakeTzs,
        totalOdds,
        bookmaker: state.defaultBookie,
        createdAt: serverTimestamp()
      });
      logHistory("save_acca", `Saved ${title}`, `${fmtOdds(totalOdds)}x`);
      showToast("Acca saved & synced with Android!");
    } catch {
      showToast("Could not save acca.");
    }
  },
  shareAcca() {
    if (state.legs.length === 0) return;
    const odds = state.legs.reduce((a, l) => a * (Number(l.odds) || 1), 1);
    const lines = [
      "GOLDENODDS MY ACCA",
      ...state.legs.map((l, i) => `${i + 1}. ${l.matchLabel} · ${l.market}: ${l.selection} @ ${fmtOdds(l.odds)}`),
      `Total Odds: ${fmtOdds(odds)}x | Est. Return: ${fmtTzs(Math.round(state.stakeTzs * odds))}`,
      `${SITE_ORIGIN}/`,
      "18+ Only | GBT Tanzania: 0800 110 051"
    ];
    openExternal("https://wa.me/?text=" + encodeURIComponent(lines.join("\n")));
  },
  loadSavedAcca(acca) {
    state.legs = Array.isArray(acca.legs) ? acca.legs : [];
    state.stakeTzs = Number(acca.stakeTzs) || 2000;
    if (acca.bookmaker) state.defaultBookie = acca.bookmaker;
    pushActiveAccaToCloud();
    showToast("Acca loaded!");
    state.modal = "acca";
    render();
  },
  async deleteSavedAcca(id) {
    try {
      await deleteDoc(doc(db, "my_accas", id));
      showToast("Saved acca removed.");
    } catch {}
  },

  async toggleLikeSlip(slip) {
    if (!state.user) {
      showToast("Sign in to like slips.");
      return go("/account");
    }
    const id = safeId(`${state.user.uid}_${slip.id}`);
    try {
      if (state.likedSlipIds.has(slip.id)) {
        await deleteDoc(doc(db, "likes", id));
      } else {
        await setDoc(doc(db, "likes", id), { userId: state.user.uid, slipId: slip.id, createdAt: serverTimestamp() });
      }
    } catch {}
  },
  async toggleFav(favId, type, label, meta) {
    if (!state.user) {
      showToast("Sign in to save favourites.");
      return go("/account");
    }
    const cleanId = safeId(favId);
    const exists = state.favourites.some((f) => f.favId === cleanId);
    try {
      if (exists) {
        await deleteDoc(doc(db, "users", state.user.uid, "favourites", cleanId));
        showToast("Removed from favourites.");
      } else {
        await setDoc(doc(db, "users", state.user.uid, "favourites", cleanId), {
          favId: cleanId,
          type,
          label,
          meta,
          createdAt: serverTimestamp()
        });
        showToast("Added to favourites!");
      }
    } catch {}
  },
  async toggleFollowTipster(tipsterId, tipsterName) {
    if (!state.user) {
      showToast("Sign in to follow tipsters.");
      return go("/account");
    }
    const cleanId = safeId(`${state.user.uid}_${tipsterId}`);
    const exists = state.followedTipsters.some((f) => f.tipsterId === tipsterId);
    try {
      if (exists) {
        await deleteDoc(doc(db, "follows", cleanId));
        showToast(`Unfollowed ${tipsterName || "tipster"}.`);
      } else {
        await setDoc(doc(db, "follows", cleanId), {
          userId: state.user.uid,
          tipsterId,
          tipsterName: tipsterName || "Tipster",
          createdAt: serverTimestamp()
        });
        showToast(`Following ${tipsterName || "tipster"}!`);
      }
    } catch {}
  },

  setPasteRaw(v) {
    state.pasteRaw = v;
    state.pasteError = "";
    const p = parseSlipInput(v, state.pasteBookie);
    if (!p) {
      state.extractedSlipCode = "";
      state.extractedSlipBookie = "";
    } else if (p.invalidBookieUrl) {
      state.extractedSlipCode = "";
      state.extractedSlipBookie = "";
      state.pasteError = p.error || "This is not a SportyBet link, please paste SportyBet share link";
    } else {
      if (p.autoDetected) state.pasteBookie = p.bookie.name;
      state.extractedSlipCode = p.code || "";
      state.extractedSlipBookie = p.bookie.short;
      state.pasteAutoReadFailed = false;
      if (p.code) state.manualSlipCode = p.code;
      // Show instantly if SportyBet code is already cached (key: sportybet_5AP5QE)
      if (p.bookie.key === "sportybet" && p.code) {
        const cached = getCachedSportyBetSlip(p.code);
        if (cached) {
          state.activePastedSlip = enrichSlipWithLive(cached, state.liveMatches);
        }
      }
    }
    render();
  },
  async pasteFromClipboard() {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.readText === "function") {
        const txt = await navigator.clipboard.readText();
        if (txt && txt.trim()) {
          actions.setPasteRaw(txt.trim());
          showToast("Pasted from clipboard.");
          return;
        }
        showToast("Clipboard is empty. Copy your SportyBet link first.");
        return;
      }
    } catch {}
    const box = document.getElementById("paste-raw");
    if (box) {
      box.focus();
      box.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    showToast("Tap and hold inside the box, then tap Paste.");
  },
  toggleManualSlipFallback(show) {
    state.showManualSlipFallback = Boolean(show);
    if (show && state.extractedSlipCode && !state.manualSlipCode) {
      state.manualSlipCode = state.extractedSlipCode;
    }
    render();
  },
  setManualSlipField(field, val) {
    state[field] = val;
  },
  async saveManualSlip({ code, matchTitle, market, legOdds, totalOdds, stakeTzs }) {
    const cleanCode = String(code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "") || "MANUAL";
    const match = String(matchTitle || "").trim();
    const mkt = String(market || "").trim() || "Bet Code";
    const lOdds = Number(legOdds);
    const tOdds = Number(totalOdds);
    const stake = Math.max(0, Math.round(Number(stakeTzs) || state.stakeTzs || 2000));
    const effectiveOdds = Number.isFinite(tOdds) && tOdds >= 1.01 ? tOdds : Number.isFinite(lOdds) && lOdds >= 1.01 ? lOdds : 0;

    if (effectiveOdds < 1.01) {
      state.pasteError = "Enter Total Odds or Odds per leg (e.g. 1.85).";
      return render();
    }

    const bookie = findBookie(state.pasteBookie);
    const legLabel = match || `${bookie.short} Slip ${cleanCode}`;
    const placeholderLegs = [
      {
        matchTitle: legLabel,
        market: mkt,
        pick: cleanCode,
        odds: Number.isFinite(lOdds) && lOdds >= 1.01 ? lOdds : effectiveOdds
      }
    ];
    const localRecord = {
      id: safeId(`${bookie.key}_${cleanCode}`),
      bookmakerKey: bookie.key,
      bookmakerName: bookie.name,
      code: cleanCode,
      country: "tz",
      totalOdds: effectiveOdds,
      stakeTzs: stake,
      legsCount: 1,
      legs: placeholderLegs,
      localOnly: !state.user,
      savedAtMs: Date.now()
    };

    const nextLocal = [localRecord, ...state.localSavedSlips.filter((x) => x.code !== cleanCode)];
    state.localSavedSlips = nextLocal;
    saveLocalManualSlips(nextLocal);
    state.stakeTzs = stake;
    state.pasteError = "";
    state.manualSlipCode = "";
    state.manualSlipMatch = "";
    state.manualSlipMarket = "";
    state.manualSlipLegOdds = "";
    state.manualSlipOdds = "";
    state.showManualSlipFallback = false;

    if (state.user) {
      const tipsterName = state.profile?.name || state.user.displayName || state.user.email?.split("@")[0] || "Member";
      try {
        await setDoc(doc(db, "users", state.user.uid, "saved_slips", localRecord.id), {
          bookmakerKey: bookie.key,
          bookmakerName: bookie.name,
          code: cleanCode,
          country: "tz",
          legs: placeholderLegs,
          legsCount: 1,
          stakeTzs: stake,
          totalOdds: effectiveOdds,
          source: "manual",
          savedAt: serverTimestamp()
        });
        await addDoc(collection(db, "slips"), {
          userId: state.user.uid,
          tipsterId: state.user.uid,
          tipsterName,
          title: `${bookie.short} Slip · ${cleanCode}`,
          status: "PENDING",
          totalOdds: effectiveOdds,
          stakeTzs: stake,
          isSlipOfDay: false,
          approved: true,
          legs: placeholderLegs.map((l) => ({ home: l.matchTitle, away: "", league: bookie.name, market: l.market, selection: cleanCode, odds: l.odds })),
          bookingCodes: bookie.key === "sportybet" ? { sportybet_code: cleanCode } : { [`${bookie.key}_code`]: cleanCode },
          createdAt: serverTimestamp()
        });
        logHistory("save_slip", `Saved ${bookie.short} ${cleanCode}`, `${fmtOdds(effectiveOdds)}x`);
        showToast("Slip saved to History & Ranks!");
      } catch {
        showToast("Slip saved on this device. Sign in again to sync to Ranks.");
      }
    } else {
      showToast("Slip saved on this device! Sign in to also post to Ranks.");
    }
    render();
  },
  setPasteBookie(name) {
    state.pasteBookie = name;
    render();
  },
  viewPastedSlip,
  clearActivePastedSlip() {
    state.activePastedSlip = null;
    state.editingLegIdx = -1;
    state.editedSlipSaved = false;
    state.creatingNewCode = false;
    state.createdSlipResult = null;
    state.createdSlipError = null;
    state.activeConversions = {};
    render();
  },
  removePastedLeg(idx) {
    if (!state.activePastedSlip || !Array.isArray(state.activePastedSlip.legs)) return;
    if (state.activePastedSlip.legs.length <= 1) {
      return showToast("Keep at least 1 leg.");
    }
    state.activePastedSlip.legs.splice(idx, 1);
    state.activePastedSlip.totalOdds = state.activePastedSlip.legs.reduce(
      (acc, l) => acc * (Number(l.odds) >= 1.01 ? Number(l.odds) : 1),
      1
    );
    state.editingLegIdx = -1;
    state.createdSlipResult = null;
    state.createdSlipError = null;
    render();
  },
  toggleEditPastedLeg(idx) {
    state.editingLegIdx = state.editingLegIdx === idx ? -1 : idx;
    render();
  },
  updatePastedLegField(idx, field, val) {
    const leg = state.activePastedSlip?.legs?.[idx];
    if (!leg) return;
    if (field === "odds") {
      const n = Number(val);
      if (Number.isFinite(n) && n >= 1.01) leg.odds = Number(n.toFixed(2));
    } else {
      leg[field] = String(val || "").trim();
    }
    state.activePastedSlip.totalOdds = state.activePastedSlip.legs.reduce(
      (acc, l) => acc * (Number(l.odds) >= 1.01 ? Number(l.odds) : 1),
      1
    );
    state.createdSlipResult = null;
    state.createdSlipError = null;
    if (field === "market") render();
  },
  saveEditedSlip(slip) {
    if (!slip) return;
    const totalOdds = (slip.legs || []).reduce(
      (acc, l) => acc * (Number(l.odds) >= 1.01 ? Number(l.odds) : 1),
      1
    );
    state.activePastedSlip = { ...slip, totalOdds: Number(totalOdds.toFixed(2)) };
    state.editingLegIdx = -1;
    state.editedSlipSaved = true;
    state.createdSlipError = null;
    try {
      const list = JSON.parse(localStorage.getItem("go_edited_slips") || "[]");
      const entry = {
        originalCode: slip.code,
        editedCode: "",
        legs: slip.legs || [],
        totalOdds: Number(totalOdds.toFixed(2)),
        user: state.user?.uid || "guest",
        date: new Date().toISOString()
      };
      localStorage.setItem("go_edited_slips", JSON.stringify([entry, ...list].slice(0, 30)));
    } catch {}
    showToast("Edited slip saved! Tap Tengeneza Code Mpya ya SportyBet.");
    render();
  },
  async createNewCodeFromEditedSlip() {
    const slip = state.activePastedSlip;
    if (!slip || !(slip.legs || []).length) return;
    const now = Date.now();
    if (now - (state.lastCreateCodeAt || 0) < 5000) {
      return showToast("Tafadhali subiri...");
    }
    state.lastCreateCodeAt = now;
    state.creatingNewCode = true;
    state.createdSlipResult = null;
    state.createdSlipError = null;
    render();

    const res = await createNewSportyBetCode({
      originalCode: slip.code,
      legs: slip.legs,
      stakeTzs: state.stakeTzs || 2000,
      country: slip.country || "tz",
      userId: state.user?.uid || ""
    });

    state.creatingNewCode = false;
    if (!res.success) {
      if (res.rateLimited) {
        showToast("Tafadhali subiri...");
      }
      state.createdSlipError = {
        reason: res.reason || "Odds changed, game started, or market closed",
        failedLeg: res.failedLeg || ""
      };
      render();
      return;
    }

    state.createdSlipResult = res;
    const editedRecord = {
      originalCode: slip.code,
      editedCode: res.newCode,
      newLink: res.newLink,
      legs: res.legs || slip.legs,
      totalOdds: res.totalOdds,
      stakeTzs: state.stakeTzs || 2000,
      user: state.user?.uid || "guest",
      date: new Date().toISOString()
    };
    try {
      const list = JSON.parse(localStorage.getItem("go_edited_slips") || "[]");
      localStorage.setItem("go_edited_slips", JSON.stringify([editedRecord, ...list].slice(0, 40)));
    } catch {}
    logHistory(
      "create_edited_code",
      `New SportyBet Code ${res.newCode} (from ${slip.code})`,
      `${(res.legs || slip.legs).length} legs · ${Number(res.totalOdds).toFixed(2)}x`
    );
    if (state.user) {
      const tipsterName = state.profile?.name || state.user.displayName || state.user.email?.split("@")[0] || "Member";
      try {
        await addDoc(collection(db, "slips"), {
          userId: state.user.uid,
          tipsterId: state.user.uid,
          tipsterName,
          title: `SportyBet Edited · ${res.newCode} (from ${slip.code})`,
          status: "PENDING",
          totalOdds: Number(res.totalOdds) || 1,
          stakeTzs: state.stakeTzs || 2000,
          isSlipOfDay: false,
          source: "edited",
          originalCode: slip.code,
          editedCode: res.newCode,
          bookmakerCode: res.newCode,
          legsCount: (res.legs || slip.legs).length,
          createdAt: serverTimestamp()
        });
      } catch {}
    }
    showToast(`Code Mpya: ${res.newCode}`);
    render();
  },
  addPastedLegsToAcca(slip) {
    const incoming = (slip.legs || []).map((l, i) => ({
      id: safeId(`paste_${slip.code}_${i}_${l.matchTitle}`),
      fixtureId: l.matchId || safeId(l.matchTitle),
      matchLabel: l.matchTitle,
      league: l.league || "Football",
      market: l.market || "1X2",
      selection: l.pick || "1",
      odds: Number(l.odds) || 1.0,
      kickoff: l.kickoffEat || ""
    }));
    const existingIds = new Set(state.legs.map((x) => x.id));
    incoming.forEach((x) => {
      if (!existingIds.has(x.id)) state.legs.push(x);
    });
    pushActiveAccaToCloud();
    showToast(`Added ${incoming.length} legs to My Acca!`);
    state.modal = "acca";
    render();
  },
  async savePastedSlip(slip) {
    const id = safeId(`${slip.bookmakerKey || findBookie(slip.bookmakerName).key}_${slip.code}`);
    const totalOdds = Number(slip.totalOdds) > 1
      ? Number(slip.totalOdds)
      : (slip.legs || []).reduce((a, l) => a * (Number(l.odds) || 1), 1);
    const stake = Math.max(0, Math.round(Number(slip.stakeTzs) || state.stakeTzs || 2000));
    const userId = state.user?.uid || "guest";
    const localRecord = {
      id,
      userId,
      bookmakerKey: slip.bookmakerKey || findBookie(slip.bookmakerName).key,
      bookmakerName: slip.bookmakerName,
      code: slip.code,
      country: slip.country || "tz",
      totalOdds,
      stakeTzs: stake,
      legsCount: (slip.legs || []).length,
      legs: slip.legs || [],
      localOnly: !state.user || Boolean(state.user.isLocal),
      savedAtMs: Date.now()
    };
    const nextLocal = [localRecord, ...state.localSavedSlips.filter((x) => x.code !== slip.code)];
    state.localSavedSlips = nextLocal;
    saveLocalManualSlips(nextLocal);
    state.stakeTzs = stake;

    if (!state.user) {
      showToast("Saved on this device! Sign in to save under your username.");
      render();
      return;
    }
    const tipsterName = state.profile?.name || state.user.displayName || state.user.uid || "Member";
    const slipWon = isWinningSlip(slip);
    const slipStatus = slipWon ? "WON" : "PENDING";
    const winPoints = Math.min(5000, Math.max(10, Math.round(totalOdds * 10)));
    if (state.user.isLocal) {
      state.savedSlips = [{ ...localRecord, status: slipStatus }, ...(state.savedSlips || []).filter((x) => x.code !== slip.code)].slice(0, 50);
      state.mySlips = [
        {
          id,
          userId,
          tipsterId: userId,
          tipsterName,
          title: `${slip.bookmakerName} · ${slip.code}`,
          status: slipStatus,
          totalOdds,
          stakeTzs: stake,
          bookmakerCode: slip.code,
          legsCount: (slip.legs || []).length,
          legs: slip.legs || [],
          createdAt: Date.now()
        },
        ...(state.mySlips || []).filter((x) => x.bookmakerCode !== slip.code)
      ].slice(0, 50);
      state.history = [
        { type: "save_slip", title: `Saved ${slip.bookmakerName} ${slip.code}`, createdAt: Date.now() },
        ...(state.history || [])
      ].slice(0, 50);
      saveLocalUserData(userId);
      if (slipWon) {
        const res = await submitLeaderboardWin({ username: tipsterName, points: winPoints, wins: 1 });
        showToast(res.ok ? `WIN saved! +${winPoints} pts on Global Leaderboard.` : `WIN saved locally (+${winPoints} pts).`);
      } else {
        showToast(`Saved under ${tipsterName}!`);
      }
      render();
      return;
    }
    try {
      await setDoc(doc(db, "users", state.user.uid, "saved_slips", id), {
        userId: state.user.uid,
        bookmakerKey: localRecord.bookmakerKey,
        bookmakerName: slip.bookmakerName,
        code: slip.code,
        country: slip.country || "tz",
        legs: slip.legs || [],
        legsCount: (slip.legs || []).length,
        stakeTzs: stake,
        totalOdds,
        savedAt: serverTimestamp()
      });
      await addDoc(collection(db, "slips"), {
        userId: state.user.uid,
        tipsterId: state.user.uid,
        tipsterName,
        title: `${slip.bookmakerName} · ${slip.code}`,
        status: "PENDING",
        totalOdds,
        stakeTzs: stake,
        isSlipOfDay: false,
        bookmakerCode: slip.code,
        legsCount: (slip.legs || []).length,
        createdAt: serverTimestamp()
      });
      logHistory("save_slip", `Saved ${slip.bookmakerName} ${slip.code}`, `${(slip.legs || []).length} legs · ${totalOdds.toFixed(2)}x`);
      showToast("Saved to My Slips & Leaderboard!");
      render();
    } catch {
      showToast("Saved locally. Cloud sync failed — please retry.");
    }
  },
  refreshLeaderboard: fetchGlobalLeaderboard,
  async markSlipWon(slip) {
    if (!slip) return;
    if (!state.user) {
      showToast("Login first to post your win to the Global Leaderboard.");
      return go("/account");
    }
    const username = state.profile?.name || state.user.displayName || state.user.username || state.user.uid;
    const totalOdds = Number(slip.totalOdds) > 1 ? Number(slip.totalOdds) : 1;
    const points = Math.min(5000, Math.max(10, Math.round(totalOdds * 10)));
    state.mySlips = (state.mySlips || []).map((x) =>
      x.id === slip.id ? { ...x, status: "WON" } : x
    );
    if (state.user.isLocal) {
      saveLocalUserData(state.user.uid);
    }
    render();
    const res = await submitLeaderboardWin({ username, points, wins: 1, date: new Date().toISOString() });
    showToast(
      res.ok
        ? `WIN posted! ${username} earned +${points} pts globally.`
        : `WIN saved locally (+${points} pts) — will sync when online.`
    );
  },
  downloadPastedSlip(slip) {
    downloadSlipImage(slip, state.stakeTzs);
    showToast("Slip image downloaded.");
  },
  sharePastedSlip(slip) {
    openExternal("https://wa.me/?text=" + encodeURIComponent(formatSlipShareText(slip, state.stakeTzs)));
  },
  openSavedSlip(bookieName, code) {
    const b = findBookie(bookieName);
    state.pasteBookie = b.name;
    state.pasteRaw = code;
    go(`/slip/${b.key}/${encodeURIComponent(code)}`);
  },
  convertActiveSlip,

  setConvInput(v) {
    state.convInput = v;
    const p = parseSlipInput(v, state.convFromBookie);
    if (p && p.autoDetected) {
      state.convFromBookie = p.bookie.name;
      if (state.convToBookie === p.bookie.name) {
        state.convToBookie = BOOKIES.find((b) => b.key !== p.bookie.key).name;
      }
    }
    render();
  },
  setConvFrom(name) {
    state.convFromBookie = name;
    if (state.convToBookie === name) {
      state.convToBookie = BOOKIES.find((b) => b.name !== name).name;
    }
    render();
  },
  setConvTo(name) {
    state.convToBookie = name;
    render();
  },
  runStandaloneConvert,

  async publishSlip({ title, home, away, league, market, pick, odds, codeSb, isSotd }) {
    if (!state.user) return go("/account");
    const isAdmin = !state.user.isLocal && state.user.emailVerified && ADMIN_EMAILS.has(String(state.user.email || "").toLowerCase());
    const tipsterName = state.profile?.name || state.user.displayName || "Tipster";
    if (state.user.isLocal) {
      state.mySlips = [
        {
          id: safeId(`local_${Date.now()}`),
          userId: state.user.uid,
          tipsterId: state.user.uid,
          tipsterName,
          title,
          status: "PENDING",
          totalOdds: odds,
          legs: [{ home, away, league, market, selection: pick, odds }],
          bookingCodes: codeSb ? { sportybet_code: codeSb } : {},
          bookmakerCode: codeSb || "",
          createdAt: Date.now()
        },
        ...(state.mySlips || [])
      ].slice(0, 50);
      saveLocalUserData(state.user.uid);
      logHistory("publish", `Saved "${title}"`, `${fmtOdds(odds)}x`);
      showToast(`Slip saved under ${tipsterName}!`);
      go("/my-slips");
      return;
    }
    try {
      await addDoc(collection(db, "slips"), {
        userId: state.user.uid,
        tipsterId: state.user.uid,
        tipsterName,
        title,
        status: "PENDING",
        totalOdds: odds,
        isSlipOfDay: isAdmin ? Boolean(isSotd) : false,
        approved: true,
        legs: [{ home, away, league, market, selection: pick, odds }],
        bookingCodes: codeSb ? { sportybet_code: codeSb } : {},
        createdAt: serverTimestamp()
      });
      logHistory("publish", `Published "${title}"`, `${fmtOdds(odds)}x`);
      showToast("Slip published live to Android & Web!");
      go("/");
    } catch {
      showToast("Could not publish slip.");
    }
  },

  // Auth Actions
  setAuthTab(tab) {
    state.authTab = tab;
    state.authError = "";
    state.authNotice = "";
    render();
  },
  setAgeOk(v) {
    state.ageOk = v;
    state.authError = "";
  },
  setStayLoggedIn(v) {
    state.stayLoggedIn = Boolean(v);
    localStorage.setItem(STAY_LOGGED_KEY, state.stayLoggedIn ? "1" : "0");
    applyAuthPersistence(state.stayLoggedIn);
  },
  async emailLogin(email, pass) {
    state.authError = "";
    state.authNotice = "";
    const cleanEmail = String(email || "").trim();
    if (!cleanEmail || !pass) {
      state.authError = "Enter both your email address and password.";
      return render();
    }
    try {
      await applyAuthPersistence(state.stayLoggedIn);
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, pass);
      saveSessionBackup(cred.user);
      showToast("Signed in — syncing your One Account!");
    } catch (e) {
      state.authError = formatAuthError(e, "login");
      render();
    }
  },
  async emailRegister(email, pass, rawName = "") {
    state.authError = "";
    state.authNotice = "";
    const cleanEmail = String(email || "").trim();
    const cleanName = String(rawName || "").trim();
    if (!state.ageOk) {
      state.authError = "Please confirm you are 18 years or older.";
      return render();
    }
    if (!cleanEmail) {
      state.authError = "Enter your email address.";
      return render();
    }
    if ((pass || "").length < 6) {
      state.authError = "Password must be at least 6 characters.";
      return render();
    }
    try {
      await applyAuthPersistence(state.stayLoggedIn);
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, pass);
      if (cleanName) {
        try {
          await updateProfile(cred.user, { displayName: cleanName });
        } catch {}
        try {
          await setDoc(doc(db, "users", cred.user.uid), { name: cleanName, updatedAt: serverTimestamp() }, { merge: true });
        } catch {}
      }
      saveSessionBackup(cred.user);
      showToast("Account created & logged in!");
    } catch (e) {
      state.authError = formatAuthError(e, "register");
      render();
    }
  },
  async emailReset(email) {
    state.authError = "";
    state.authNotice = "";
    if (!email?.trim()) {
      state.authError = "Enter your email address first.";
      return render();
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      state.authNotice = "Password reset link sent to your email.";
    } catch (e) {
      state.authError = formatAuthError(e, "reset");
    }
    render();
  },
  async sendEmailLink(email) {
    if (!email?.trim()) {
      state.authError = "Enter your email address.";
      return render();
    }
    if (!state.ageOk) {
      state.authError = "Please confirm you are 18 years or older.";
      return render();
    }
    try {
      await applyAuthPersistence(state.stayLoggedIn);
      await sendSignInLinkToEmail(auth, email.trim(), {
        url: `${location.origin}/account`,
        handleCodeInApp: true
      });
      localStorage.setItem("go_email_for_link", email.trim());
      state.authNotice = "Sign-in link sent! Open it on this device.";
    } catch (e) {
      state.authError = formatAuthError(e, "login");
    }
    render();
  },
  async googleLogin() {
    if (state.googleLoading) return;
    state.authError = "";
    state.authNotice = "";
    if (!state.ageOk) {
      state.authError = "Please confirm you are 18 years or older.";
      return render();
    }
    state.googleLoading = true;
    state.authNotice = "Redirecting to Google...";
    render();
    try {
      await authPersistenceReady;
      await applyAuthPersistence(state.stayLoggedIn);
      sessionStorage.setItem("go_auth_redirect_pending", "1");
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithRedirect(auth, provider);
    } catch (err) {
      sessionStorage.removeItem("go_auth_redirect_pending");
      state.googleLoading = false;
      state.authNotice = "";
      state.authError = formatAuthError(err, "google");
      render();
    }
  },
  async localCreateAccount(rawUsername, password) {
    state.authError = "";
    state.authNotice = "";
    const clean = String(rawUsername || "").trim();
    const key = clean.toLowerCase();
    const pass = String(password || "");
    if (key.length < 2) {
      state.authError = "Enter a username (at least 2 characters).";
      return render();
    }
    if (pass.length < 4) {
      state.authError = "Enter a password (at least 4 characters).";
      return render();
    }
    const users = readLocalUsers();
    if (users[key]) {
      state.authError = "Username taken, choose another";
      return render();
    }
    try {
      const passwordHash = await hashPasswordSha256(pass);
      const displayName = formatLocalDisplayName(clean);
      users[key] = { username: displayName, passwordHash, createdAt: Date.now() };
      saveLocalUsers(users);
      const session = { username: key, displayName, loggedInAt: Date.now() };
      saveLocalSession(session);
      applyLocalSessionToState(session);
      showToast(`Welcome, ${displayName}`);
      render();
    } catch {
      state.authError = "Could not create account on this browser.";
      render();
    }
  },
  async localLogin(rawUsername, password) {
    state.authError = "";
    state.authNotice = "";
    const clean = String(rawUsername || "").trim();
    const key = clean.toLowerCase();
    const pass = String(password || "");
    if (!key || !pass) {
      state.authError = "Wrong username or password";
      return render();
    }
    const users = readLocalUsers();
    const record = users[key];
    if (!record || !record.passwordHash) {
      state.authError = "Wrong username or password";
      return render();
    }
    try {
      const passwordHash = await hashPasswordSha256(pass);
      if (passwordHash !== record.passwordHash) {
        state.authError = "Wrong username or password";
        return render();
      }
      const displayName = record.username || formatLocalDisplayName(clean);
      const session = { username: key, displayName, loggedInAt: Date.now() };
      saveLocalSession(session);
      applyLocalSessionToState(session);
      showToast(`Welcome, ${displayName}`);
      render();
    } catch {
      state.authError = "Could not verify password on this browser.";
      render();
    }
  },
  async logout() {
    if (USE_LOCAL_AUTH) {
      // Clear session ONLY — keep goldenodds_users account saved!
      saveLocalSession(null);
      state.user = null;
      state.profile = null;
      state.mySlips = [];
      state.savedSlips = [];
      state.convertedCodes = [];
      state.history = [];
      state.devices = [];
      state.authError = "";
      state.authNotice = "";
      showToast("Logged out.");
      render();
      return;
    }
    if (state.user) {
      try { await deleteDoc(doc(db, "users", state.user.uid, "devices", state.deviceId)); } catch {}
    }
    saveSessionBackup(null);
    await signOut(auth);
    showToast("Signed out of this device.");
  },
  async revokeDevice(id) {
    if (!state.user) return;
    try {
      await deleteDoc(doc(db, "users", state.user.uid, "devices", id));
      showToast("Device logged out remotely.");
    } catch {}
  },
  async revokeOtherDevices() {
    if (!state.user) return;
    const others = state.devices.filter((d) => d.deviceId !== state.deviceId);
    await Promise.all(
      others.map((d) => deleteDoc(doc(db, "users", state.user.uid, "devices", d.deviceId)).catch(() => {}))
    );
    showToast(`Logged out ${others.length} other device(s).`);
  }
};

// ---------- Shell & Render ----------
function updateHeaderAndNav() {
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    const target = btn.getAttribute("data-nav");
    const active = target === state.route || (target === "/ranks" && state.route === "/tipsters");
    if (btn.classList.contains("side-nav-btn") || btn.classList.contains("nav-btn")) {
      btn.classList.toggle("active", active);
    }
  });

  const avatar = document.getElementById("mobile-avatar-btn");
  const sideLabel = document.getElementById("side-account-label");
  if (state.user) {
    const nm = state.profile?.name || state.user.displayName || state.user.email || "GO";
    if (avatar) avatar.textContent = nm.slice(0, 2).toUpperCase();
    if (sideLabel) sideLabel.textContent = nm.split(" ")[0].slice(0, 14);
  } else {
    if (avatar) avatar.textContent = "GO";
    if (sideLabel) sideLabel.textContent = "Account";
  }

  const unread = state.notifications.filter((n) => (n.createdAt?.toMillis?.() || 0) > state.readNotifsAt).length;
  const dot = document.getElementById("mobile-notif-dot");
  const sideCount = document.getElementById("side-notif-count");
  if (dot) {
    dot.textContent = unread > 9 ? "9+" : String(unread);
    dot.classList.toggle("hidden", unread === 0);
  }
  if (sideCount) sideCount.textContent = unread > 0 ? `(${unread})` : "";

  const pill = document.getElementById("floating-acca");
  if (pill) {
    if (state.legs.length > 0 && state.route !== "/compose" && state.route !== "/account") {
      const odds = state.legs.reduce((a, l) => a * (Number(l.odds) || 1), 1);
      pill.textContent = `My Acca (${state.legs.length}) · ${fmtOdds(odds)}x`;
      pill.classList.remove("hidden");
    } else {
      pill.classList.add("hidden");
    }
  }
}

function renderRightPanel() {
  const accaEl = document.getElementById("right-acca");
  const liveEl = document.getElementById("right-live");
  const trendEl = document.getElementById("right-trending");
  if (accaEl) {
    clear(accaEl);
    accaEl.appendChild(renderMyAccaContent(state, actions, false));
  }
  if (liveEl) {
    clear(liveEl);
    const liveList = state.liveMatches.filter((m) => m.status === "LIVE" || m.status === "HT").slice(0, 4);
    const items = liveList.length > 0 ? liveList : state.liveMatches.slice(0, 4);
    const card = el("div", { class: "card" }, [
      el("div", { class: "row" }, [
        el("h3", { class: "card-title gold", text: liveList.length > 0 ? "Live Now" : "Today's Fixtures" }),
        el("button", { class: "btn btn-outline btn-sm", text: "All", onClick: () => go("/live") })
      ])
    ]);
    if (items.length === 0) {
      card.appendChild(el("p", { class: "sub", text: "Live fixtures load automatically every 30s." }));
    } else {
      items.forEach((m) => {
        card.appendChild(
          el("div", { class: "sub-item row" }, [
            el("div", { style: { minWidth: 0, flex: 1 } }, [
              el("div", { style: { fontSize: "12px", fontWeight: "800" }, text: `${m.homeName} vs ${m.awayName}` }),
              el("div", { class: "sub", text: `${m.leagueName} · ${m.minute || m.kickoffEat}` })
            ]),
            el("strong", {
              class: m.status === "LIVE" || m.status === "HT" ? "red" : "gold",
              text: m.homeScore !== null && m.awayScore !== null ? `${m.homeScore}-${m.awayScore}` : m.kickoffEat.replace(" EAT", "")
            })
          ])
        );
      });
    }
    liveEl.appendChild(card);
  }
  if (trendEl) {
    clear(trendEl);
    const card = el("div", { class: "card" }, [
      el("div", { class: "row" }, [
        el("h3", { class: "card-title", text: "Trending Slips" }),
        el("button", { class: "btn btn-outline btn-sm", text: "Paste", onClick: () => go("/paste-slip") })
      ])
    ]);
    if (state.trendingSlips.length === 0) {
      card.appendChild(el("p", { class: "sub", text: "Paste a slip code to share and inspect legs." }));
    } else {
      state.trendingSlips.forEach((s) => {
        card.appendChild(
          el("div", { class: "sub-item row" }, [
            el("div", {}, [
              el("strong", { style: { fontSize: "12px" }, text: `${s.bookmakerName || "Slip"} · ${s.code}` }),
              el("div", { class: "sub", text: `${(s.legs || []).length} legs · ${fmtOdds(s.totalOdds)}x` })
            ]),
            el("button", { class: "btn btn-gold btn-sm", text: "View", onClick: () => actions.openSavedSlip(s.bookmakerName, s.code) })
          ])
        );
      });
    }
    trendEl.appendChild(card);
  }
}

function renderModal() {
  const backdrop = document.getElementById("modal-backdrop");
  const sheet = document.getElementById("modal-sheet");
  if (!backdrop || !sheet) return;
  if (!state.modal) {
    backdrop.classList.add("hidden");
    clear(sheet);
    return;
  }
  backdrop.classList.remove("hidden");
  clear(sheet);
  if (state.modal === "acca") {
    sheet.appendChild(
      el("div", { class: "row", style: { marginBottom: "10px" } }, [
        el("h3", { class: "card-title gold", text: "My Acca Builder" }),
        el("button", { class: "btn btn-outline btn-sm", text: "Close", onClick: () => { state.modal = null; renderModal(); } })
      ])
    );
    sheet.appendChild(renderMyAccaContent(state, actions, false));
  } else if (state.modal === "notifications") {
    sheet.appendChild(
      el("div", { class: "row", style: { marginBottom: "10px" } }, [
        el("h3", { class: "card-title gold", text: "Notifications" }),
        el("button", { class: "btn btn-outline btn-sm", text: "Close", onClick: () => { state.modal = null; renderModal(); } })
      ])
    );
    if (state.notifications.length === 0) {
      sheet.appendChild(el("p", { class: "sub", text: "No notifications yet." }));
    } else {
      state.notifications.forEach((n) => {
        sheet.appendChild(
          el("div", { class: "sub-item" }, [
            el("strong", { text: n.title || "GOLDENODDS" }),
            el("p", { class: "sub", text: n.body || n.message || "" }),
            el("div", { class: "sub", style: { fontSize: "10px" }, text: fmtDate(n.createdAt) })
          ])
        );
      });
    }
  }
}

function render() {
  const prevScrollY = window.scrollY;
  const active = document.activeElement;
  const focusId = active && active.id ? active.id : null;
  const selStart = active && typeof active.selectionStart === "number" ? active.selectionStart : null;
  const selEnd = active && typeof active.selectionEnd === "number" ? active.selectionEnd : null;

  const main = document.getElementById("main-content");
  if (main) {
    const prevHeight = main.offsetHeight;
    if (prevHeight > 0) main.style.minHeight = `${prevHeight}px`;
    const frag = document.createDocumentFragment();
    if (state.route === "/") renderHome(frag, state, actions);
    else if (state.route === "/live") renderLive(frag, state, actions);
    else if (state.route === "/paste-slip") renderPasteSlip(frag, state, actions);
    else if (state.route === "/converter") renderConverter(frag, state, actions);
    else if (state.route === "/ranks") renderTipsters(frag, state, actions);
    else if (state.route === "/my-slips") renderMySlips(frag, state, actions);
    else if (state.route === "/compose") renderCompose(frag, state, actions);
    else if (state.route === "/admin/system") renderAdminSystem(frag, state, actions);
    else if (state.route === "/account") renderAccount(frag, state, actions);
    else renderHome(frag, state, actions);
    // Atomic replace prevents #main-content from collapsing to 0px height and resetting scrollY
    main.replaceChildren(frag);
    main.style.minHeight = "";
  }

  updateHeaderAndNav();
  renderRightPanel();
  renderModal();

  if (focusId) {
    const next = document.getElementById(focusId);
    if (next && next !== document.activeElement) {
      try {
        next.focus({ preventScroll: true });
        if (selStart !== null && selEnd !== null && typeof next.setSelectionRange === "function") {
          next.setSelectionRange(selStart, selEnd);
        }
      } catch {}
    }
  }
  if (Math.abs(window.scrollY - prevScrollY) > 2) {
    window.scrollTo({ top: prevScrollY, behavior: "auto" });
  }
}

// ---------- PWA Install Banner & Offline Status ----------
function setupInstallPrompt() {
  const banner = document.getElementById("install-banner");
  const titleEl = document.getElementById("install-title");
  const subEl = document.getElementById("install-sub");
  const actionBtn = document.getElementById("install-action-btn");
  const dismissBtn = document.getElementById("install-dismiss-btn");
  const sideInstall = document.getElementById("side-install-btn");
  const dismissed = localStorage.getItem("go_install_dismissed") === "1";

  const triggerInstall = async () => {
    if (state.deferredPrompt) {
      state.deferredPrompt.prompt();
      await state.deferredPrompt.userChoice.catch(() => {});
      state.deferredPrompt = null;
      banner?.classList.add("hidden");
      sideInstall?.classList.add("hidden");
    } else if (isIosSafariNotStandalone()) {
      showToast("On iPhone/iPad: tap Share (↑) then 'Add to Home Screen'.", 5500);
    }
  };

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    state.deferredPrompt = e;
    sideInstall?.classList.remove("hidden");
    if (!dismissed && banner) {
      if (titleEl) titleEl.textContent = "Install GOLDENODDS App";
      if (subEl) subEl.textContent = "One tap for full-screen standalone mode and offline support.";
      actionBtn?.classList.remove("hidden");
      banner.classList.remove("hidden");
    }
  });

  window.addEventListener("appinstalled", () => {
    banner?.classList.add("hidden");
    sideInstall?.classList.add("hidden");
    showToast("GOLDENODDS installed!");
  });

  if (!dismissed && isIosSafariNotStandalone() && banner) {
    if (titleEl) titleEl.textContent = "Install on iPhone / iPad";
    if (subEl) subEl.textContent = "Tap Safari Share (↑) then choose 'Add to Home Screen'.";
    actionBtn?.classList.add("hidden");
    banner.classList.remove("hidden");
  }

  actionBtn?.addEventListener("click", triggerInstall);
  sideInstall?.addEventListener("click", triggerInstall);
  dismissBtn?.addEventListener("click", () => {
    localStorage.setItem("go_install_dismissed", "1");
    banner?.classList.add("hidden");
  });
}

function setupNetworkBanner() {
  const banner = document.getElementById("offline-banner");
  const sync = () => banner?.classList.toggle("hidden", navigator.onLine);
  window.addEventListener("online", () => {
    sync();
    refreshLive(false);
  });
  window.addEventListener("offline", sync);
  sync();
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
}

// ---------- Wire Global Shell Controls ----------
function wireShellEvents() {
  document.querySelectorAll("[data-nav]").forEach((node) => {
    node.addEventListener("click", (e) => {
      e.preventDefault();
      go(node.getAttribute("data-nav"));
    });
  });

  document.getElementById("floating-acca")?.addEventListener("click", () => {
    state.modal = "acca";
    renderModal();
  });

  const openNotifs = () => {
    state.readNotifsAt = Date.now();
    localStorage.setItem("go_notif_read_at", String(state.readNotifsAt));
    state.modal = "notifications";
    updateHeaderAndNav();
    renderModal();
  };
  document.getElementById("mobile-notif-btn")?.addEventListener("click", openNotifs);
  document.getElementById("side-notif-btn")?.addEventListener("click", openNotifs);
  document.getElementById("mobile-avatar-btn")?.addEventListener("click", () => go("/account"));

  document.getElementById("modal-backdrop")?.addEventListener("click", (e) => {
    if (e.target?.id === "modal-backdrop") {
      state.modal = null;
      renderModal();
    }
  });
}

// ---------- Boot ----------
async function handleEmailLinkIfPresent() {
  if (isSignInWithEmailLink(auth, location.href)) {
    const email = localStorage.getItem("go_email_for_link") || "";
    if (email) {
      try {
        await signInWithEmailLink(auth, email, location.href);
        localStorage.removeItem("go_email_for_link");
        showToast("Signed in via email link!");
        history.replaceState({}, "", "/account");
      } catch {
        showToast("Email sign-in link expired or invalid.");
      }
    }
  }
}

async function handleRedirectResult() {
  const wasPending = sessionStorage.getItem("go_auth_redirect_pending") === "1";
  if (wasPending) {
    state.googleLoading = true;
    state.authNotice = "Completing Google sign-in...";
    render();
  }
  try {
    await authPersistenceReady;
    const result = await getRedirectResult(auth);
    sessionStorage.removeItem("go_auth_redirect_pending");
    state.googleLoading = false;
    if (result?.user) {
      state.authError = "";
      state.authNotice = "";
      state.user = result.user;
      showToast("Signed in & synced!");
      if (state.route !== "/account") {
        state.route = "/account";
        history.replaceState({}, "", "/account");
        updateSeoForRoute("/account", null);
      }
      render();
    } else if (wasPending) {
      state.authNotice = "";
      render();
    }
  } catch (err) {
    sessionStorage.removeItem("go_auth_redirect_pending");
    state.googleLoading = false;
    state.authNotice = "";
    if (err?.code !== "auth/redirect-cancelled-by-user") {
      const msg = String(err?.message || "").toLowerCase();
      const isDisabled =
        err?.code === "auth/operation-not-allowed" ||
        msg.includes("operation-not-allowed") ||
        msg.includes("operation is not allowed") ||
        msg.includes("sign-in provider is disabled") ||
        msg.includes("provider is disabled");
      state.authError = isDisabled
        ? "Google login haija-washwa kwenye Firebase. Mmiliki awashe Google kwenye Firebase Console > Authentication > Sign-in method."
        : err?.code === "auth/unauthorized-domain"
          ? "Google sign-in failed - domain not authorized in Firebase Console. Please use Email login or add goldenodds.co.tz."
          : "Google sign-in failed - please use Email login or allow popups for goldenodds.co.tz";
    }
    render();
  }
}

function init() {
  wireShellEvents();
  setupInstallPrompt();
  setupNetworkBanner();
  registerServiceWorker();

  const initial = parseRoute(location.pathname);
  state.route = initial.route;
  state.slipRouteParams = initial.slipParams;
  updateSeoForRoute(initial.route, initial.slipParams);

  // Restore local session synchronously before first render (zero Firebase Auth calls)
  if (USE_LOCAL_AUTH) {
    const savedSession = readLocalSession();
    if (savedSession) applyLocalSessionToState(savedSession);
  }
  render();

  if (!USE_LOCAL_AUTH) {
    handleRedirectResult();
    handleEmailLinkIfPresent();
  }

  attachPublicListeners();
  fetchGlobalLeaderboard();
  refreshLive(false);
  liveRefreshTimer = setInterval(() => {
    if (document.visibilityState === "visible" && navigator.onLine) refreshLive(false);
  }, 30000);

  if (initial.slipParams) {
    const b = findBookie(initial.slipParams.bookieKey);
    state.pasteBookie = b.name;
    state.pasteRaw = initial.slipParams.code;
    viewPastedSlip(false);
  }

  if (!USE_LOCAL_AUTH) {
    onAuthStateChanged(auth, async (user) => {
      state.user = user || null;
      if (user) {
        state.authError = "";
        saveSessionBackup(user);
        await ensureUserProfile(user);
        await registerThisDevice(user);
        attachUserListeners(user);
        if (state.route === "/admin/system") refreshSystemMetrics();
      } else {
        clearUserListeners();
        if (sessionStorage.getItem("go_auth_redirect_pending") !== "1") {
          saveSessionBackup(null);
        }
        state.profile = null;
        state.mySlips = [];
        state.savedAccas = [];
        state.savedSlips = [];
        state.favourites = [];
        state.followedTipsters = [];
        state.convertedCodes = [];
        state.history = [];
        state.devices = [];
        state.likedSlipIds = new Set();
      }
      render();
    });
  }
}

if (!USE_LOCAL_AUTH && readStayLoggedIn()) {
  loadSessionBackup();
}

init();

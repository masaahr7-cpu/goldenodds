// GOLDENODDS Web & iOS PWA — local-only Account auth + global leaderboard & live feeds.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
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
  loadFirebaseConfig,
  safeId,
  SITE_ORIGIN,
  SLIP_PROXY_BASE_URL
} from "./config.js";
import { clear, copyText, el, fmtDate, fmtOdds, fmtTzs, openExternal, showToast } from "./dom.js";
import { fetchMatchStatsBreakdown, mapManualFixtureToLive } from "./live-feed.js";
import { fetchApiFootballStats, fetchFixtureRealOdds, getLiveScores, setUseEspn } from "./services/liveScores.js";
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
  renderAiProfileModal,
  renderBattles,
  renderCommunity,
  renderCompose,
  renderConverter,
  renderHome,
  renderLive,
  renderMatchStatsModal,
  renderMyAccaContent,
  renderMySlips,
  renderOnlineNowSection,
  renderPasteSlip,
  renderRightLeaderboardCard,
  renderRightSlipOfDayCard,
  renderTipsHistory,
  renderTipsters,
  renderWonSlipZoomModal
} from "./views.js";
import {
  compressWonSlipImage,
  currentAiSlipDateKey,
  extractSlipDateKey,
  GOLDEN_AI_AVATAR,
  GOLDEN_AI_NAME,
  GOLDEN_AI_UID,
  isPastSixAmEat,
  mergeAllTipsHistory,
  pickDailyGoldenAiSlip,
  settleGoldenAiSlip,
  yesterdayAiSlipDateKey
} from "./golden-ai.js";
import { icon } from "./icons.js";

// Local-only fast auth flag (no Firebase Auth calls when true; Firebase files stay intact)
const USE_LOCAL_AUTH = true;
const LOCAL_USERS_KEY = "goldenodds_users";
const LOCAL_SESSION_KEY = "goldenodds_session";
const LOCAL_USER_DATA_PREFIX = "goldenodds_userdata_";
const PROFILE_LOCAL_PREFIX = "goldenodds_profile_";
const LEADERBOARD_LOCAL_KEY = "goldenodds_leaderboard";
const MAX_PHOTO_CHARS = 280000;
const BLOCKED_DEMO_IDS = new Set(["demo", "test", "john", "jane", "admin"]);

let fbApp = null;
let db = null;
let fbAuth = null;
let recaptchaVerifier = null;
let otpConfirmationResult = null;
let otpResendTimer = null;
let pendingPhoneE164 = "";
let activeProjectId = String(FIREBASE_CONFIG.projectId || "").trim();
let activeDatabaseId = String(DATABASE_ID || "").trim();
let publicListenersAttached = false;

const AI_SLIPS_LOCAL_KEY = "goldenodds_ai_slips";
const DAILY_SLIPS_LOCAL_KEY = "goldenodds_daily_slips_v1";
const ADMIN_SLIPS_LOCAL_KEY = "goldenodds_admin_slips_v1";
const WON_SLIPS_LOCAL_KEY = "goldenodds_won_slips";

function cleanPhotoUrl(raw) {
  const s = String(raw || "").trim();
  if (!s || s.length > 500) return "";
  if (s === GOLDEN_AI_AVATAR) return s;
  if (!s.startsWith("https://")) return "";
  return s;
}

function slipStatusRank(st) {
  const s = String(st || "pending").toLowerCase();
  if (s === "won" || s === "lost" || s === "void") return 2;
  return 1;
}

function hasSlipLegs(s) {
  return Boolean(s && ((Array.isArray(s.matches) && s.matches.length > 0) || (Array.isArray(s.legs) && s.legs.length > 0)));
}

function mergeSlipArchives(existingList, incomingList, maxCount = 500) {
  const byKey = new Map();
  const add = (raw) => {
    if (!raw || (!raw.id && !raw.date)) return;
    const isAdminDoc = raw.type === "admin" || raw._kind === "admin" || String(raw.id || "").endsWith("_admin");
    const kind = isAdminDoc ? "admin" : "ai";
    const dateKey = String(raw.date || raw._date || raw.id || "").replace(/_admin$/, "").slice(0, 10);
    const key = dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? `${kind}_${dateKey}` : String(raw.id || `${kind}_${dateKey}`);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, raw);
      return;
    }
    const prevRank = slipStatusRank(prev.status);
    const nextRank = slipStatusRank(raw.status);
    // Never revert a settled slip back to pending, and preserve richer legs/metadata
    const winner = nextRank >= prevRank ? { ...prev, ...raw } : { ...raw, ...prev };
    const prevLegs = Array.isArray(prev.legs) ? prev.legs : (Array.isArray(prev.matches) ? prev.matches : []);
    const nextLegs = Array.isArray(raw.legs) ? raw.legs : (Array.isArray(raw.matches) ? raw.matches : []);
    if (prevLegs.length > nextLegs.length) {
      winner.legs = prevLegs;
      if (kind === "ai" && !Array.isArray(winner.matches)) winner.matches = prevLegs;
    }
    if (!winner.bookingCode) winner.bookingCode = prev.bookingCode || raw.bookingCode || "";
    if (!winner.settledAt && prev.settledAt) winner.settledAt = prev.settledAt;
    byKey.set(key, winner);
  };
  (Array.isArray(existingList) ? existingList : []).forEach(add);
  (Array.isArray(incomingList) ? incomingList : []).forEach(add);
  return Array.from(byKey.values())
    .sort((a, b) => String(b.date || b._date || b.id || "").localeCompare(String(a.date || a._date || a.id || "")))
    .slice(0, maxCount);
}

function loadLocalDailySlips() {
  try {
    const raw = JSON.parse(localStorage.getItem(DAILY_SLIPS_LOCAL_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((s) => s && (s.id || s.date)) : [];
  } catch {
    return [];
  }
}

function saveLocalDailySlips(list) {
  const existing = loadLocalDailySlips();
  const merged = mergeSlipArchives(existing, list, 500);
  try {
    localStorage.setItem(DAILY_SLIPS_LOCAL_KEY, JSON.stringify(merged));
  } catch {}
  return merged;
}

function loadLocalAdminSlips() {
  try {
    const raw = JSON.parse(localStorage.getItem(ADMIN_SLIPS_LOCAL_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((s) => s && (s.id || s.date)) : [];
  } catch {
    return [];
  }
}

function saveLocalAdminSlips(list) {
  const existing = loadLocalAdminSlips();
  const merged = mergeSlipArchives(existing, list, 500);
  try {
    localStorage.setItem(ADMIN_SLIPS_LOCAL_KEY, JSON.stringify(merged));
  } catch {}
  return merged;
}

function loadLocalAiSlips() {
  try {
    const raw = JSON.parse(localStorage.getItem(AI_SLIPS_LOCAL_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((s) => s && s.date && hasSlipLegs(s)) : [];
  } catch {
    return [];
  }
}

function saveLocalAiSlips(list) {
  const existing = loadLocalAiSlips();
  const incoming = (Array.isArray(list) ? list : []).filter((s) => s && s.date && hasSlipLegs(s));
  const merged = mergeSlipArchives(existing, incoming, 500);
  try {
    localStorage.setItem(AI_SLIPS_LOCAL_KEY, JSON.stringify(merged));
  } catch {}
  return merged;
}

function loadLocalWonSlips() {
  try {
    const raw = JSON.parse(localStorage.getItem(WON_SLIPS_LOCAL_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((s) => s && s.id) : [];
  } catch {
    return [];
  }
}

function saveLocalWonSlips(list) {
  const clean = (Array.isArray(list) ? list : [])
    .filter((s) => s && s.id)
    .sort((a, b) => (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0))
    .slice(0, 50);
  try {
    localStorage.setItem(WON_SLIPS_LOCAL_KEY, JSON.stringify(clean));
  } catch {}
  return clean;
}

function isAiLeaderboardEntry(e) {
  return Boolean(e && (e.id === GOLDEN_AI_UID || String(e.username || "").toLowerCase().includes("golden ai")));
}

function ensureGoldenAiInLeaderboard(entries) {
  const list = Array.isArray(entries) ? [...entries] : [];
  if (!list.some(isAiLeaderboardEntry)) {
    list.push({
      id: GOLDEN_AI_UID,
      username: GOLDEN_AI_NAME,
      photoURL: GOLDEN_AI_AVATAR,
      photoBase64: "",
      points: 0,
      wins: 0,
      slips: 0,
      lastActive: new Date().toISOString()
    });
  }
  return list;
}

function normalizeTzPhone(rawInput) {
  let digits = String(rawInput || "").replace(/\D/g, "");
  if (digits.startsWith("255")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length !== 9) return "";
  return `+255${digits}`;
}

function deriveAuthUsername(fbUser) {
  if (!fbUser) return "Player";
  const display = cleanLeaderboardUsername(fbUser.displayName || "");
  if (display.length >= 2) return display;
  if (fbUser.email) {
    const localPart = cleanLeaderboardUsername(String(fbUser.email).split("@")[0] || "");
    if (localPart.length >= 2) return localPart;
  }
  if (fbUser.phoneNumber) {
    const tail = String(fbUser.phoneNumber).replace(/\D/g, "").slice(-4);
    return `TZ${tail}`;
  }
  return "Player";
}

function detectAuthMethod(fbUser) {
  const providers = Array.isArray(fbUser?.providerData) ? fbUser.providerData : [];
  if (providers.some((p) => p?.providerId === "phone")) return "phone";
  if (providers.some((p) => p?.providerId === "google.com")) return "google";
  if (fbUser?.phoneNumber && !fbUser?.email) return "phone";
  return "google";
}

function getFirestoreDocumentsBase() {
  if (!activeProjectId || !activeDatabaseId) return "";
  return `https://firestore.googleapis.com/v1/projects/${activeProjectId}/databases/${activeDatabaseId}/documents`;
}

function getLeaderboardRestUrl() {
  const base = getFirestoreDocumentsBase();
  return base ? `${base}/leaderboard` : "";
}

function getProfilesRestUrl() {
  const base = getFirestoreDocumentsBase();
  return base ? `${base}/profiles` : "";
}

function clearOtpTimer() {
  if (otpResendTimer) {
    clearInterval(otpResendTimer);
    otpResendTimer = null;
  }
}

function startOtpCooldown(seconds = 30) {
  clearOtpTimer();
  state.otpResendSeconds = seconds;
  otpResendTimer = setInterval(() => {
    state.otpResendSeconds = Math.max(0, Number(state.otpResendSeconds || 0) - 1);
    if (state.otpResendSeconds <= 0) clearOtpTimer();
    if (state.route === "/account" && state.otpSent && !state.user) render();
  }, 1000);
}

function resetRecaptcha() {
  if (recaptchaVerifier) {
    try { recaptchaVerifier.clear(); } catch {}
    recaptchaVerifier = null;
  }
}

function ensureRecaptchaVerifier() {
  if (!fbAuth) return null;
  const host = document.getElementById("recaptcha-container");
  if (!host) return null;
  if (recaptchaVerifier) return recaptchaVerifier;
  recaptchaVerifier = new RecaptchaVerifier(fbAuth, "recaptcha-container", {
    size: "invisible",
    callback: () => {},
    "expired-callback": () => {
      resetRecaptcha();
    }
  });
  return recaptchaVerifier;
}

async function syncFirebaseProfileAndLeaderboard(fbUser, methodOverride = "") {
  if (!db || !fbUser?.uid) return null;
  const uid = fbUser.uid;
  const authMethod = methodOverride || detectAuthMethod(fbUser);
  const rawUname = deriveAuthUsername(fbUser);
  const username = (rawUname && rawUname.trim().length >= 2 ? rawUname.trim() : "Player").slice(0, 40);
  const email = fbUser.email || "";
  const phone = fbUser.phoneNumber || "";
  const photoURL = cleanPhotoUrl(fbUser.photoURL || "");
  const nowIso = new Date().toISOString();

  let profileData = {
    uid,
    username,
    email,
    phone,
    photoURL,
    photoBase64: "",
    points: 0,
    wins: 0,
    slips: 0,
    authMethod,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  try {
    const pRef = doc(db, "profiles", uid);
    const snap = await getDoc(pRef);
    if (snap.exists()) {
      const ex = snap.data() || {};
      profileData = {
        uid,
        username: cleanLeaderboardUsername(ex.username || username) || username,
        email: ex.email || email,
        phone: ex.phone || phone,
        photoURL: cleanPhotoUrl(photoURL || ex.photoURL || ""),
        photoBase64: String(ex.photoBase64 || "").startsWith("data:image/") ? ex.photoBase64 : "",
        points: Math.max(0, Math.round(Number(ex.points) || 0)),
        wins: Math.max(0, Math.round(Number(ex.wins) || 0)),
        slips: Math.max(0, Math.round(Number(ex.slips) || 0)),
        authMethod: ex.authMethod || authMethod,
        createdAt: ex.createdAt || nowIso,
        updatedAt: nowIso
      };
    }
    await setDoc(pRef, { ...profileData, isOnline: true, lastSeen: serverTimestamp(), lastActive: serverTimestamp() }, { merge: true });
    console.log("Firestore write success: profiles/" + uid);
  } catch (error) {
    console.error("Firestore write failed: " + (error?.message || error));
    showToast("Failed to go online: " + (error?.message || error) + " Check Firestore Rules");
  }

  try {
    const lRef = doc(db, "leaderboard", uid);
    const lSnap = await getDoc(lRef);
    const existing = lSnap.exists() ? lSnap.data() || {} : null;
    const pts = Math.max(0, Math.round(Number(existing?.points ?? profileData.points) || 0));
    const wins = Math.max(0, Math.round(Number(existing?.totalWins ?? existing?.wins ?? profileData.wins) || 0));
    const losses = Math.max(0, Math.round(Number(existing?.losses) || 0));
    const slips = Math.max(wins + losses, Math.round(Number(existing?.totalSlips ?? existing?.slips ?? profileData.slips) || 0));
    const winRate = computeEntryWinRate(wins, losses, slips, existing?.winRate);
    const lbPayload = {
      uid,
      username: profileData.username,
      name: String(existing?.name || profileData.username).slice(0, 60),
      points: pts,
      weeklyPoints: Math.max(0, Math.round(Number(existing?.weeklyPoints ?? pts) || 0)),
      monthlyPoints: Math.max(0, Math.round(Number(existing?.monthlyPoints ?? pts) || 0)),
      wins,
      totalWins: wins,
      losses,
      slips,
      totalSlips: slips,
      winRate,
      totalProfit: Number.isFinite(Number(existing?.totalProfit)) ? Math.round(Number(existing.totalProfit)) : 0,
      isOnline: true,
      lastActive: serverTimestamp(),
      date: nowIso
    };
    const lbPhotoUrl = cleanPhotoUrl(profileData.photoURL || existing?.avatar || existing?.photoURL || "");
    const lbPhotoB64 = String(profileData.photoBase64 || existing?.photoBase64 || "");
    if (lbPhotoUrl) {
      lbPayload.photoURL = lbPhotoUrl;
      lbPayload.avatar = lbPhotoUrl;
    }
    if (lbPhotoB64 && lbPhotoB64.startsWith("data:image/") && lbPhotoB64.length <= MAX_PHOTO_CHARS) {
      lbPayload.photoBase64 = lbPhotoB64;
    }
    await setDoc(lRef, lbPayload, { merge: true });
    console.log("Firestore write success: leaderboard/" + uid);
  } catch (error) {
    console.error("Firestore write failed: " + (error?.message || error));
    showToast("Failed to save - Check internet / Firestore Rules");
  }

  return profileData;
}

async function sendNotification(toUid, title, body, type = "info") {
  if (!db || !fbAuth?.currentUser || !toUid) return;
  try {
    await addDoc(collection(db, "notifications", String(toUid), "items"), {
      title: String(title || "GOLDENODDS").slice(0, 140),
      body: String(body || "").slice(0, 400),
      type: String(type || "info").slice(0, 40),
      read: false,
      createdAt: serverTimestamp(),
      createdAtMs: Date.now()
    });
  } catch (error) {
    console.error("sendNotification failed: " + (error?.message || error));
  }
}

async function notifyOnlineFriends(title, body, type = "info") {
  if (!db || !fbAuth?.currentUser) return;
  const myUid = fbAuth.currentUser.uid;
  const now = Date.now();
  const targets = (state.onlineProfiles || [])
    .filter((p) => {
      const uid = p.uid || p.id;
      const seen = p.lastSeen?.toMillis?.() || Number(p.lastSeen) || p.lastActive?.toMillis?.() || 0;
      return uid && uid !== myUid && p.isOnline !== false && seen > 0 && now - seen < 300000;
    })
    .slice(0, 15);
  await Promise.allSettled(targets.map((p) => sendNotification(p.uid || p.id, title, body, type)));
}

let presenceErrorShown = false;
let onlineNotifSentForUid = "";

async function updatePresence(isOnline, notifyPeers = false) {
  const fbUser = fbAuth?.currentUser;
  if (!db || !fbUser?.uid) return;
  const uid = fbUser.uid;
  const onlineFlag = Boolean(isOnline);
  const uname = cleanLeaderboardUsername(state.profile?.username || state.profile?.name || deriveAuthUsername(fbUser)) || deriveAuthUsername(fbUser);
  const safeName = uname.length >= 2 ? uname : "Player";
  const photoURL = cleanPhotoUrl(state.profile?.photoURL || fbUser.photoURL || "");
  const nowIso = new Date().toISOString();
  try {
    const payload = {
      uid,
      username: safeName,
      email: fbUser.email || "",
      photoURL,
      isOnline: onlineFlag,
      lastSeen: serverTimestamp(),
      lastActive: serverTimestamp(),
      updatedAt: nowIso
    };
    await setDoc(doc(db, "profiles", uid), payload, { merge: true });
    presenceErrorShown = false;
    state.profilesError = "";
    if (onlineFlag && notifyPeers && onlineNotifSentForUid !== uid) {
      onlineNotifSentForUid = uid;
      notifyOnlineFriends(`${safeName} is online`, "Tap Home or Ranks to see live slips together.", "presence");
    }
  } catch (error) {
    console.error("Presence update failed (profiles): " + (error?.message || error));
    state.profilesError = error?.message || String(error);
    if (!presenceErrorShown) {
      presenceErrorShown = true;
      showToast("Failed to go online: " + (error?.message || error) + " Check Firestore Rules");
    }
  }
  // Update leaderboard separately so a missing leaderboard doc never breaks online presence
  try {
    const lbRef = doc(db, "leaderboard", uid);
    const lbSnap = await getDoc(lbRef);
    if (lbSnap.exists()) {
      await setDoc(lbRef, { isOnline: onlineFlag, lastActive: serverTimestamp() }, { merge: true });
    }
  } catch {}
}

function requestBrowserNotifPermission() {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "default") return;
    Notification.requestPermission()
      .then((perm) => {
        if (perm === "granted" && db && fbAuth?.currentUser?.uid) {
          console.log("Notification permission granted");
          setDoc(doc(db, "profiles", fbAuth.currentUser.uid), { fcmToken: `web-perm:${perm}` }, { merge: true }).catch(() => {});
        }
      })
      .catch(() => {});
  } catch {}
}

async function syncUserProgressToFirestore({ addPoints = 0, addWins = 0, addLosses = 0, addSlips = 0, addProfit = 0, photoBase64 = "" } = {}) {
  const fbUser = fbAuth?.currentUser;
  if (!db || !fbUser?.uid) {
    console.warn("Firestore write failed: Sign in with Google or Phone OTP to sync globally across devices.");
    showToast("Sign in with Google or Phone OTP to save to Global Ranks");
    return { ok: false, reason: "no_auth" };
  }
  const uid = fbUser.uid;
  const nowIso = new Date().toISOString();
  const deltaPts = Math.min(5000, Math.max(-200, Math.round(Number(addPoints) || 0)));
  const incWins = Math.min(10, Math.max(0, Math.round(Number(addWins) || 0)));
  const incLosses = Math.min(10, Math.max(0, Math.round(Number(addLosses) || 0)));
  const incSlips = Math.min(20, Math.max(0, Math.round(Number(addSlips) || 0)));
  const deltaProfit = Math.round(Number(addProfit) || 0);
  const displayName = cleanLeaderboardUsername(state.profile?.username || state.profile?.name || deriveAuthUsername(fbUser)) || deriveAuthUsername(fbUser);
  const photoURL = cleanPhotoUrl(state.profile?.photoURL || fbUser.photoURL || "");
  const cleanB64 = String(photoBase64 || state.profilePhoto || state.profile?.photoBase64 || "");
  const safeB64 = cleanB64.startsWith("data:image/") && cleanB64.length <= MAX_PHOTO_CHARS ? cleanB64 : "";

  try {
    const pRef = doc(db, "profiles", uid);
    const lRef = doc(db, "leaderboard", uid);

    const result = await runTransaction(db, async (tx) => {
      const [pSnap, lSnap] = await Promise.all([tx.get(pRef), tx.get(lRef)]);
      const pEx = pSnap.exists() ? pSnap.data() || {} : {};
      const lEx = lSnap.exists() ? lSnap.data() || {} : {};

      const prevPts = Math.max(Number(lEx.points) || 0, Number(pEx.points) || 0);
      const prevWeekly = Math.max(0, Number(lEx.weeklyPoints) || 0);
      const prevMonthly = Math.max(0, Number(lEx.monthlyPoints) || 0);
      const prevWins = Math.max(Number(lEx.totalWins) || 0, Number(lEx.wins) || 0, Number(pEx.wins) || 0);
      const prevLosses = Math.max(0, Number(lEx.losses) || 0);
      const prevSlips = Math.max(Number(lEx.totalSlips) || 0, Number(lEx.slips) || 0, Number(pEx.slips) || 0);
      const prevProfit = Number(lEx.totalProfit) || 0;

      const nextPts = Math.min(10000000, Math.max(0, Math.round(prevPts + deltaPts)));
      const nextWeekly = Math.min(10000000, Math.max(0, Math.round(prevWeekly + Math.max(0, deltaPts))));
      const nextMonthly = Math.min(10000000, Math.max(0, Math.round(prevMonthly + Math.max(0, deltaPts))));
      const nextWins = Math.min(100000, Math.round(prevWins + incWins));
      const nextLosses = Math.min(100000, Math.round(prevLosses + incLosses));
      const nextSlips = Math.min(100000, Math.max(nextWins + nextLosses, Math.round(prevSlips + incSlips)));
      const nextProfit = Math.min(1000000000, Math.max(-100000000, Math.round(prevProfit + deltaProfit)));
      const settledTotal = nextWins + nextLosses;
      const winRate = settledTotal > 0 ? Math.min(100, Math.round((nextWins / settledTotal) * 1000) / 10) : (nextSlips > 0 ? Math.min(100, Math.round((nextWins / nextSlips) * 1000) / 10) : 0);

      const profilePayload = {
        uid,
        username: displayName,
        email: fbUser.email || pEx.email || "",
        phone: fbUser.phoneNumber || pEx.phone || "",
        points: nextPts,
        wins: nextWins,
        slips: nextSlips,
        authMethod: pEx.authMethod || detectAuthMethod(fbUser),
        isOnline: true,
        lastActive: serverTimestamp(),
        updatedAt: nowIso
      };
      if (photoURL) profilePayload.photoURL = photoURL;
      if (safeB64) profilePayload.photoBase64 = safeB64;

      const lbPayload = {
        uid,
        username: displayName,
        name: displayName,
        points: nextPts,
        weeklyPoints: nextWeekly,
        monthlyPoints: nextMonthly,
        wins: nextWins,
        totalWins: nextWins,
        losses: nextLosses,
        slips: nextSlips,
        totalSlips: nextSlips,
        winRate,
        totalProfit: nextProfit,
        isOnline: true,
        lastActive: serverTimestamp(),
        date: nowIso
      };
      if (photoURL) {
        lbPayload.photoURL = photoURL;
        lbPayload.avatar = photoURL;
      }
      if (safeB64) lbPayload.photoBase64 = safeB64;

      tx.set(pRef, profilePayload, { merge: true });
      tx.set(lRef, lbPayload, { merge: true });
      return { points: nextPts, wins: nextWins, losses: nextLosses, slips: nextSlips, winRate, totalProfit: nextProfit };
    });

    if (state.profile && state.user?.uid === uid) {
      state.profile = { ...state.profile, points: result.points, wins: result.wins, slips: result.slips };
    }
    console.log("Firestore write success (tx): profiles/" + uid + " & leaderboard/" + uid, result);
    return { ok: true, ...result };
  } catch (error) {
    console.error("Firestore write failed: " + (error?.message || error));
    showToast("Failed to save - Check internet / Firestore Rules");
    return { ok: false, error };
  }
}

async function applyFirebaseUserToState(fbUser, methodOverride = "", redirectToHome = false) {
  if (!fbUser?.uid || isSigningOut) return;
  const authMethod = methodOverride || detectAuthMethod(fbUser);
  const displayName = deriveAuthUsername(fbUser);
  const photoURL = cleanPhotoUrl(fbUser.photoURL || "");
  const localSavedPhoto = loadLocalProfilePhoto(fbUser.uid) || loadLocalProfilePhoto(displayName);

  // Clear local fallback session so signing out later cannot restore it
  saveLocalSession(null);
  state.user = {
    uid: fbUser.uid,
    username: displayName,
    displayName,
    email: fbUser.email || "",
    emailVerified: Boolean(fbUser.emailVerified),
    phoneNumber: fbUser.phoneNumber || "",
    photoURL,
    authMethod,
    isLocal: false,
    getIdToken: () => fbUser.getIdToken()
  };
  state.profile = {
    uid: fbUser.uid,
    name: displayName,
    username: displayName,
    email: fbUser.email || "",
    phone: fbUser.phoneNumber || "",
    photoURL,
    photoBase64: localSavedPhoto,
    points: 0,
    wins: 0,
    slips: 0,
    authMethod,
    createdAt: Date.now()
  };
  state.profilePhoto = localSavedPhoto || photoURL;
  state.authError = "";
  state.authNotice = "";
  state.authLoading = false;
  state.authMethodActive = "";
  state.otpSent = false;
  state.otpDigits = ["", "", "", "", "", ""];
  clearOtpTimer();
  resetRecaptcha();
  render();

  // Attach owner-scoped Firestore listeners & ensure user doc/device exist
  ensureUserProfile(fbUser);
  registerThisDevice(fbUser);
  attachUserListeners(fbUser);

  const synced = await syncFirebaseProfileAndLeaderboard(fbUser, authMethod);
  if (synced && state.user?.uid === fbUser.uid) {
    state.profile = { ...(state.profile || {}), ...synced, name: synced.username };
    state.profilePhoto = synced.photoBase64 || synced.photoURL || photoURL;
    if (synced.photoBase64) saveLocalProfilePhoto(fbUser.uid, synced.photoBase64);
    render();
  }
  fetchGlobalLeaderboard();
  requestBrowserNotifPermission();
  updatePresence(true, true);
  syncAdminRequestsListener();

  if (redirectToHome && (state.route === "/account" || state.route === "/login")) {
    go("/", true);
  }
}

async function initFirebaseClient() {
  try {
    const { firebaseConfig, databaseId, useEspn, configured } = await loadFirebaseConfig();
    setUseEspn(useEspn);
    if (firebaseConfig?.projectId) activeProjectId = String(firebaseConfig.projectId).trim();
    if (databaseId) activeDatabaseId = String(databaseId).trim();
    if (configured && firebaseConfig.apiKey && firebaseConfig.projectId && !fbApp) {
      fbApp = initializeApp(firebaseConfig);
      db = initializeFirestore(fbApp, {}, activeDatabaseId);
      fbAuth = getAuth(fbApp);

      // Handle redirect result (fallback when popup is blocked on mobile browsers)
      getRedirectResult(fbAuth)
        .then((res) => {
          if (res?.user && !isSigningOut) {
            applyFirebaseUserToState(res.user, detectAuthMethod(res.user), true);
            showToast(`Welcome, ${deriveAuthUsername(res.user)}`);
          }
        })
        .catch(() => {});

      onAuthStateChanged(fbAuth, (fbUser) => {
        if (isSigningOut) return;
        if (fbUser) {
          applyFirebaseUserToState(fbUser, detectAuthMethod(fbUser), false);
        } else if (state.user && !state.user.isLocal) {
          resetSignedOutState();
          render();
        }
      });
    }
  } catch {
    // Graceful fallback: local Username + Password auth, localStorage, and /api/leaderboard still work.
  }
}

const LOCAL_SLIPS_KEY = "go_manual_slips";

function safeLeaderboardDocId(username) {
  return String(username || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

function isDemoUsername(username) {
  return BLOCKED_DEMO_IDS.has(safeLeaderboardDocId(username));
}

function cleanLeaderboardUsername(raw) {
  return String(raw || "")
    .replace(/[^a-zA-Z0-9_.\- ]/g, "")
    .trim()
    .slice(0, 30);
}

function computeEntryWinRate(wins, losses, slips, explicitRate) {
  const exp = Number(explicitRate);
  if (Number.isFinite(exp) && exp >= 0 && exp <= 100 && (wins > 0 || losses > 0 || exp > 0)) {
    return Math.round(exp * 10) / 10;
  }
  const settled = (Number(wins) || 0) + (Number(losses) || 0);
  if (settled > 0) return Math.min(100, Math.round(((Number(wins) || 0) / settled) * 1000) / 10);
  if ((Number(slips) || 0) > 0) return Math.min(100, Math.round(((Number(wins) || 0) / (Number(slips) || 1)) * 1000) / 10);
  return 0;
}

function normalizeFirestoreLeaderboardDoc(docId, data = {}) {
  const isAi = docId === GOLDEN_AI_UID || data.uid === GOLDEN_AI_UID || String(data.username || data.name || "").toLowerCase().includes("golden ai");
  const cleanName = isAi ? GOLDEN_AI_NAME : cleanLeaderboardUsername(data.username || data.name || docId || "");
  if (cleanName.length < 2 || (!isAi && isDemoUsername(cleanName))) return null;
  const rawPhoto = String(data.photoBase64 || "");
  const photoBase64 = rawPhoto.startsWith("data:image/") && rawPhoto.length <= MAX_PHOTO_CHARS ? rawPhoto : "";
  const photoURL = isAi ? GOLDEN_AI_AVATAR : cleanPhotoUrl(data.avatar || data.photoURL || "");
  const rawLast = data.lastActive;
  const lastActiveStr =
    typeof rawLast === "string"
      ? rawLast
      : rawLast && typeof rawLast.toDate === "function"
        ? rawLast.toDate().toISOString()
        : String(data.date || "");
  const wins = Math.max(0, Math.round(Number(data.totalWins ?? data.wins) || 0));
  const losses = Math.max(0, Math.round(Number(data.losses) || 0));
  const slips = Math.max(wins + losses, Math.round(Number(data.totalSlips ?? data.slips) || 0));
  const points = Math.max(0, Math.round(Number(data.points) || 0));
  const weeklyPoints = Math.max(0, Math.round(Number(data.weeklyPoints ?? data.points) || 0));
  const monthlyPoints = Math.max(0, Math.round(Number(data.monthlyPoints ?? data.points) || 0));
  const totalProfit = Number.isFinite(Number(data.totalProfit)) ? Math.round(Number(data.totalProfit)) : 0;
  const winRate = computeEntryWinRate(wins, losses, slips, data.winRate);
  return {
    id: docId,
    uid: String(data.uid || docId),
    name: String(data.name || cleanName),
    username: cleanName,
    avatar: photoURL,
    photoURL,
    photoBase64,
    points,
    weeklyPoints,
    monthlyPoints,
    wins,
    totalWins: wins,
    losses,
    slips,
    totalSlips: slips,
    winRate,
    totalProfit,
    rank: Math.max(0, Math.round(Number(data.rank) || 0)),
    isOnline: data.isOnline !== false,
    lastActive: lastActiveStr
  };
}

function sortLeaderboardTop20(entries) {
  return [...(Array.isArray(entries) ? entries : [])]
    .filter((e) => e && (e.username || e.name) && String(e.username || e.name).trim().length >= 2 && (isAiLeaderboardEntry(e) || !isDemoUsername(e.username || e.name)))
    .map((e) => {
      const isAi = isAiLeaderboardEntry(e);
      const cleanName = isAi ? GOLDEN_AI_NAME : cleanLeaderboardUsername(e.username || e.name);
      const rawPhoto = String(e.photoBase64 || "");
      const photoBase64 = rawPhoto.startsWith("data:image/") && rawPhoto.length <= MAX_PHOTO_CHARS ? rawPhoto : "";
      const photoURL = isAi ? GOLDEN_AI_AVATAR : cleanPhotoUrl(e.avatar || e.photoURL || "");
      const docId = String(e.id || e.uid || (isAi ? GOLDEN_AI_UID : safeLeaderboardDocId(cleanName)));
      const wins = Math.max(0, Math.round(Number(e.totalWins ?? e.wins) || 0));
      const losses = Math.max(0, Math.round(Number(e.losses) || 0));
      const slips = Math.max(wins + losses, Math.round(Number(e.totalSlips ?? e.slips) || 0));
      const points = Math.max(0, Math.round(Number(e.points) || 0));
      const weeklyPoints = Math.max(0, Math.round(Number(e.weeklyPoints ?? points) || 0));
      const monthlyPoints = Math.max(0, Math.round(Number(e.monthlyPoints ?? points) || 0));
      const totalProfit = Number.isFinite(Number(e.totalProfit)) ? Math.round(Number(e.totalProfit)) : 0;
      const winRate = computeEntryWinRate(wins, losses, slips, e.winRate);
      return {
        id: docId,
        uid: String(e.uid || docId),
        name: String(e.name || cleanName),
        username: cleanName,
        avatar: photoURL,
        photoURL,
        photoBase64,
        points,
        weeklyPoints,
        monthlyPoints,
        wins,
        totalWins: wins,
        losses,
        slips,
        totalSlips: slips,
        winRate,
        totalProfit,
        isOnline: e.isOnline !== false,
        lastActive: String(e.lastActive || e.date || "")
      };
    })
    .filter((e) => e.username.length >= 2 && (isAiLeaderboardEntry(e) || !isDemoUsername(e.username)))
    .sort((a, b) => (b.points - a.points) || (b.wins - a.wins) || (b.winRate - a.winRate) || a.username.localeCompare(b.username))
    .slice(0, 50)
    .map((e, idx) => ({ ...e, rank: idx + 1 }));
}

function loadLocalLeaderboard() {
  try {
    const raw = JSON.parse(localStorage.getItem(LEADERBOARD_LOCAL_KEY) || "[]");
    const cleaned = sortLeaderboardTop20(Array.isArray(raw) ? raw : []);
    return cleaned;
  } catch {
    return [];
  }
}

function saveLocalLeaderboard(entries) {
  const top20 = sortLeaderboardTop20(entries);
  try {
    localStorage.setItem(LEADERBOARD_LOCAL_KEY, JSON.stringify(top20));
  } catch {}
  return top20;
}

function loadLocalProfilePhoto(username) {
  const key = safeLeaderboardDocId(username);
  if (!key) return "";
  try {
    const raw = localStorage.getItem(`${PROFILE_LOCAL_PREFIX}${key}`) || "";
    return raw.startsWith("data:image/") && raw.length <= MAX_PHOTO_CHARS ? raw : "";
  } catch {
    return "";
  }
}

function saveLocalProfilePhoto(username, photoBase64) {
  const key = safeLeaderboardDocId(username);
  if (!key) return;
  try {
    if (photoBase64 && photoBase64.startsWith("data:image/") && photoBase64.length <= MAX_PHOTO_CHARS) {
      localStorage.setItem(`${PROFILE_LOCAL_PREFIX}${key}`, photoBase64);
    }
  } catch {}
}

async function fetchRemoteProfilePhoto(username) {
  const docId = safeLeaderboardDocId(username);
  if (!docId || isDemoUsername(docId)) return "";
  const profilesUrl = getProfilesRestUrl();
  if (!profilesUrl) return "";
  try {
    const res = await fetch(`${profilesUrl}/${encodeURIComponent(docId)}`, {
      method: "GET",
      headers: { Accept: "application/json" }
    });
    if (!res.ok) return "";
    const data = await res.json();
    const raw = String(data?.fields?.photoBase64?.stringValue || "");
    if (raw.startsWith("data:image/") && raw.length <= MAX_PHOTO_CHARS) {
      saveLocalProfilePhoto(username, raw);
      return raw;
    }
  } catch {}
  return "";
}

async function cropAndCompressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
        const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
        const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));
        let target = Math.min(side, 320);
        const maxBytes = 200 * 1024;
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        while (target >= 96) {
          canvas.width = target;
          canvas.height = target;
          ctx.clearRect(0, 0, target, target);
          ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);
          for (let q = 0.82; q >= 0.30; q -= 0.12) {
            const dataUrl = canvas.toDataURL("image/jpeg", Number(q.toFixed(2)));
            const approxBytes = Math.ceil((dataUrl.split(",")[1] || "").length * 0.75);
            if (approxBytes <= maxBytes && dataUrl.length <= MAX_PHOTO_CHARS) {
              return resolve(dataUrl);
            }
          }
          target = Math.floor(target * 0.75);
        }
        reject(new Error("Photo is too large even after compression."));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function parseFirestoreLeaderboardDoc(docItem) {
  const f = docItem?.fields || {};
  const idPart = String(docItem?.name || "").split("/").pop() || "";
  const username = cleanLeaderboardUsername(f.username?.stringValue || idPart || "");
  if (username.length < 2 || isDemoUsername(username)) return null;
  const points = Number(f.points?.integerValue ?? f.points?.doubleValue ?? 0);
  const wins = Number(f.wins?.integerValue ?? f.wins?.doubleValue ?? 0);
  const slips = Number(f.slips?.integerValue ?? f.slips?.doubleValue ?? 0);
  const rawPhoto = String(f.photoBase64?.stringValue || "");
  const photoBase64 = rawPhoto.startsWith("data:image/") && rawPhoto.length <= MAX_PHOTO_CHARS ? rawPhoto : "";
  const photoURL = cleanPhotoUrl(f.photoURL?.stringValue || "");
  return {
    id: idPart || safeLeaderboardDocId(username),
    username,
    photoURL,
    photoBase64,
    points: Number.isFinite(points) ? Math.max(0, Math.round(points)) : 0,
    wins: Number.isFinite(wins) ? Math.max(0, Math.round(wins)) : 0,
    slips: Number.isFinite(slips) ? Math.max(0, Math.round(slips)) : 0,
    lastActive: String(f.lastActive?.stringValue || f.lastActive?.timestampValue || f.date?.stringValue || f.date?.timestampValue || "")
  };
}

function isWinningSlip(slip) {
  if (!slip) return false;
  if (String(slip.status || "").toUpperCase() === "WON") return true;
  const legs = Array.isArray(slip.legs) ? slip.legs : [];
  return legs.length > 0 && legs.every((l) => String(l?.status || l?.result || "").toUpperCase() === "WON");
}

function upsertLocalLeaderboardEntry({ username, points = 0, wins = 0, slips = 0, photoBase64 = "", lastActive = new Date().toISOString() }) {
  const cleanName = cleanLeaderboardUsername(username);
  const id = safeLeaderboardDocId(cleanName);
  if (!id || cleanName.length < 2 || isDemoUsername(cleanName)) return loadLocalLeaderboard();
  const current = loadLocalLeaderboard();
  const existing = current.find((e) => safeLeaderboardDocId(e.username) === id);
  const addPts = Math.min(5000, Math.max(0, Math.round(Number(points) || 0)));
  const addWins = Math.min(10, Math.max(0, Math.round(Number(wins) || 0)));
  const addSlips = Math.min(20, Math.max(0, Math.round(Number(slips) || 0)));
  const finalPhoto = photoBase64 && photoBase64.startsWith("data:image/") && photoBase64.length <= MAX_PHOTO_CHARS
    ? photoBase64
    : (existing?.photoBase64 || "");
  const nextEntry = {
    id,
    username: cleanName,
    photoBase64: finalPhoto,
    points: Math.min(10000000, (existing ? existing.points : 0) + addPts),
    wins: Math.min(100000, (existing ? existing.wins : 0) + addWins),
    slips: Math.min(100000, (existing ? existing.slips : 0) + addSlips),
    lastActive
  };
  const merged = [nextEntry, ...current.filter((e) => safeLeaderboardDocId(e.username) !== id)];
  return saveLocalLeaderboard(merged);
}

let lbSlowTimer = null;

function startLeaderboardSlowTimer() {
  if (lbSlowTimer) clearTimeout(lbSlowTimer);
  state.leaderboardSlowLoading = false;
  lbSlowTimer = setTimeout(() => {
    if (state.leaderboardLoading) {
      state.leaderboardSlowLoading = true;
      if (state.route === "/ranks") render();
    }
  }, 3000);
}

function clearLeaderboardSlowTimer() {
  if (lbSlowTimer) {
    clearTimeout(lbSlowTimer);
    lbSlowTimer = null;
  }
  state.leaderboardSlowLoading = false;
}

async function fetchGlobalLeaderboard() {
  state.leaderboardLoading = true;
  state.leaderboardError = "";
  startLeaderboardSlowTimer();
  if (state.route === "/ranks" || state.route === "/account") render();

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    clearLeaderboardSlowTimer();
    state.leaderboardSource = "offline";
    state.leaderboardError = "No Internet - Check Connection - Tap to Retry";
    state.leaderboardLoading = false;
    if (state.route === "/ranks" || state.route === "/account") render();
    return state.leaderboard;
  }

  // 1) Primary: Direct Firestore SDK query (live global Top 50 collection)
  if (db) {
    try {
      const q = query(collection(db, "leaderboard"), orderBy("points", "desc"), limit(50));
      const snap = await getDocs(q);
      const rows = snap.docs
        .map((d) => normalizeFirestoreLeaderboardDoc(d.id, d.data() || {}))
        .filter(Boolean);
      state.leaderboard = sortLeaderboardTop20(rows);
      state.leaderboardSource = "global";
      state.leaderboardError = "";
      state.leaderboardLoading = false;
      clearLeaderboardSlowTimer();
      console.log("Firestore leaderboard loaded:", state.leaderboard.length);
      if (state.route === "/ranks" || state.route === "/account") render();
      return state.leaderboard;
    } catch (error) {
      console.error("Firestore read failed: " + (error?.message || error));
      state.leaderboardError = "No Internet - Check Connection - Tap to Retry";
    }
  }

  // 2) Secondary: Direct Firestore REST API (if SDK not initialized yet)
  const leaderboardUrl = getLeaderboardRestUrl();
  if (leaderboardUrl) {
    try {
      const fsRes = await fetch(`${leaderboardUrl}?pageSize=50`, {
        method: "GET",
        headers: { Accept: "application/json" }
      });
      if (fsRes.ok) {
        const data = await fsRes.json();
        const docs = Array.isArray(data?.documents) ? data.documents : [];
        const parsed = docs.map(parseFirestoreLeaderboardDoc).filter(Boolean);
        state.leaderboard = sortLeaderboardTop20(parsed);
        state.leaderboardSource = "global";
        state.leaderboardError = "";
        state.leaderboardLoading = false;
        clearLeaderboardSlowTimer();
        if (state.route === "/ranks" || state.route === "/account") render();
        return state.leaderboard;
      }
    } catch (error) {
      console.error("Firestore REST leaderboard failed: " + (error?.message || error));
    }
  }

  state.leaderboard = [];
  state.leaderboardSource = "error";
  state.leaderboardError = "No Internet - Check Connection - Tap to Retry";
  state.leaderboardLoading = false;
  clearLeaderboardSlowTimer();
  if (state.route === "/ranks" || state.route === "/account") render();
  return state.leaderboard;
}

async function uploadProfilePhotoGlobal(username, photoBase64) {
  const cleanName = cleanLeaderboardUsername(username);
  const docId = safeLeaderboardDocId(cleanName);
  if (!docId || isDemoUsername(docId) || !photoBase64) return false;
  saveLocalProfilePhoto(cleanName, photoBase64);
  state.profilePhoto = photoBase64;
  state.leaderboard = upsertLocalLeaderboardEntry({ username: cleanName, points: 0, wins: 0, slips: 0, photoBase64 });
  render();

  const now = new Date().toISOString();
  // Upload to Firestore profiles/{docId}
  const profilesUrl = getProfilesRestUrl();
  if (profilesUrl) {
    try {
      const profilePatchUrl =
        `${profilesUrl}/${encodeURIComponent(docId)}` +
        `?updateMask.fieldPaths=username&updateMask.fieldPaths=photoBase64&updateMask.fieldPaths=updatedAt`;
      await fetch(profilePatchUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            username: { stringValue: cleanName },
            photoBase64: { stringValue: photoBase64 },
            updatedAt: { stringValue: now }
          }
        })
      });
    } catch {}
  }

  // Sync onto leaderboard entry too
  const res = await submitLeaderboardWin({ username: cleanName, points: 0, wins: 0, slips: 0, photoBase64, date: now });
  return Boolean(res.ok);
}

async function submitLeaderboardWin({ username, points = 0, wins = 0, slips = 0, photoBase64 = "", date = new Date().toISOString() }) {
  const cleanName = cleanLeaderboardUsername(username);
  const docId = safeLeaderboardDocId(cleanName);
  const addPts = Math.min(5000, Math.max(0, Math.round(Number(points) || 0)));
  const addWins = Math.min(10, Math.max(0, Math.round(Number(wins) || 0)));
  const addSlips = Math.min(20, Math.max(0, Math.round(Number(slips) || 0)));
  if (!docId || cleanName.length < 2 || isDemoUsername(docId)) return { ok: false, source: "invalid" };
  const activePhoto = (photoBase64 && photoBase64.startsWith("data:image/"))
    ? photoBase64
    : loadLocalProfilePhoto(cleanName);

  // Immediately update local cache so offline users never lose their rank
  state.leaderboard = upsertLocalLeaderboardEntry({
    username: cleanName,
    points: addPts,
    wins: addWins,
    slips: addSlips,
    photoBase64: activePhoto,
    lastActive: date
  });
  render();

  // 1) Try Vercel serverless API (/api/leaderboard)
  try {
    const apiRes = await fetch("/api/leaderboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: cleanName,
        points: addPts,
        wins: addWins,
        slips: addSlips,
        photoBase64: activePhoto,
        lastActive: date,
        date
      })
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
  const leaderboardUrl = getLeaderboardRestUrl();
  if (leaderboardUrl) {
    try {
      let prevPoints = 0;
      let prevWins = 0;
      let prevSlips = 0;
      let prevPhoto = "";
      const getRes = await fetch(`${leaderboardUrl}/${encodeURIComponent(docId)}`, {
        method: "GET",
        headers: { Accept: "application/json" }
      });
      if (getRes.ok) {
        const existing = parseFirestoreLeaderboardDoc(await getRes.json());
        if (existing) {
          prevPoints = existing.points;
          prevWins = existing.wins;
          prevSlips = existing.slips;
          prevPhoto = existing.photoBase64;
        }
      }
      const nextPoints = Math.min(10000000, prevPoints + addPts);
      const nextWins = Math.min(100000, prevWins + addWins);
      const nextSlips = Math.min(100000, prevSlips + addSlips);
      const finalPhoto = activePhoto || prevPhoto || "";
      const maskParts = ["username", "points", "wins", "slips", "lastActive", "date"];
      const fields = {
        username: { stringValue: cleanName },
        points: { integerValue: String(nextPoints) },
        wins: { integerValue: String(nextWins) },
        slips: { integerValue: String(nextSlips) },
        lastActive: { stringValue: date },
        date: { stringValue: date }
      };
      if (finalPhoto && finalPhoto.startsWith("data:image/") && finalPhoto.length <= MAX_PHOTO_CHARS) {
        fields.photoBase64 = { stringValue: finalPhoto };
        maskParts.push("photoBase64");
      }
      const maskQuery = maskParts.map((k) => `updateMask.fieldPaths=${k}`).join("&");
      const patchRes = await fetch(`${leaderboardUrl}/${encodeURIComponent(docId)}?${maskQuery}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields })
      });
      if (patchRes.ok) {
        await fetchGlobalLeaderboard();
        return { ok: true, source: "global" };
      }
    } catch {}
  }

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
  const users = readLocalUsers();
  const createdAt = users[user.uid]?.createdAt || session.loggedInAt || Date.now();
  state.user = user;
  state.profile = {
    name: user.displayName,
    username: user.username,
    role: "USER",
    createdAt,
    defaultBookie: state.defaultBookie
  };
  state.profilePhoto = loadLocalProfilePhoto(user.displayName);
  const data = loadLocalUserData(user.uid);
  state.savedSlips = data.savedSlips;
  state.mySlips = data.mySlips;
  state.convertedCodes = data.convertedCodes;
  state.history = data.history;
  state.devices = [];
  state.authError = "";
  state.authNotice = "";
  if (!state.profilePhoto) {
    fetchRemoteProfilePhoto(user.displayName).then((remote) => {
      if (remote && state.user?.uid === user.uid) {
        state.profilePhoto = remote;
        render();
      }
    });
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

// Firestore client instance is initialized dynamically after /api/config loads.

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
  profilePhoto: "",
  deviceId: getOrCreateDeviceId(),
  deviceName: detectDeviceName(),
  defaultBookie: localDraft.defaultBookie,
  legs: localDraft.legs,
  stakeTzs: localDraft.stakeTzs,
  publicSlips: [],
  publicSlipsLoading: true,
  lastSyncAt: 0,
  appVersion: "goldenodds-web-v27",
  loggingOut: false,
  archiveExpanded: false,
  historyTab: "all",
  historyStatusFilter: "all",
  historySearch: "",
  expandedHistoryIds: [],
  adminSlipsList: loadLocalAdminSlips(),
  adminUsersList: [],
  notifyAdminTipEnabled: localStorage.getItem("go_notify_admin_tip") === "1",
  followedMatchIds: (() => {
    try { return JSON.parse(localStorage.getItem("go_followed_matches") || "[]"); } catch { return []; }
  })(),
  tipsters: [],
  leaderboard: [],
  leaderboardPeriod: "all",
  leaderboardFilter: "all",
  leaderboardSource: "loading",
  leaderboardLoading: true,
  leaderboardSlowLoading: false,
  leaderboardError: "",
  notifications: [],
  userNotifications: [],
  communityPosts: [],
  debugSyncResult: null,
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
  liveSource: "",
  homeLiveTab: "live",
  homeLeagueFilter: "All",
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
  useLocalAuth: USE_LOCAL_AUTH,
  showUsernameLogin: false,
  authLoading: false,
  authMethodActive: "",
  phoneInput: "",
  otpSent: false,
  otpPhoneE164: "",
  otpDigits: ["", "", "", "", "", ""],
  otpResendSeconds: 0,
  authError: "",
  authNotice: "",
  activeStatsMatch: null,
  activeMatchStats: null,
  activeMatchStatsLoading: false,
  matchDetailTab: "stats",
  matchChatMatchId: "",
  matchChatMessages: [],
  polls: [],
  adminPollDraft: "",
  battles: [],
  activeBattleId: "",
  activeBattleSlips: [],
  battleChatMessages: [],
  battleTab: "ranking",
  showCreateBattleForm: false,
  battleDraft: { name: "", endsAt: "" },
  battleSlipDraft: { title: "", totalOdds: "" },
  homeSlipTab: "both",
  onlineProfiles: [],
  profilesError: "",
  showAllMembers: false,
  archiveFilter: "all",
  dailySlipsLoaded: false,
  dailyAdminSlip: null,
  dailySlipsList: loadLocalDailySlips(),
  aiSlip: null,
  aiHistorySlips: loadLocalAiSlips(),
  adminRequests: [],
  adminRequestSent: false,
  composeTitle: "",
  composeCodeSb: "",
  composeIsSotd: false,
  composePasteRaw: "",
  composePasteBookie: "SportyBet TZ",
  composeExtractedCode: "",
  composeExtractedBookie: "",
  composeLoadedSlip: null,
  composeLoading: false,
  composeError: "",
  wonSlips: [],
  wonSlipsLoading: true,
  showShareWonForm: false,
  wonSlipUploading: false,
  wonSlipDraft: {
    bookmaker: "SportyBet",
    stake: "",
    wonAmount: "",
    matches: "",
    caption: "",
    imageBase64: ""
  },
  openCommentsMap: {},
  zoomWonSlip: null,
  systemMetrics: null,
  modal: null,
  deferredPrompt: null,
  readNotifsAt: Number(localStorage.getItem("go_notif_read_at") || 0)
};

let userUnsubs = [];
let adminRequestsUnsub = null;
let adminUsersUnsub = null;
let matchChatUnsub = null;
let battleSlipsUnsub = null;
let battleChatUnsub = null;
let ownDeviceSeen = false;
let localAccaUpdatedAt = 0;
let stakeSyncTimer = null;
let liveRefreshTimer = null;
let lastListenerErrorToastAt = 0;
let swWaitingReg = null;
let swReloading = false;
let isSigningOut = false;

function resetSignedOutState() {
  clearOtpTimer();
  resetRecaptcha();
  otpConfirmationResult = null;
  onlineNotifSentForUid = "";
  saveLocalSession(null);
  state.user = null;
  state.profile = null;
  state.profilePhoto = "";
  state.mySlips = [];
  state.savedAccas = [];
  state.savedSlips = [];
  state.favourites = [];
  state.followedTipsters = [];
  state.convertedCodes = [];
  state.history = [];
  state.devices = [];
  state.userNotifications = [];
  state.likedSlipIds = new Set();
  state.activeBattleId = "";
  state.battleSlips = [];
  state.battleChat = [];
  state.otpSent = false;
  state.otpDigits = ["", "", "", "", "", ""];
  state.authError = "";
  state.authNotice = "";
  state.authLoading = false;
  state.authMethodActive = "";
  state.adminRequests = [];
  state.adminUsersList = [];
  state.adminRequestSent = false;
  if (state.modal === "match-stats") detachMatchChatListener();
  state.modal = null;
  clearUserListeners();
  if (state.route === "/admin" || state.route === "/admin/system" || state.route === "/compose") {
    state.route = "/account";
    try { history.replaceState(null, "", "/account"); } catch {}
    updateSeoForRoute("/account", null);
  }
}

// ---------- Route Metadata & History API Router ----------
const ROUTE_META = {
  "/": ["GOLDENODDS — Read the Game. Beat the Odds.", "Daily football slips, live scores, tipster rankings, My Acca, Paste Slip viewer, and booking code converter."],
  "/live": ["Live Stats — GOLDENODDS", "Today's live football scores across Tanzania, Premier League, La Liga, Serie A, Bundesliga, Champions League, and Africa."],
  "/paste-slip": ["Paste Slip / Weka Code — GOLDENODDS", "Paste any booking link or code across SportyBet TZ, 1xBet TZ, Melbet, BetWinner, MSport, and Betway to inspect legs and convert."],
  "/converter": ["Slip Code Converter — GOLDENODDS", "Convert booking codes cleanly between SportyBet TZ, 1xBet TZ, Melbet, BetWinner, MSport, and Betway."],
  "/ranks": ["Tipsters & Ranks — GOLDENODDS", "Ranked football tipsters, Golden AI, and Challengers ordered by verified points."],
  "/tipsters": ["Tipsters & Ranks — GOLDENODDS", "Ranked football tipsters, Golden AI, and Challengers ordered by verified points."],
  "/community": ["Community Won Slips — GOLDENODDS", "Share and verify real winning betting slips from SportyBet, BetPawa, 1xBet, Melbet, and more."],
  "/won-slips": ["Community Won Slips — GOLDENODDS", "Share and verify real winning betting slips from SportyBet, BetPawa, 1xBet, Melbet, and more."],
  "/battles": ["Tipster Battles — GOLDENODDS", "Create or join 5-slip tipster battles with live ranking, invite links, and battle chat."],
  "/my-slips": ["My Slips — GOLDENODDS", "Your published slips, saved accas, saved pasted slips, favourites, followed tipsters, and history synced with Android."],
  "/compose": ["Compose Slip — GOLDENODDS", "Publish a new football slip live to both Android and Web feeds."],
  "/account": ["One Account — GOLDENODDS", "Sign in with Google, Phone OTP, or Username to sync your profile, slips, and leaderboard rank."],
  "/admin": ["Admin Panel — GOLDENODDS", "Manage Admin Slip of the Day, Golden AI Slip, admins, polls, and system status."],
  "/admin/system": ["Admin Panel — GOLDENODDS", "Manage Admin Slip of the Day, Golden AI Slip, admins, polls, and system status."],
  "/history": ["Tips History — GOLDENODDS", "Browse every Admin and Golden AI betting tip by date, status, or team name — synced live from Firestore."]
};

function parseRoute(pathname) {
  const clean = (pathname || "/").replace(/\/+$/, "") || "/";
  const slipMatch = clean.match(/^\/slip\/([^/]+)\/([^/]+)$/i);
  if (slipMatch) {
    return {
      route: "/paste-slip",
      battleId: "",
      slipParams: {
        bookieKey: decodeURIComponent(slipMatch[1]),
        code: decodeURIComponent(slipMatch[2]).toUpperCase()
      }
    };
  }
  const battleMatch = clean.match(/^\/battles?\/([^/]+)$/i);
  if (battleMatch) {
    return {
      route: "/battles",
      battleId: safeId(decodeURIComponent(battleMatch[1])),
      slipParams: null
    };
  }
  if (clean === "/tipsters" || clean === "/rank") return { route: "/ranks", battleId: "", slipParams: null };
  if (clean === "/won-slips") return { route: "/community", battleId: "", slipParams: null };
  if (clean === "/tips-history") return { route: "/history", battleId: "", slipParams: null };
  if (clean === "/login") return { route: state.user ? "/" : "/account", battleId: "", slipParams: null };
  if (ROUTE_META[clean]) return { route: clean, battleId: "", slipParams: null };
  return { route: "/", battleId: "", slipParams: null };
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
  state.activeBattleId = parsed.battleId || "";
  state.modal = null;
  detachMatchChatListener();
  if (parsed.route === "/battles" && parsed.battleId) {
    attachBattleListeners(parsed.battleId);
  } else {
    detachBattleListeners();
  }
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
  if (parsed.route === "/ranks" || parsed.route === "/account") {
    fetchGlobalLeaderboard();
  }
  if (parsed.route === "/admin" || parsed.route === "/admin/system") {
    refreshSystemMetrics();
    syncAdminRequestsListener();
  }
}

window.addEventListener("popstate", () => {
  const parsed = parseRoute(location.pathname);
  state.route = parsed.route;
  state.slipRouteParams = parsed.slipParams;
  state.activeBattleId = parsed.battleId || "";
  if (parsed.route === "/battles" && parsed.battleId) {
    attachBattleListeners(parsed.battleId);
  } else {
    detachBattleListeners();
  }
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
  if (showMsg && (state.route === "/live" || state.route === "/")) render();
  const isAdminWriter = Boolean(
    db &&
    fbAuth?.currentUser &&
    state.user &&
    !state.user.isLocal &&
    state.user.emailVerified &&
    ADMIN_EMAILS.has(String(state.user.email || "").toLowerCase())
  );
  const res = await getLiveScores({
    dayOffset: state.liveDayOffset,
    force: showMsg,
    firestore: db ? { db, doc, getDoc, setDoc, canWrite: isAdminWriter } : null
  });
  state.liveApiMatches = res.matches || [];
  state.liveUpdatedAt = res.updatedAt || Date.now();
  state.liveOffline = Boolean(res.isOffline);
  state.liveSource = res.source || "";
  state.liveLoading = false;
  const slipChanged = rebuildLiveMatches();
  await ensureAndSettleGoldenAiSlip();
  // Only re-render if user is viewing Live/Home, explicitly hit Refresh, or active slip live score changed
  if (showMsg || state.route === "/live" || state.route === "/" || slipChanged) {
    render();
  }
  if (!res.ok) {
    showToast(res.error || "Live scores unavailable, showing fixtures");
  } else if (showMsg) {
    showToast(`Updated ${state.liveMatches.length} matches.`);
  }
}

function upsertAiSlipInHistory(aiSlip) {
  if (!aiSlip || !aiSlip.date) return;
  const others = (Array.isArray(state.aiHistorySlips) ? state.aiHistorySlips : []).filter((s) => s.date !== aiSlip.date);
  state.aiHistorySlips = saveLocalAiSlips([aiSlip, ...others]);
  if (aiSlip.date === currentAiSlipDateKey()) {
    state.aiSlip = aiSlip;
  }
}

function isCurrentUserAdmin() {
  if (!state.user || state.user.isLocal) return false;
  const email = String(state.user.email || fbAuth?.currentUser?.email || "").toLowerCase();
  return Boolean(
    state.profile?.isAdmin === true ||
    state.profile?.role === "admin" ||
    (state.user.emailVerified && ADMIN_EMAILS.has(email))
  );
}

function getLatestPreviousAiSlip(dateKey) {
  const candidates = [
    ...(Array.isArray(state.dailySlipsList) ? state.dailySlipsList.filter((s) => s.type === "ai") : []),
    ...(Array.isArray(state.aiHistorySlips) ? state.aiHistorySlips : [])
  ]
    .filter((s) => s && s.date && s.date < dateKey && ((Array.isArray(s.legs) && s.legs.length > 0) || (Array.isArray(s.matches) && s.matches.length > 0)))
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  return candidates[0] ? { ...candidates[0], isYesterday: true } : null;
}

function normalizeDailyAiPayload(raw, dateKey) {
  const legs = Array.isArray(raw.legs) && raw.legs.length > 0
    ? raw.legs
    : (Array.isArray(raw.matches) ? raw.matches.map((m) => ({
        match: m.match || `${m.home || m.homeName || "Home"} vs ${m.away || m.awayName || "Away"}`,
        home: m.home || m.homeName || "",
        away: m.away || m.awayName || "",
        league: m.league || m.leagueName || "Football",
        pick: m.pick || "Over 1.5 Goals",
        odd: Number(m.odd || m.odds || 1.45),
        odds: Number(m.odds || m.odd || 1.45),
        confidence: Number(m.confidence || 72),
        reason: m.reason || "Strong form & odds value",
        status: m.status || "pending"
      })) : []);
  const totalOdds = Math.max(1.01, Math.min(99999, Number(raw.totalOdds) || legs.reduce((a, l) => a * (Number(l.odd || l.odds) || 1), 1)));
  return {
    ...raw,
    type: "ai",
    date: dateKey,
    legs,
    matches: Array.isArray(raw.matches) && raw.matches.length > 0 ? raw.matches : legs,
    totalOdds: Number(totalOdds.toFixed(2)),
    confidence: Number(raw.confidence) || 74,
    status: raw.status || "pending",
    isYesterday: false
  };
}

async function ensureAndSettleGoldenAiSlip(forceRegenerate = false) {
  const dateKey = currentAiSlipDateKey();
  const canWriteCloud = Boolean(db && fbAuth?.currentUser);
  let fromDaily = (state.dailySlipsList || []).find((s) => s.id === dateKey || (s.type === "ai" && s.date === dateKey));
  let fromHistory = (state.aiHistorySlips || []).find((s) => s.date === dateKey);

  // Critical anti-overwrite guard: check Firestore directly before generating a new AI slip for today!
  let cloudCheckFailed = false;
  if (!forceRegenerate && !fromDaily && db) {
    try {
      const [dSnap, aSnap] = await Promise.all([
        getDoc(doc(db, "dailySlips", dateKey)),
        getDoc(doc(db, "aiSlips", dateKey))
      ]);
      if (dSnap.exists()) {
        fromDaily = { id: dSnap.id, ...dSnap.data({ serverTimestamps: "estimate" }) };
      } else if (aSnap.exists()) {
        fromHistory = { date: aSnap.id, ...aSnap.data({ serverTimestamps: "estimate" }) };
      }
    } catch {
      cloudCheckFailed = true;
    }
  }

  const existingToday = fromDaily || fromHistory || (state.aiSlip && state.aiSlip.date === dateKey && !state.aiSlip.isYesterday ? state.aiSlip : null);
  let active = existingToday ? normalizeDailyAiPayload(existingToday, dateKey) : null;

  if (active && !forceRegenerate) {
    state.aiSlip = active;
    upsertAiSlipInHistory(active);
  } else if ((!active && !cloudCheckFailed || forceRegenerate) && state.liveMatches.length > 0) {
    // Only auto-generate when today's slip truly doesn't exist in cloud/cache, or admin clicked Regenerate
    const picked = pickDailyGoldenAiSlip(state.liveMatches, dateKey);
    if (picked) {
      active = normalizeDailyAiPayload(picked, dateKey);
      upsertAiSlipInHistory(active);
      state.dailySlipsList = saveLocalDailySlips([
        { id: dateKey, ...active },
        ...(state.dailySlipsList || []).filter((d) => d.id !== dateKey)
      ]);
      if (canWriteCloud) {
        const cloudDoc = {
          ...active,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };
        try {
          await setDoc(doc(db, "dailySlips", dateKey), cloudDoc, { merge: true });
          console.log("Firestore write success: dailySlips/" + dateKey);
        } catch (error) {
          console.error("Firestore write failed (dailySlips ai): " + (error?.message || error));
        }
        try {
          await setDoc(doc(db, "aiSlips", dateKey), active, { merge: true });
          console.log("Firestore write success: aiSlips/" + dateKey);
        } catch (error) {
          console.error("Firestore write failed (aiSlips): " + (error?.message || error));
        }
      }
      if (state.route === "/") render();
    }
  }
  if (!active) {
    const fallbackPrev = getLatestPreviousAiSlip(dateKey);
    if (fallbackPrev) {
      state.aiSlip = fallbackPrev;
      if (state.route === "/") render();
    }
    return false;
  }
  if (canWriteCloud) {
    try {
      const notifFlag = `go_ai_notif_${dateKey}`;
      if (!localStorage.getItem(notifFlag)) {
        localStorage.setItem(notifFlag, "1");
        sendNotification(
          fbAuth.currentUser.uid,
          "Golden AI Slip is ready",
          `${(active.legs || active.matches || []).length} safe picks today · ${fmtOdds(active.totalOdds)}x`,
          "aiSlip"
        );
      }
    } catch {}
  }

  // Ensure Golden AI bot entry exists in global leaderboard so it competes visibly with users
  if (canWriteCloud && !(state.leaderboard || []).some(isAiLeaderboardEntry)) {
    try {
      const aiRef = doc(db, "leaderboard", GOLDEN_AI_UID);
      const aiSnap = await getDoc(aiRef);
      if (!aiSnap.exists()) {
        await setDoc(aiRef, {
          uid: GOLDEN_AI_UID,
          username: GOLDEN_AI_NAME,
          photoURL: GOLDEN_AI_AVATAR,
          points: 0,
          wins: 0,
          slips: 0,
          isOnline: true,
          lastActive: serverTimestamp(),
          date: new Date().toISOString()
        }, { merge: true });
        console.log("Firestore write success: leaderboard/" + GOLDEN_AI_UID);
      }
    } catch (error) {
      console.error("Firestore AI seed failed: " + (error?.message || error));
    }
  }

  if (active.status === "pending" && state.liveMatches.length > 0) {
    const settled = settleGoldenAiSlip(active, state.liveMatches);
    if (settled.changed && settled.slip) {
      active = normalizeDailyAiPayload(settled.slip, dateKey);
      upsertAiSlipInHistory(active);
      if (canWriteCloud) {
        try {
          await setDoc(doc(db, "dailySlips", dateKey), { ...active, updatedAt: serverTimestamp() }, { merge: true });
          await setDoc(doc(db, "aiSlips", dateKey), active, { merge: true });
          console.log("Firestore write success (settle): dailySlips & aiSlips/" + dateKey);
        } catch (error) {
          console.error("Firestore write failed (ai settle): " + (error?.message || error));
        }
      }
      if (settled.becameSettled && canWriteCloud) {
        try {
          const aiRef = doc(db, "leaderboard", GOLDEN_AI_UID);
          await runTransaction(db, async (tx) => {
            const snap = await tx.get(aiRef);
            const ex = snap.exists() ? snap.data() || {} : {};
            const nextPts = Math.max(0, Math.round((Number(ex.points) || 0) + (Number(settled.pointsDelta) || 0)));
            const nextWeekly = Math.max(0, Math.round((Number(ex.weeklyPoints ?? ex.points) || 0) + (Number(settled.pointsDelta) || 0)));
            const nextMonthly = Math.max(0, Math.round((Number(ex.monthlyPoints ?? ex.points) || 0) + (Number(settled.pointsDelta) || 0)));
            const nextWins = Math.round((Number(ex.totalWins ?? ex.wins) || 0) + (settled.slip.status === "won" ? 1 : 0));
            const nextLosses = Math.round((Number(ex.losses) || 0) + (settled.slip.status === "lost" ? 1 : 0));
            const nextSlips = Math.max(nextWins + nextLosses, Math.round((Number(ex.totalSlips ?? ex.slips) || 0) + 1));
            const winRate = computeEntryWinRate(nextWins, nextLosses, nextSlips, null);
            tx.set(aiRef, {
              uid: GOLDEN_AI_UID,
              username: GOLDEN_AI_NAME,
              name: GOLDEN_AI_NAME,
              photoURL: GOLDEN_AI_AVATAR,
              avatar: GOLDEN_AI_AVATAR,
              points: nextPts,
              weeklyPoints: nextWeekly,
              monthlyPoints: nextMonthly,
              wins: nextWins,
              totalWins: nextWins,
              losses: nextLosses,
              slips: nextSlips,
              totalSlips: nextSlips,
              winRate,
              isOnline: true,
              lastActive: serverTimestamp(),
              date: new Date().toISOString()
            }, { merge: true });
          });
          console.log("Firestore write success (AI settle tx): leaderboard/" + GOLDEN_AI_UID);
        } catch (error) {
          console.error("Firestore AI settle failed: " + (error?.message || error));
        }
      }
    }
  } else {
    state.aiSlip = active;
  }
  return true;
}

// ---------- Firestore Sync Helpers ----------
function detachAdminRequestsListener() {
  if (adminRequestsUnsub) {
    try { adminRequestsUnsub(); } catch {}
    adminRequestsUnsub = null;
  }
  if (adminUsersUnsub) {
    try { adminUsersUnsub(); } catch {}
    adminUsersUnsub = null;
  }
}

function syncAdminRequestsListener() {
  if (!db || !isCurrentUserAdmin()) {
    detachAdminRequestsListener();
    state.adminRequests = [];
    state.adminUsersList = [];
    return;
  }
  if (!adminRequestsUnsub) {
    adminRequestsUnsub = onSnapshot(
      collection(db, "adminRequests"),
      (snap) => {
        state.adminRequests = snap.docs
          .map((d) => ({ id: d.id, uid: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        if (state.route === "/admin" || state.route === "/admin/system") render();
      },
      (error) => {
        console.error("Firestore adminRequests listener failed: " + (error?.message || error));
      }
    );
  }
  // Admin also listens to /users so Android-registered members appear even before they open Web
  if (!adminUsersUnsub) {
    adminUsersUnsub = onSnapshot(
      collection(db, "users"),
      (snap) => {
        state.adminUsersList = snap.docs.map((d) => ({
          id: d.id,
          uid: d.id,
          ...d.data({ serverTimestamps: "estimate" })
        }));
        console.log("ADMIN USERS SYNCED:", state.adminUsersList.length);
        if (state.route === "/" || state.route === "/ranks" || state.route === "/account" || state.route === "/admin" || state.route === "/admin/system") render();
        else renderRightPanel();
      },
      (error) => {
        console.warn("adminUsers listener skipped:", error?.message || error);
      }
    );
  }
}

function clearUserListeners() {
  userUnsubs.forEach((fn) => {
    try { fn(); } catch {}
  });
  userUnsubs = [];
  detachAdminRequestsListener();
  ownDeviceSeen = false;
}

async function ensureUserProfile(user) {
  if (!db) return;
  const ref = doc(db, "users", user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const isFounder = user.emailVerified && ADMIN_EMAILS.has(String(user.email || "").toLowerCase());
      await setDoc(ref, {
        userId: user.uid,
        name: deriveAuthUsername(user) || "GOLDENODDS Member",
        email: user.email || "",
        phone: user.phoneNumber || "",
        role: isFounder ? "founder" : "user",
        defaultBookie: state.defaultBookie || DEFAULT_BOOKIE,
        is18: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    console.warn("ensureUserProfile skipped:", error?.message || error);
  }
}

async function registerThisDevice(user) {
  if (!db) return;
  try {
    await setDoc(
      doc(db, "users", user.uid, "devices", state.deviceId),
      {
        userId: user.uid,
        deviceId: state.deviceId,
        deviceName: String(state.deviceName || "Web Browser").slice(0, 80),
        platform: /iPhone|iPad|iPod/i.test(navigator.userAgent || "") ? "ios" : "web",
        revoked: false,
        lastActiveAt: serverTimestamp()
      },
      { merge: true }
    );
  } catch (error) {
    console.warn("registerThisDevice skipped:", error?.message || error);
  }
}

async function logHistory(type, title, meta = "") {
  if (!state.user) return;
  if (state.user.isLocal) {
    state.history = [{ type, title, meta, createdAt: Date.now() }, ...(state.history || [])].slice(0, 50);
    saveLocalUserData(state.user.uid);
    return;
  }
  if (!db) return;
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
  if (!state.user || state.user.isLocal || !db) return;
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
  if (!db) return;

  // Profile (merge user record with public profile admin flags if already loaded)
  userUnsubs.push(
    onSnapshot(doc(db, "users", user.uid), (snap) => {
      if (!snap.exists()) return;
      const pubSelf = (state.onlineProfiles || []).find((p) => (p.uid || p.id) === user.uid);
      const next = { ...snap.data() };
      if (pubSelf?.isAdmin === true || pubSelf?.role === "admin") {
        next.isAdmin = true;
        next.role = "admin";
      }
      state.profile = next;
      if (state.profile?.defaultBookie) {
        state.defaultBookie = state.profile.defaultBookie;
        saveLocalAcca();
      }
      syncAdminRequestsListener();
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
        return;
      }
      render();
    }, () => {})
  );

  // Cloud-saved Accas (collection 'accas', owner-scoped — survives refresh & cross-device)
  userUnsubs.push(
    onSnapshot(query(collection(db, "accas"), where("uid", "==", user.uid)), (snap) => {
      state.savedAccas = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || Number(b.createdAtMs) || 0) - (a.createdAt?.toMillis?.() || Number(a.createdAtMs) || 0));
      render();
    }, (error) => {
      console.error("Firestore accas listener failed: " + (error?.message || error));
    })
  );

  // Per-user in-app notifications inbox (notifications/{uid}/items)
  userUnsubs.push(
    onSnapshot(
      query(collection(db, "notifications", user.uid, "items"), orderBy("createdAt", "desc"), limit(40)),
      (snap) => {
        state.userNotifications = snap.docs.map((d) => ({ id: d.id, inbox: true, ...d.data() }));
        updateHeaderAndNav();
        if (state.modal === "notifications") renderModal();
      },
      (error) => {
        console.error("Firestore notifications listener failed: " + (error?.message || error));
      }
    )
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
function scrollChatToBottom(elId) {
  requestAnimationFrame(() => {
    const node = document.getElementById(elId);
    if (node) node.scrollTop = node.scrollHeight;
  });
}

function detachMatchChatListener() {
  if (matchChatUnsub) {
    try { matchChatUnsub(); } catch {}
    matchChatUnsub = null;
  }
}

function attachMatchChatListener(matchId) {
  detachMatchChatListener();
  if (!db || !matchId) return;
  const cleanId = safeId(matchId);
  matchChatUnsub = onSnapshot(
    query(collection(db, "matchChats", cleanId, "messages"), orderBy("createdAt", "asc"), limit(100)),
    (snap) => {
      state.matchChatMessages = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (state.modal === "match-stats") {
        renderModal();
        if (state.matchDetailTab === "chat") scrollChatToBottom("match-chat-scroll");
      }
    },
    (error) => {
      console.error("Match chat listener failed: " + (error?.message || error));
    }
  );
}

function detachBattleListeners() {
  if (battleSlipsUnsub) {
    try { battleSlipsUnsub(); } catch {}
    battleSlipsUnsub = null;
  }
  if (battleChatUnsub) {
    try { battleChatUnsub(); } catch {}
    battleChatUnsub = null;
  }
  state.activeBattleSlips = [];
  state.battleChatMessages = [];
}

function attachBattleListeners(battleId) {
  detachBattleListeners();
  if (!db || !battleId) return;
  const cleanId = safeId(battleId);
  battleSlipsUnsub = onSnapshot(
    query(collection(db, "battles", cleanId, "slips"), orderBy("createdAt", "desc"), limit(100)),
    (snap) => {
      state.activeBattleSlips = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (state.route === "/battles" && state.activeBattleId === cleanId) render();
    },
    (error) => {
      console.error("Battle slips listener failed: " + (error?.message || error));
    }
  );
  battleChatUnsub = onSnapshot(
    query(collection(db, "battleChats", cleanId, "messages"), orderBy("createdAt", "asc"), limit(100)),
    (snap) => {
      state.battleChatMessages = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (state.route === "/battles" && state.activeBattleId === cleanId && state.battleTab === "chat") {
        render();
        scrollChatToBottom("battle-chat-scroll");
      }
    },
    (error) => {
      console.error("Battle chat listener failed: " + (error?.message || error));
    }
  );
}

function getUnifiedTipsHistory() {
  return mergeAllTipsHistory({
    dailySlipsList: state.dailySlipsList,
    aiHistorySlips: state.aiHistorySlips,
    adminSlipsList: state.adminSlipsList,
    publicSlips: state.publicSlips
  });
}

function getPendingPastDailySlips() {
  const todayKey = currentAiSlipDateKey();
  return getUnifiedTipsHistory().filter(
    (s) => s && s.status === "pending" && s._date && s._date < todayKey
  );
}

/**
 * Checks for yesterday/older PENDING slips after 06:00 EAT and sends a reminder to Admin.
 * Never auto-marks unverified slips as LOST without Admin confirmation.
 */
function checkPendingPastSlipsForAdminReminder() {
  if (!isCurrentUserAdmin()) return;
  const pendingPast = getPendingPastDailySlips();
  if (pendingPast.length === 0) return;
  if (!isPastSixAmEat()) return;

  const yestKey = yesterdayAiSlipDateKey();
  const yestPending = pendingPast.filter((s) => s._date === yestKey);
  const dateLabel = yestPending.length > 0 ? yestKey : pendingPast[0]._date;
  const count = yestPending.length > 0 ? yestPending.length : pendingPast.length;
  const todayKey = currentAiSlipDateKey();
  const reminderKey = `go_admin_settle_remind_${todayKey}_${dateLabel}`;

  try {
    if (localStorage.getItem(reminderKey)) return;
    localStorage.setItem(reminderKey, "1");
  } catch {}

  const title = `Settle ${dateLabel} slips`;
  const body = `${count} slip${count === 1 ? "" : "s"} from ${dateLabel} still PENDING — tap Settle Now to update records.`;

  if (db && fbAuth?.currentUser) {
    sendNotification(fbAuth.currentUser.uid, title, body, "settleReminder");
  }
  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    try {
      new Notification(title, { body, icon: "/icons/icon-192.png", tag: reminderKey });
    } catch {}
  }
}

function autoSettlePastDailySlips() {
  // Never auto-mark unverified slips as LOST; remind Admin at 06:00 EAT and keep PENDING until Admin settles.
  checkPendingPastSlipsForAdminReminder();
}

function statusScoreTuple(st, { isSureBet = false, profitTzs = 0 } = {}) {
  const s = String(st || "pending").toLowerCase();
  if (s === "won") {
    const basePts = isSureBet ? 150 : 100;
    const profitBonus = profitTzs > 0 ? Math.min(2000, Math.round(profitTzs / 100)) : 0;
    return { pts: basePts + profitBonus, wins: 1, losses: 0, settled: 1, profit: Math.max(0, Math.round(profitTzs)) };
  }
  if (s === "lost") return { pts: 10, wins: 0, losses: 1, settled: 1, profit: 0 };
  return { pts: 0, wins: 0, losses: 0, settled: 0, profit: 0 };
}

async function settleSlip(slipId, result, slipMeta = null) {
  if (!isCurrentUserAdmin()) {
    showToast("Admin access required.");
    return false;
  }
  const cleanStatus = ["won", "lost", "void", "pending"].includes(String(result || "").toLowerCase())
    ? String(result).toLowerCase()
    : "pending";
  const allHistory = getUnifiedTipsHistory();
  const matched = slipMeta || allHistory.find((s) => s.id === slipId || s.slipId === slipId || s._date === slipId) || null;
  const kind = matched?._kind
    || (matched?.type === "admin" || String(slipId || "").endsWith("_admin") ? "admin" : "ai");
  const dateKey = extractSlipDateKey(matched || { id: slipId }) || currentAiSlipDateKey();
  const docId = kind === "admin" ? `${dateKey}_admin` : dateKey;
  const legs = Array.isArray(matched?.legs) && matched.legs.length > 0
    ? matched.legs
    : (Array.isArray(matched?.matches) ? matched.matches : []);
  const totalOdds = Math.max(1.01, Number(matched?.totalOdds) || 1.5);
  const prevStatus = String(matched?.status || "pending").toLowerCase();
  const isSureBet = Boolean(matched?.isSureBet || matched?.isSlipOfDay || Number(matched?.confidence) >= 80);
  const stakeNum = Math.max(0, Number(matched?.stakeTzs) || 0);
  const estProfitTzs = stakeNum > 0 ? Math.round(stakeNum * Math.max(0, totalOdds - 1)) : 0;
  const prevT = statusScoreTuple(prevStatus, { isSureBet, profitTzs: estProfitTzs });
  const nextT = statusScoreTuple(cleanStatus, { isSureBet, profitTzs: estProfitTzs });
  const ptsDelta = nextT.pts - prevT.pts;
  const winsDelta = nextT.wins - prevT.wins;
  const lossesDelta = nextT.losses - prevT.losses;
  const slipsDelta = nextT.settled - prevT.settled;
  const profitDelta = nextT.profit - prevT.profit;

  const updatedLegs = legs.map((l) => ({
    ...l,
    result: cleanStatus === "pending" ? "pending" : cleanStatus
  }));
  const isoNow = new Date().toISOString();
  const patchLocal = {
    ...(matched || {}),
    id: docId,
    _kind: kind,
    _date: dateKey,
    type: kind,
    date: dateKey,
    legs: updatedLegs,
    ...(kind === "ai" ? { matches: updatedLegs, confidence: Number(matched?.confidence) || 74 } : {}),
    totalOdds,
    status: cleanStatus,
    settledAt: cleanStatus === "pending" ? "" : isoNow
  };

  // Optimistic local state update for instant UI feedback
  state.dailySlipsList = saveLocalDailySlips([
    patchLocal,
    ...(state.dailySlipsList || []).filter((d) => d.id !== docId && !(d.type === kind && d.date === dateKey))
  ]);
  if (kind === "ai") {
    upsertAiSlipInHistory(patchLocal);
    if (state.aiSlip && (state.aiSlip.date === dateKey || state.aiSlip.id === docId)) {
      state.aiSlip = { ...state.aiSlip, ...patchLocal };
    }
  } else {
    state.adminSlipsList = [
      patchLocal,
      ...(state.adminSlipsList || []).filter((d) => d.id !== docId && d.date !== dateKey)
    ];
    if (state.dailyAdminSlip && (state.dailyAdminSlip.date === dateKey || state.dailyAdminSlip.id === docId)) {
      state.dailyAdminSlip = { ...state.dailyAdminSlip, ...patchLocal };
    }
  }
  const linkedSlipId = String(matched?.slipId || (slipId && !String(slipId).match(/^\d{4}-\d{2}-\d{2}/) ? slipId : "") || "").trim();
  const publicMatchIds = new Set(
    (state.publicSlips || [])
      .filter((p) => {
        if (!p) return false;
        if (linkedSlipId && p.id === linkedSlipId) return true;
        const pDate = extractSlipDateKey(p);
        if (kind === "ai" && p.isAi === true && pDate === dateKey) return true;
        if (kind === "admin" && p.isSlipOfDay === true && !p.isAi && pDate === dateKey) return true;
        return false;
      })
      .map((p) => p.id)
  );
  if (linkedSlipId) publicMatchIds.add(linkedSlipId);
  if (publicMatchIds.size > 0) {
    state.publicSlips = (state.publicSlips || []).map((p) =>
      publicMatchIds.has(p.id) ? { ...p, status: cleanStatus.toUpperCase(), settledAt: isoNow } : p
    );
  }
  render();

  if (!db || !fbAuth?.currentUser) {
    showToast(`Marked ${kind === "admin" ? "Admin" : "Golden AI"} slip (${dateKey}) as ${cleanStatus.toUpperCase()} (local)`);
    return true;
  }

  try {
    const cloudDaily = {
      type: kind,
      date: dateKey,
      title: matched?.title || (kind === "ai" ? "GOLDEN AI TIP OF THE DAY" : "Admin Tip of the Day"),
      tipsterName: matched?.tipsterName || (kind === "ai" ? GOLDEN_AI_NAME : (state.profile?.username || "Admin")),
      uid: matched?.uid || (kind === "ai" ? GOLDEN_AI_UID : fbAuth.currentUser.uid),
      legs: updatedLegs.length > 0 ? updatedLegs : [{ match: "Daily Tip", pick: "Tip", odd: totalOdds, result: cleanStatus }],
      ...(kind === "ai" ? { matches: updatedLegs.length > 0 ? updatedLegs : [{ match: "Daily Tip", pick: "Tip", odd: totalOdds, result: cleanStatus }], confidence: Number(matched?.confidence) || 74 } : {}),
      ...(matched?.bookingCode ? { bookingCode: matched.bookingCode } : {}),
      totalOdds,
      status: cleanStatus,
      settledAt: cleanStatus === "pending" ? null : serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    const writes = [setDoc(doc(db, "dailySlips", docId), cloudDaily, { merge: true })];
    if (kind === "ai") {
      writes.push(
        setDoc(doc(db, "aiSlips", dateKey), {
          date: dateKey,
          matches: cloudDaily.matches,
          totalOdds,
          confidence: cloudDaily.confidence,
          status: cleanStatus,
          settledAt: cleanStatus === "pending" ? null : serverTimestamp()
        }, { merge: true })
      );
    } else {
      writes.push(
        setDoc(doc(db, "adminSlips", dateKey), {
          date: dateKey,
          type: "admin",
          title: cloudDaily.title,
          tipsterName: cloudDaily.tipsterName,
          uid: cloudDaily.uid,
          legs: cloudDaily.legs,
          totalOdds,
          status: cleanStatus,
          ...(cloudDaily.bookingCode ? { bookingCode: cloudDaily.bookingCode } : {}),
          settledAt: cleanStatus === "pending" ? null : serverTimestamp(),
          updatedAt: serverTimestamp()
        }, { merge: true })
      );
    }

    for (const pId of publicMatchIds) {
      writes.push(
        setDoc(doc(db, "slips", pId), {
          status: cleanStatus.toUpperCase(),
          settledAt: cleanStatus === "pending" ? null : serverTimestamp(),
          updatedAt: serverTimestamp()
        }, { merge: true }).catch((err) => {
          console.warn("slips/" + pId + " settle skipped:", err?.message || err);
        })
      );
    }

    await Promise.all(writes);

    // Update leaderboard points/wins/losses/profit cleanly without resetting existing points
    if (ptsDelta !== 0 || winsDelta !== 0 || lossesDelta !== 0) {
      const targetUid = kind === "ai" ? GOLDEN_AI_UID : (matched?.uid || matched?.userId || fbAuth.currentUser.uid);
      const targetName = kind === "ai" ? GOLDEN_AI_NAME : (matched?.tipsterName || state.profile?.username || "Admin");
      const targetPhoto = kind === "ai" ? GOLDEN_AI_AVATAR : cleanPhotoUrl(matched?.photoURL || state.profile?.photoURL || fbAuth.currentUser.photoURL || "");
      const lbRef = doc(db, "leaderboard", targetUid);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(lbRef);
        const ex = snap.exists() ? snap.data() || {} : {};
        const nextPts = Math.max(0, Math.round((Number(ex.points) || 0) + ptsDelta));
        const nextWeekly = Math.max(0, Math.round((Number(ex.weeklyPoints ?? ex.points) || 0) + ptsDelta));
        const nextMonthly = Math.max(0, Math.round((Number(ex.monthlyPoints ?? ex.points) || 0) + ptsDelta));
        const nextWins = Math.max(0, Math.round((Number(ex.totalWins ?? ex.wins) || 0) + winsDelta));
        const nextLosses = Math.max(0, Math.round((Number(ex.losses) || 0) + lossesDelta));
        const nextSlips = Math.max(nextWins + nextLosses, Math.round((Number(ex.totalSlips ?? ex.slips) || 0) + slipsDelta));
        const nextProfit = Math.round((Number(ex.totalProfit) || 0) + profitDelta);
        const winRate = computeEntryWinRate(nextWins, nextLosses, nextSlips, null);
        tx.set(lbRef, {
          uid: targetUid,
          username: String(ex.username || targetName).slice(0, 40),
          name: String(ex.name || ex.username || targetName).slice(0, 60),
          ...(targetPhoto ? { photoURL: targetPhoto, avatar: targetPhoto } : {}),
          points: nextPts,
          weeklyPoints: nextWeekly,
          monthlyPoints: nextMonthly,
          wins: nextWins,
          totalWins: nextWins,
          losses: nextLosses,
          slips: nextSlips,
          totalSlips: nextSlips,
          winRate,
          totalProfit: nextProfit,
          isOnline: true,
          lastActive: serverTimestamp(),
          date: isoNow
        }, { merge: true });
      }).catch((err) => {
        console.warn("Leaderboard settle delta skipped:", err?.message || err);
      });
    }

    const ptMsg = ptsDelta > 0 ? ` (+${ptsDelta} pts)` : ptsDelta < 0 ? ` (${ptsDelta} pts)` : "";
    showToast(`${kind === "admin" ? "Admin" : "Golden AI"} slip (${dateKey}) marked ${cleanStatus.toUpperCase()}${ptMsg}`);
    return true;
  } catch (error) {
    console.error("settleSlip failed: " + (error?.message || error));
    showToast("Settle failed: " + (error?.message || error));
    return false;
  }
}

function formatUpdatedAgo(ts) {
  if (!ts) return "Connecting";
  const secs = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (secs < 2) return "Updated just now";
  if (secs < 60) return `Updated ${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `Updated ${mins}m ago`;
  return `Updated ${Math.floor(mins / 60)}h ago`;
}

function updateLiveSyncIndicator() {
  const ts = state.lastSyncAt || 0;
  const text = ts ? `LIVE · ${formatUpdatedAgo(ts)}` : "LIVE · Connecting";
  const dEl = document.getElementById("desktop-live-text");
  const mEl = document.getElementById("mobile-live-text");
  if (dEl) dEl.textContent = text;
  if (mEl) mEl.textContent = text;
}

function markLiveSync() {
  state.lastSyncAt = Date.now();
  updateLiveSyncIndicator();
}

function reportListenerError(label, error) {
  const msg = error?.message || "Connection interrupted";
  console.error(`Firestore ${label} listener failed: ${msg}`);
  const now = Date.now();
  if (now - lastListenerErrorToastAt > 12000) {
    lastListenerErrorToastAt = now;
    showToast(`Sync issue (${label}): ${msg}`, 4500);
  }
}

function attachPublicListeners() {
  if (!db || publicListenersAttached) return;
  publicListenersAttached = true;
  onSnapshot(
    query(collection(db, "slips"), orderBy("createdAt", "desc"), limit(40)),
    (snap) => {
      state.publicSlips = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
      state.publicSlipsLoading = false;
      markLiveSync();
      render();
    },
    (error) => {
      state.publicSlipsLoading = false;
      reportListenerError("slips", error);
      render();
    }
  );

  onSnapshot(collection(db, "tipsters"), (snap) => {
    state.tipsters = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((t) => !isDemoUsername(t.id) && !isDemoUsername(t.name));
    markLiveSync();
    render();
  }, (error) => {
    reportListenerError("tipsters", error);
  });

  onSnapshot(
    query(collection(db, "notifications"), orderBy("createdAt", "desc"), limit(20)),
    (snap) => {
      state.notifications = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      markLiveSync();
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
    if (state.liveMatches.length > 0 && (!state.aiSlip || state.aiSlip.isYesterday || state.aiSlip.date !== currentAiSlipDateKey())) {
      ensureAndSettleGoldenAiSlip(false);
    }
    markLiveSync();
    render();
  }, () => {});

  // Real-time Unified Daily Slips listener (Admin Slip of the Day + Golden AI Slip + Full History Archive)
  onSnapshot(
    collection(db, "dailySlips"),
    (snap) => {
      const docs = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
      state.dailySlipsList = saveLocalDailySlips(docs.length > 0 ? docs : state.dailySlipsList);
      state.dailySlipsLoaded = true;
      const todayKey = currentAiSlipDateKey();
      const adminDoc = state.dailySlipsList.find((d) => d.id === `${todayKey}_admin` || (d.type === "admin" && d.date === todayKey)) || null;
      state.dailyAdminSlip = adminDoc || state.dailyAdminSlip;

      const aiToday = state.dailySlipsList.find((d) => d.id === todayKey || (d.type === "ai" && d.date === todayKey));
      if (aiToday) {
        const normalized = normalizeDailyAiPayload(aiToday, todayKey);
        state.aiSlip = normalized;
        upsertAiSlipInHistory(normalized);
      } else if (state.liveMatches.length > 0 && !snap.metadata?.fromCache) {
        ensureAndSettleGoldenAiSlip(false);
      } else {
        const fallbackPrev = getLatestPreviousAiSlip(todayKey);
        if (fallbackPrev) state.aiSlip = fallbackPrev;
      }
      markLiveSync();
      autoSettlePastDailySlips();
      if (state.route === "/" || state.route === "/history" || state.modal === "ai-profile") render();
      else renderRightPanel();
    },
    (error) => {
      state.dailySlipsLoaded = true;
      reportListenerError("dailySlips", error);
      renderRightPanel();
    }
  );

  // Real-time Admin Daily Slips archive listener (merge-only, 1 year window)
  onSnapshot(
    query(collection(db, "adminSlips"), orderBy("date", "desc"), limit(365)),
    (snap) => {
      const docs = snap.docs.map((d) => ({ id: `${d.id}_admin`, date: d.id, type: "admin", ...d.data({ serverTimestamps: "estimate" }) }));
      state.adminSlipsList = saveLocalAdminSlips(docs.length > 0 ? docs : state.adminSlipsList);
      const todayKey = currentAiSlipDateKey();
      const adminToday = state.adminSlipsList.find((d) => d.date === todayKey);
      if (adminToday) state.dailyAdminSlip = adminToday;
      markLiveSync();
      autoSettlePastDailySlips();
      if (state.route === "/" || state.route === "/history" || state.route === "/admin" || state.route === "/admin/system") render();
      else renderRightPanel();
    },
    (error) => {
      // Quietly ignore if rule isn't deployed yet; dailySlips covers everything
      console.warn("adminSlips listener skipped:", error?.message || error);
    }
  );

  // Real-time Online Presence & Joined Members listener (PC + Phone see each other online in <5s)
  onSnapshot(
    collection(db, "profiles"),
    (snap) => {
      const allProfiles = snap.docs.map((d) => ({ id: d.id, uid: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
      state.onlineProfiles = allProfiles;
      state.profilesError = "";
      if (state.user && !state.user.isLocal) {
        const selfPub = allProfiles.find((p) => (p.uid || p.id) === state.user.uid);
        if (selfPub) {
          const isNowAdmin = selfPub.isAdmin === true || selfPub.role === "admin";
          const hadAdmin = state.profile?.isAdmin === true || state.profile?.role === "admin";
          if (isNowAdmin && !hadAdmin) {
            state.profile = { ...(state.profile || {}), isAdmin: true, role: "admin" };
          }
          syncAdminRequestsListener();
        }
      }
      const now = Date.now();
      const onlineCount = allProfiles.filter((p) => {
        const seen = p.lastSeen?.toMillis?.() || Number(p.lastSeen) || p.lastActive?.toMillis?.() || Date.parse(p.updatedAt || "") || 0;
        return p.isOnline !== false && seen > 0 && now - seen < 300000;
      }).length;
      console.log("ONLINE:", onlineCount, "TOTAL JOINED:", allProfiles.length);
      markLiveSync();
      if (state.route === "/" || state.route === "/ranks" || state.route === "/battles" || state.route === "/account" || state.route === "/admin" || state.route === "/admin/system") render();
      else {
        renderRightPanel();
        if (state.modal === "match-stats" && state.matchDetailTab === "chat") renderModal();
      }
    },
    (error) => {
      state.profilesError = error?.message || "Permission denied";
      reportListenerError("profiles", error);
      if (state.route === "/") render();
      else renderRightPanel();
    }
  );

  // Real-time Community Posts listener (accas + wonSlips)
  onSnapshot(
    query(collection(db, "communityPosts"), orderBy("createdAt", "desc"), limit(50)),
    (snap) => {
      state.communityPosts = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
      markLiveSync();
      if (state.route === "/community") render();
    },
    (error) => {
      reportListenerError("communityPosts", error);
    }
  );

  // Real-time Home Polls listener
  onSnapshot(
    query(collection(db, "polls"), limit(20)),
    (snap) => {
      state.polls = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || Number(b.createdAtMs) || 0) - (a.createdAt?.toMillis?.() || Number(a.createdAtMs) || 0));
      markLiveSync();
      if (state.route === "/" || state.route === "/admin" || state.route === "/admin/system") render();
    },
    (error) => {
      reportListenerError("polls", error);
    }
  );

  // Real-time Tipster Battles listener
  onSnapshot(
    query(collection(db, "battles"), orderBy("createdAt", "desc"), limit(30)),
    (snap) => {
      state.battles = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      markLiveSync();
      if (state.route === "/battles") render();
    },
    (error) => {
      reportListenerError("battles", error);
    }
  );

  if (state.route === "/battles" && state.activeBattleId) {
    attachBattleListeners(state.activeBattleId);
  }

  // Real-time Global Leaderboard listener (Top 50 — PC + Phone sync instantly)
  startLeaderboardSlowTimer();
  onSnapshot(
    query(collection(db, "leaderboard"), orderBy("points", "desc"), limit(50)),
    (snap) => {
      const rows = snap.docs
        .map((d) => normalizeFirestoreLeaderboardDoc(d.id, d.data() || {}))
        .filter(Boolean);
      state.leaderboard = sortLeaderboardTop20(rows);
      state.leaderboardSource = "global";
      state.leaderboardError = "";
      state.leaderboardLoading = false;
      clearLeaderboardSlowTimer();
      markLiveSync();
      console.log("Firestore leaderboard sync:", state.leaderboard.length, "entries");
      if (state.route === "/ranks" || state.route === "/account") render();
      else renderRightPanel();
    },
    (error) => {
      reportListenerError("leaderboard", error);
      state.leaderboardError = "No Internet - Check Connection - Tap to Retry";
      state.leaderboardLoading = false;
      clearLeaderboardSlowTimer();
      if (state.route === "/ranks" || state.route === "/account") render();
      else renderRightPanel();
    }
  );

  // Golden AI Daily Slips listener (merge-only, 1 year window)
  onSnapshot(
    query(collection(db, "aiSlips"), orderBy("date", "desc"), limit(365)),
    (snap) => {
      const docs = snap.docs.map((d) => ({ date: d.id, type: "ai", ...d.data({ serverTimestamps: "estimate" }) }));
      if (docs.length > 0) {
        state.aiHistorySlips = saveLocalAiSlips(docs);
        const todayKey = currentAiSlipDateKey();
        const matchToday = state.aiHistorySlips.find((s) => s.date === todayKey);
        if (matchToday) state.aiSlip = matchToday;
        markLiveSync();
        autoSettlePastDailySlips();
        if (state.route === "/" || state.route === "/history" || state.modal === "ai-profile") render();
        else renderRightPanel();
      }
    },
    (error) => {
      reportListenerError("aiSlips", error);
    }
  );

  // Community Won Slips feed listener (Firestore is source of truth)
  onSnapshot(
    query(collection(db, "wonSlips"), orderBy("createdAtMs", "desc"), limit(50)),
    (snap) => {
      state.wonSlips = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      state.wonSlipsLoading = false;
      markLiveSync();
      console.log("Firestore wonSlips sync:", state.wonSlips.length);
      if (state.route === "/community") render();
    },
    (error) => {
      reportListenerError("wonSlips", error);
      state.wonSlipsLoading = false;
      if (state.route === "/community") render();
    }
  );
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
  if (!db) {
    state.systemMetrics = { online: false, creditsRemaining: null, viewsToday: 0, conversionsToday: 0 };
    render();
    return;
  }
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
  closeModal() {
    if (state.modal === "match-stats") detachMatchChatListener();
    state.modal = null;
    renderModal();
  },

  setHomeSearch(v) {
    state.homeSearch = v;
    render();
  },
  setHomeSlipTab(tab) {
    state.homeSlipTab = tab || "both";
    render();
  },
  setLeaderboardFilter(filter) {
    state.leaderboardFilter = filter || "all";
    render();
  },
  setLeaderboardPeriod(period) {
    state.leaderboardPeriod = ["week", "month", "all"].includes(period) ? period : "all";
    render();
  },
  retryConnection() {
    state.leaderboardError = "";
    fetchGlobalLeaderboard();
    refreshLive(true);
    if (fbAuth?.currentUser) updatePresence(true);
    showToast("Retrying live connection...");
  },
  openAiProfile() {
    state.modal = "ai-profile";
    renderModal();
  },
  toggleShareWonForm() {
    if (!state.user && !state.showShareWonForm) {
      showToast("Sign in to share your won slip!");
      go("/account");
      return;
    }
    state.showShareWonForm = !state.showShareWonForm;
    render();
  },
  setWonSlipDraftField(key, val) {
    state.wonSlipDraft = { ...(state.wonSlipDraft || {}), [key]: val };
  },
  async pickWonSlipImage(file) {
    try {
      const dataUrl = await compressWonSlipImage(file);
      state.wonSlipDraft = { ...(state.wonSlipDraft || {}), imageBase64: dataUrl };
      showToast("Screenshot compressed & ready.");
      render();
    } catch (e) {
      showToast(e?.message || "Could not process screenshot.");
    }
  },
  async submitWonSlip() {
    if (!state.user) {
      showToast("Please sign in first.");
      go("/account");
      return;
    }
    const d = state.wonSlipDraft || {};
    const stake = Math.max(0, Math.round(Number(d.stake) || 0));
    const wonAmount = Math.max(0, Math.round(Number(d.wonAmount) || 0));
    if (!d.imageBase64) {
      showToast("Please upload a screenshot of your won slip.");
      return;
    }
    if (wonAmount <= 0) {
      showToast("Please enter the Won Amount.");
      return;
    }
    state.wonSlipUploading = true;
    render();
    const nowMs = Date.now();
    const slipId = `ws_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
    const newSlip = {
      id: slipId,
      uid: state.user.uid || state.user.username || "user",
      username: state.profile?.name || state.user.displayName || state.user.username || "Player",
      photoURL: cleanPhotoUrl(state.profile?.photoURL || state.user.photoURL || ""),
      photoBase64: String(state.profilePhoto || "").startsWith("data:image/") && String(state.profilePhoto || "").length <= MAX_PHOTO_CHARS ? state.profilePhoto : "",
      imageBase64: d.imageBase64,
      bookmaker: String(d.bookmaker || "SportyBet").slice(0, 30),
      stake,
      wonAmount,
      matches: String(d.matches || "").trim().slice(0, 500),
      caption: String(d.caption || "").trim().slice(0, 240),
      likes: 0,
      likedBy: [],
      comments: [],
      verified: false,
      createdAt: new Date(nowMs).toISOString(),
      createdAtMs: nowMs
    };

    if (!db || state.user.isLocal || !fbAuth?.currentUser) {
      state.wonSlipUploading = false;
      console.error("Firestore write failed (wonSlips): User must be signed in with Google or Phone OTP.");
      showToast("Sign in with Google or Phone OTP to post to Community!");
      return;
    }
    // Optimistic UI: show immediately before Firestore confirms
    const tempPostId = `opt_won_${slipId}`;
    const optimisticPost = {
      id: tempPostId,
      uid: fbAuth.currentUser.uid,
      username: newSlip.username,
      photoURL: cleanPhotoUrl(state.profile?.photoURL || fbAuth.currentUser.photoURL || ""),
      type: "wonSlip",
      matches: newSlip.matches ? [newSlip.matches] : [],
      totalOdds: stake > 0 ? Number((wonAmount / stake).toFixed(2)) : 0,
      stake,
      wonAmount,
      imageUrl: newSlip.imageBase64 || "",
      caption: newSlip.caption || `${newSlip.bookmaker} Won Slip`,
      likes: [],
      createdAt: nowMs,
      _optimistic: true
    };
    state.wonSlips = [newSlip, ...(state.wonSlips || [])];
    state.communityPosts = [optimisticPost, ...(state.communityPosts || [])];
    render();
    try {
      await setDoc(doc(db, "wonSlips", slipId), newSlip);
      await addDoc(collection(db, "communityPosts"), {
        uid: fbAuth.currentUser.uid,
        username: newSlip.username,
        photoURL: cleanPhotoUrl(state.profile?.photoURL || fbAuth.currentUser.photoURL || ""),
        type: "wonSlip",
        matches: newSlip.matches ? [newSlip.matches] : [],
        totalOdds: stake > 0 ? Number((wonAmount / stake).toFixed(2)) : 0,
        stake,
        wonAmount,
        imageUrl: newSlip.imageBase64 || "",
        caption: newSlip.caption || `${newSlip.bookmaker} Won Slip`,
        likes: [],
        createdAt: serverTimestamp()
      });
      notifyOnlineFriends(`${newSlip.username} shared a Won Slip`, `Won ${fmtTzs(wonAmount)} on ${newSlip.bookmaker}!`, "wonSlip");
      console.log("Firestore write success: wonSlips/" + slipId + " & communityPosts");
      markLiveSync();
      state.wonSlipUploading = false;
      state.showShareWonForm = false;
      state.wonSlipDraft = { bookmaker: "SportyBet", stake: "", wonAmount: "", matches: "", caption: "", imageBase64: "" };
      showToast("Won slip posted to Community!");
      render();
    } catch (error) {
      state.wonSlips = (state.wonSlips || []).filter((s) => s.id !== slipId);
      state.communityPosts = (state.communityPosts || []).filter((p) => p.id !== tempPostId);
      state.wonSlipUploading = false;
      console.error("Firestore write failed (wonSlips): " + (error?.message || error));
      showToast("Publish Failed: " + (error?.message || error));
      render();
    }
  },
  async toggleLikeWonSlip(slip) {
    if (!state.user || !fbAuth?.currentUser || !db) {
      showToast("Sign in with Google or Phone OTP to like won slips.");
      return;
    }
    const myUid = fbAuth.currentUser.uid;
    const curLiked = Array.isArray(slip.likedBy) ? [...slip.likedBy] : [];
    const idx = curLiked.indexOf(myUid);
    const addedLike = idx < 0;
    if (idx >= 0) curLiked.splice(idx, 1);
    else curLiked.push(myUid);
    try {
      await setDoc(doc(db, "wonSlips", slip.id), { likedBy: curLiked, likes: curLiked.length }, { merge: true });
      if (addedLike && slip.uid && slip.uid !== myUid) {
        const liker = state.profile?.username || state.user.displayName || "A friend";
        sendNotification(slip.uid, `${liker} liked your slip`, `Your ${slip.bookmaker || ""} won slip got a like.`, "like");
      }
      console.log("Firestore write success (like): wonSlips/" + slip.id);
    } catch (error) {
      console.error("Firestore write failed (like): " + (error?.message || error));
      showToast("Failed to save: " + (error?.message || error));
    }
  },
  async toggleLikeCommunityPost(post) {
    if (!state.user || !fbAuth?.currentUser || !db) {
      showToast("Sign in with Google or Phone OTP to like posts.");
      return;
    }
    const myUid = fbAuth.currentUser.uid;
    const curLikes = Array.isArray(post.likes) ? [...post.likes] : [];
    const idx = curLikes.indexOf(myUid);
    const addedLike = idx < 0;
    if (idx >= 0) curLikes.splice(idx, 1);
    else curLikes.push(myUid);
    try {
      await setDoc(doc(db, "communityPosts", post.id), { likes: curLikes }, { merge: true });
      if (addedLike && post.uid && post.uid !== myUid) {
        const liker = state.profile?.username || state.user.displayName || "A friend";
        sendNotification(post.uid, `${liker} liked your slip`, `${post.caption || "Your community post"} got a like.`, "like");
      }
    } catch (error) {
      console.error("Firestore like failed (communityPosts): " + (error?.message || error));
      showToast("Like Failed: " + (error?.message || error));
    }
  },
  toggleWonComments(slipId) {
    state.openCommentsMap = { ...(state.openCommentsMap || {}), [slipId]: !state.openCommentsMap?.[slipId] };
    render();
  },
  async addWonSlipComment(slipId, text) {
    if (!state.user || !fbAuth?.currentUser || !db) {
      showToast("Sign in with Google or Phone OTP to comment.");
      return;
    }
    const cleanTxt = String(text || "").trim().slice(0, 240);
    if (!cleanTxt) return;
    const target = (state.wonSlips || []).find((s) => s.id === slipId);
    if (!target) return;
    const comment = {
      uid: fbAuth.currentUser.uid,
      username: state.profile?.name || state.user.displayName || state.user.username || "Player",
      text: cleanTxt,
      createdAt: new Date().toISOString()
    };
    const nextComments = [...(Array.isArray(target.comments) ? target.comments : []), comment].slice(-50);
    try {
      await setDoc(doc(db, "wonSlips", slipId), { comments: nextComments }, { merge: true });
      console.log("Firestore write success (comment): wonSlips/" + slipId);
    } catch (error) {
      console.error("Firestore write failed (comment): " + (error?.message || error));
      showToast("Failed to save - Check internet / Firestore Rules");
    }
  },
  openWonSlipZoom(slip) {
    state.zoomWonSlip = slip;
    state.modal = "won-slip-zoom";
    renderModal();
  },
  async adminVerifyWonSlip(slip) {
    const isAdmin = state.user && !state.user.isLocal && ADMIN_EMAILS.has(String(state.user.email || "").toLowerCase());
    if (!isAdmin) return;
    const nextVal = !slip.verified;
    state.wonSlips = saveLocalWonSlips((state.wonSlips || []).map((s) => (s.id === slip.id ? { ...s, verified: nextVal } : s)));
    render();
    if (db) {
      try {
        await setDoc(doc(db, "wonSlips", slip.id), { verified: nextVal }, { merge: true });
        showToast(nextVal ? "Marked as Verified" : "Verification removed.");
      } catch {}
    }
  },
  async adminDeleteWonSlip(slip) {
    const myUid = state.user?.uid || state.user?.username || "";
    const isAdmin = state.user && !state.user.isLocal && ADMIN_EMAILS.has(String(state.user.email || "").toLowerCase());
    if (!isAdmin && (!myUid || slip.uid !== myUid)) return;
    state.wonSlips = saveLocalWonSlips((state.wonSlips || []).filter((s) => s.id !== slip.id));
    render();
    if (db && !state.user?.isLocal) {
      try {
        await deleteDoc(doc(db, "wonSlips", slip.id));
        showToast("Won slip deleted.");
      } catch {}
    }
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
  setHomeLiveTab(tab) {
    const nextTab = ["live", "today", "tomorrow", "all"].includes(tab) ? tab : "live";
    const targetOffset = nextTab === "tomorrow" ? 1 : 0;
    const dayChanged = targetOffset !== state.liveDayOffset;
    state.homeLiveTab = nextTab;
    if (dayChanged) {
      state.liveDayOffset = targetOffset;
      render();
      refreshLive(false);
    } else {
      render();
    }
  },
  setHomeLeagueFilter(name) {
    state.homeLeagueFilter = name || "All";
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
    if (!state.user || !fbAuth?.currentUser || !db) {
      showToast("Sign in with Google or Phone OTP to save your Acca.");
      return go("/account");
    }
    if (state.legs.length === 0) {
      showToast("Add at least 1 match to save your Acca.");
      return;
    }
    const uid = fbAuth.currentUser.uid;
    const username = state.profile?.username || state.profile?.name || state.user.displayName || "Member";
    const photoURL = cleanPhotoUrl(state.profile?.photoURL || fbAuth.currentUser.photoURL || "");
    const totalOdds = Number(state.legs.reduce((a, l) => a * (Number(l.odds) || 1), 1).toFixed(2));
    const title = `My Acca (${state.legs.length} legs)`;
    try {
      await addDoc(collection(db, "accas"), {
        uid,
        username,
        photoURL,
        title,
        matches: state.legs,
        legs: state.legs,
        stakeTzs: Number(state.stakeTzs) || 2000,
        totalOdds,
        bookmaker: state.defaultBookie,
        status: "pending",
        likes: 0,
        createdAt: serverTimestamp()
      });
      await setDoc(doc(db, "profiles", uid), { lastAccaAt: Date.now() }, { merge: true });
      logHistory("save_acca", `Saved ${title}`, `${fmtOdds(totalOdds)}x`);
      showToast("Acca Saved");
      console.log("Firestore write success: accas (saved)");
    } catch (error) {
      console.error("Firestore saveAcca failed: " + (error?.message || error));
      showToast("Save Failed: " + (error?.message || error));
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
    state.legs = Array.isArray(acca.matches) ? acca.matches : (Array.isArray(acca.legs) ? acca.legs : []);
    state.stakeTzs = Number(acca.stakeTzs) || 2000;
    if (acca.bookmaker) state.defaultBookie = acca.bookmaker;
    pushActiveAccaToCloud();
    showToast("Acca loaded!");
    state.modal = "acca";
    render();
  },
  async deleteSavedAcca(id) {
    if (!db || !fbAuth?.currentUser) return;
    try {
      await deleteDoc(doc(db, "accas", id));
      showToast("Saved acca removed.");
    } catch (error) {
      console.error("Firestore deleteAcca failed: " + (error?.message || error));
      showToast("Delete Failed: " + (error?.message || error));
    }
  },
  async markAllNotificationsRead() {
    state.readNotifsAt = Date.now();
    localStorage.setItem("go_notif_read_at", String(state.readNotifsAt));
    if (db && fbAuth?.currentUser) {
      const uid = fbAuth.currentUser.uid;
      const unread = (state.userNotifications || []).filter((n) => n.read !== true);
      await Promise.allSettled(
        unread.map((n) => setDoc(doc(db, "notifications", uid, "items", n.id), { read: true }, { merge: true }))
      );
    }
    updateHeaderAndNav();
    renderModal();
  },
  async runDebugSync() {
    const fbUser = fbAuth?.currentUser;
    const uid = fbUser?.uid || state.user?.uid || "none";
    const loggedIn = fbUser ? "YES (Firebase Auth)" : state.user?.isLocal ? "LOCAL ONLY (no Firebase Auth token)" : "NO";
    if (!db || !fbUser?.uid) {
      state.debugSyncResult = {
        uid,
        loggedIn,
        ok: false,
        message: "Sign in with Google or Phone OTP so Firestore receives an auth token.",
        at: new Date().toLocaleTimeString()
      };
      showToast("Debug Sync: Not signed in with Firebase Auth");
      return render();
    }
    try {
      await setDoc(doc(db, "syncTests", fbUser.uid), { uid: fbUser.uid, ok: true, updatedAt: Date.now() }, { merge: true });
      state.debugSyncResult = { uid, loggedIn, ok: true, message: "Firestore Write Success (syncTests/" + fbUser.uid + ")", at: new Date().toLocaleTimeString() };
      showToast("Debug Sync: Firestore Write Success");
    } catch (error) {
      state.debugSyncResult = { uid, loggedIn, ok: false, message: "Failed: " + (error?.message || error), at: new Date().toLocaleTimeString() };
      showToast("Debug Sync Failed: " + (error?.message || error));
    }
    render();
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
      state.savedSlips = [{ ...localRecord, authorUsername: tipsterName, status: slipStatus }, ...(state.savedSlips || []).filter((x) => x.code !== slip.code)].slice(0, 50);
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
      const addPts = slipWon ? winPoints : 10;
      const addWins = slipWon ? 1 : 0;
      const res = await submitLeaderboardWin({
        username: tipsterName,
        points: addPts,
        wins: addWins,
        slips: 1,
        photoBase64: state.profilePhoto || ""
      });
      showToast(
        res.ok
          ? `Saved by ${tipsterName}! (+${addPts} pts on Global Leaderboard)`
          : `Saved by ${tipsterName} locally (+${addPts} pts).`
      );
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
        status: slipWon ? "WON" : "PENDING",
        totalOdds,
        stakeTzs: stake,
        isSlipOfDay: false,
        isAi: false,
        approved: true,
        bookmakerCode: slip.code,
        legsCount: (slip.legs || []).length,
        createdAt: serverTimestamp()
      });
      console.log("Firestore write success: slips (saved pasted slip)");
      logHistory("save_slip", `Saved ${slip.bookmakerName} ${slip.code}`, `${(slip.legs || []).length} legs · ${totalOdds.toFixed(2)}x`);
      const syncPts = slipWon ? winPoints : 10;
      const syncWins = slipWon ? 1 : 0;
      await syncUserProgressToFirestore({ addPoints: syncPts, addWins: syncWins, addSlips: 1 });
      showToast(`Saved to My Slips & Leaderboard! (+${syncPts} pts)`);
      render();
    } catch (error) {
      console.error("Firestore write failed: " + (error?.message || error));
      showToast("Failed to save - Check internet / Firestore Rules");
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
    const stakeTzs = Math.max(0, Number(slip.stakeTzs) || 0);
    const profitTzs = stakeTzs > 0 ? Math.round(stakeTzs * (totalOdds - 1)) : 0;
    const isSureBet = Boolean(slip.isSureBet || slip.isSlipOfDay || Number(slip.confidence) >= 80);
    const basePts = isSureBet ? 150 : 100;
    const profitBonus = profitTzs > 0 ? Math.round(profitTzs / 100) : Math.round((totalOdds - 1) * 10);
    const points = Math.min(5000, Math.max(basePts, basePts + profitBonus));
    state.mySlips = (state.mySlips || []).map((x) =>
      x.id === slip.id ? { ...x, status: "WON" } : x
    );
    if (state.user.isLocal) {
      saveLocalUserData(state.user.uid);
      render();
      const res = await submitLeaderboardWin({ username, points, wins: 1, date: new Date().toISOString() });
      showToast(
        res.ok
          ? `WIN posted! ${username} earned +${points} pts globally.`
          : `WIN saved locally (+${points} pts) — sign in with Google/Phone to sync globally.`
      );
      return;
    }
    render();
    const res = await syncUserProgressToFirestore({ addPoints: points, addWins: 1, addSlips: 1, addProfit: profitTzs });
    if (res.ok && fbAuth?.currentUser?.uid) {
      sendNotification(
        fbAuth.currentUser.uid,
        `Your Acca Won! +${points} points`,
        `${slip.title || "Winning Slip"} · ${fmtOdds(totalOdds)}x posted to Global Ranks.`,
        "win"
      );
    }
    showToast(
      res.ok
        ? `WIN posted! ${username} earned +${points} pts globally.`
        : `No Internet - Check Connection - Tap to Retry`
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

  async publishSlip({ title, codeSb, bookieKey, bookieShort, legs, totalOdds, isSotd }) {
    if (!state.user) return go("/account");
    const isAdmin = isCurrentUserAdmin();
    const tipsterName = state.profile?.name || state.user.displayName || "Tipster";

    // Strictly require a pasted SportyBet / supported bookie booking code — no manual entry
    const rawPaste = String(state.composePasteRaw || "").trim();
    const parsedFromRaw = rawPaste ? parseSlipInput(rawPaste, state.composePasteBookie || "SportyBet TZ") : null;
    const loadedSlip = state.composeLoadedSlip;
    const finalCode = String(
      codeSb ||
      state.composeExtractedCode ||
      loadedSlip?.sourceCode ||
      parsedFromRaw?.code ||
      ""
    ).trim().toUpperCase();

    if (!finalCode || finalCode.length < 4) {
      showToast("Paste a SportyBet or bookie booking code first.");
      return;
    }

    const resolvedBookie =
      findBookie(bookieKey || loadedSlip?.sourceBookieKey || parsedFromRaw?.bookie?.key || state.composePasteBookie || "SportyBet TZ") ||
      findBookie(DEFAULT_BOOKIE) ||
      BOOKIES[0];
    const resolvedBookieKey = String(resolvedBookie?.key || "sportybet").toLowerCase();
    const resolvedBookieShort = String(bookieShort || loadedSlip?.sourceBookie || resolvedBookie?.short || "SportyBet TZ");

    const sourceLegs = Array.isArray(legs) && legs.length > 0
      ? legs
      : (Array.isArray(loadedSlip?.legs) && loadedSlip.legs.length > 0 ? loadedSlip.legs : []);

    const normalizedLegs = sourceLegs.length > 0
      ? sourceLegs.map((l) => {
          const home = String(l.home || l.homeTeam || "").trim();
          const away = String(l.away || l.awayTeam || "").trim();
          const matchLabel = String(l.match || l.matchLabel || `${home} vs ${away}`.trim() || `${resolvedBookieShort} Pick`).trim();
          const pickVal = String(l.pick || l.selection || "1").trim();
          const oddVal = Math.max(1.01, Number(l.odd || l.odds) || 1.01);
          return {
            match: matchLabel,
            home: home || matchLabel,
            away: away || "",
            league: String(l.league || resolvedBookieShort).trim(),
            market: String(l.market || "1X2").trim(),
            pick: pickVal,
            selection: pickVal,
            odd: oddVal,
            odds: oddVal,
            result: "pending"
          };
        })
      : [
          {
            match: `${resolvedBookieShort} Slip ${finalCode}`,
            home: `${resolvedBookieShort} Slip`,
            away: finalCode,
            league: resolvedBookieShort,
            market: "Booking Code",
            pick: `Load code ${finalCode}`,
            selection: `Load code ${finalCode}`,
            odd: 1.01,
            odds: 1.01,
            result: "pending"
          }
        ];

    const computedTotalOdds = Number(
      Math.max(
        1.01,
        Number(totalOdds) ||
        Number(loadedSlip?.totalOdds) ||
        normalizedLegs.reduce((acc, l) => acc * (Number(l.odds) || 1), 1)
      ).toFixed(2)
    );
    const finalTitle = String(title || state.composeTitle || "").trim() || `${resolvedBookieShort} Slip · ${finalCode}`;
    const bookingCodes = { [`${resolvedBookieKey}_code`]: finalCode };
    if (resolvedBookieKey === "sportybet") {
      bookingCodes.sportybet_code = finalCode;
    }
    const publishAsAdmin = isAdmin && Boolean(isSotd);

    const resetComposeState = () => {
      state.composeTitle = "";
      state.composeCodeSb = "";
      state.composeIsSotd = false;
      state.composePasteRaw = "";
      state.composePasteBookie = "SportyBet TZ";
      state.composeExtractedCode = "";
      state.composeExtractedBookie = "";
      state.composeLoadedSlip = null;
      state.composeLoading = false;
      state.composeError = "";
    };

    if (state.user.isLocal) {
      state.mySlips = [
        {
          id: safeId(`local_${Date.now()}`),
          userId: state.user.uid,
          tipsterId: state.user.uid,
          tipsterName,
          title: finalTitle,
          status: "PENDING",
          totalOdds: computedTotalOdds,
          legs: normalizedLegs,
          bookingCodes,
          bookingCode: finalCode,
          bookmakerCode: finalCode,
          bookie: resolvedBookieShort,
          createdAt: Date.now()
        },
        ...(state.mySlips || [])
      ].slice(0, 50);
      saveLocalUserData(state.user.uid);
      const res = await submitLeaderboardWin({
        username: tipsterName,
        points: 10,
        wins: 0,
        slips: 1,
        photoBase64: state.profilePhoto || ""
      });
      logHistory("publish", `Saved "${finalTitle}"`, `${finalCode}`);
      resetComposeState();
      showToast(
        res.ok
          ? `Slip published by ${tipsterName} (+10 pts globally)!`
          : `Slip saved by ${tipsterName} locally (+10 pts).`
      );
      go("/my-slips");
      return;
    }

    // Optimistic UI: show published slip instantly while Firestore confirms
    const optNow = Date.now();
    const optSlipId = `opt_slip_${optNow}`;
    const optPostId = `opt_post_${optNow}`;
    const optimisticSlip = {
      id: optSlipId,
      userId: state.user.uid,
      tipsterId: state.user.uid,
      tipsterName,
      title: finalTitle,
      status: "PENDING",
      totalOdds: computedTotalOdds,
      isSlipOfDay: publishAsAdmin,
      isAi: false,
      approved: true,
      legs: normalizedLegs,
      bookingCodes,
      bookingCode: finalCode,
      bookie: resolvedBookieShort,
      createdAt: optNow,
      _optimistic: true
    };
    const optimisticPost = {
      id: optPostId,
      uid: state.user.uid,
      username: tipsterName,
      photoURL: cleanPhotoUrl(state.profile?.photoURL || fbAuth?.currentUser?.photoURL || ""),
      type: "acca",
      matches: normalizedLegs,
      totalOdds: computedTotalOdds,
      bookingCode: finalCode,
      bookingCodes,
      bookie: resolvedBookieShort,
      stake: 0,
      wonAmount: 0,
      imageUrl: "",
      caption: finalTitle,
      likes: [],
      createdAt: optNow,
      _optimistic: true
    };
    state.publicSlips = [optimisticSlip, ...(state.publicSlips || [])];
    state.communityPosts = [optimisticPost, ...(state.communityPosts || [])];
    try {
      const dateKey = currentAiSlipDateKey();
      if (publishAsAdmin) {
        const adminDocId = `${dateKey}_admin`;
        const adminPayload = {
          type: "admin",
          date: dateKey,
          title: finalTitle || "Admin Slip of the Day",
          tipsterName,
          uid: state.user.uid,
          legs: normalizedLegs,
          totalOdds: computedTotalOdds,
          bookingCode: finalCode,
          bookingCodes,
          bookie: resolvedBookieShort,
          status: "pending",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };
        await setDoc(doc(db, "dailySlips", adminDocId), adminPayload, { merge: true });
        await setDoc(doc(db, "adminSlips", dateKey), adminPayload, { merge: true }).catch(() => {});
        state.dailyAdminSlip = { id: adminDocId, ...adminPayload, createdAt: Date.now(), updatedAt: Date.now() };
        state.dailySlipsList = saveLocalDailySlips([
          state.dailyAdminSlip,
          ...(state.dailySlipsList || []).filter((d) => d.id !== adminDocId)
        ]);
        state.adminSlipsList = [
          state.dailyAdminSlip,
          ...(state.adminSlipsList || []).filter((d) => d.date !== dateKey)
        ];
        console.log("Firestore write success: dailySlips & adminSlips/" + dateKey);
      }
      await addDoc(collection(db, "slips"), {
        userId: state.user.uid,
        tipsterId: state.user.uid,
        tipsterName,
        title: finalTitle,
        status: "PENDING",
        totalOdds: computedTotalOdds,
        isSlipOfDay: publishAsAdmin,
        isAi: false,
        approved: true,
        legs: normalizedLegs,
        bookingCodes,
        createdAt: serverTimestamp()
      });
      await addDoc(collection(db, "communityPosts"), {
        uid: state.user.uid,
        username: tipsterName,
        photoURL: cleanPhotoUrl(state.profile?.photoURL || fbAuth?.currentUser?.photoURL || ""),
        type: "acca",
        matches: normalizedLegs,
        totalOdds: computedTotalOdds,
        bookingCode: finalCode,
        bookingCodes,
        bookie: resolvedBookieShort,
        stake: 0,
        wonAmount: 0,
        imageUrl: "",
        caption: finalTitle,
        likes: [],
        createdAt: serverTimestamp()
      });
      notifyOnlineFriends(`${tipsterName} published a new Slip ${finalCode}`, finalTitle, "acca");
      console.log("Firestore write success: slips & communityPosts (published)");
      markLiveSync();
      logHistory("publish", `Published "${finalTitle}"`, `${finalCode} · ${fmtOdds(computedTotalOdds)}x`);
      await syncUserProgressToFirestore({ addPoints: 10, addWins: 0, addSlips: 1 });
      resetComposeState();
      if (publishAsAdmin) {
        showToast("Admin Slip of the Day published live!");
        go("/");
      } else {
        showToast("Slip published to Community & Tips! (+10 pts)");
        go("/community");
      }
    } catch (error) {
      state.publicSlips = (state.publicSlips || []).filter((s) => s.id !== optSlipId);
      state.communityPosts = (state.communityPosts || []).filter((p) => p.id !== optPostId);
      console.error("Firestore write failed: " + (error?.message || error));
      showToast("Publish Failed: " + (error?.message || error));
      render();
    }
  },

  // Match Statistics Breakdown + Live Match Chat modal
  async openMatchStats(match) {
    if (!match) return;
    state.activeStatsMatch = match;
    state.activeMatchStats = match.stats || null;
    state.activeMatchStatsLoading = match.status !== "UPCOMING" && !match.isManualTanzania;
    state.matchDetailTab = "stats";
    const mId = safeId(match.fixtureId || match.id || "match");
    state.matchChatMatchId = mId;
    state.matchChatMessages = [];
    attachMatchChatListener(mId);
    state.modal = "match-stats";
    renderModal();

    // Lazily load real API-Football bookmaker odds (10-min Firestore oddsCache/{fixtureId} cache)
    const isAdminWriter = Boolean(
      db &&
      fbAuth?.currentUser &&
      state.user &&
      !state.user.isLocal &&
      state.user.emailVerified &&
      ADMIN_EMAILS.has(String(state.user.email || "").toLowerCase())
    );
    fetchFixtureRealOdds(match, db ? { db, doc, getDoc, setDoc, canWrite: isAdminWriter } : null)
      .then((odds) => {
        if (odds && state.activeStatsMatch?.fixtureId === match.fixtureId) {
          match.odds = odds;
          state.activeStatsMatch = { ...match, odds };
          renderModal();
        }
      })
      .catch(() => {});

    if (match.status !== "UPCOMING" && !match.isManualTanzania && match.eventId) {
      const fresh =
        match.source === "api-football"
          ? await fetchApiFootballStats(match.eventId)
          : match.leagueSlug
          ? await fetchMatchStatsBreakdown(match.leagueSlug, match.eventId)
          : null;
      if (state.activeStatsMatch?.fixtureId === match.fixtureId) {
        if (fresh) {
          state.activeMatchStats = fresh;
          match.stats = fresh;
        }
        state.activeMatchStatsLoading = false;
        renderModal();
      }
    }
  },
  closeMatchStats() {
    detachMatchChatListener();
    state.modal = null;
    state.activeStatsMatch = null;
    state.activeMatchStats = null;
    state.activeMatchStatsLoading = false;
    state.matchDetailTab = "stats";
    renderModal();
  },
  setMatchDetailTab(tab) {
    state.matchDetailTab = tab === "chat" ? "chat" : "stats";
    renderModal();
    if (state.matchDetailTab === "chat") {
      scrollChatToBottom("match-chat-scroll");
    }
  },
  async sendMatchChatMessage(rawText) {
    const text = String(rawText || "").trim().slice(0, 200);
    if (!text) return showToast("Type a message first.");
    const fbUser = fbAuth?.currentUser;
    if (!db || !fbUser?.uid) {
      showToast("Sign in with Google or Phone OTP to chat.");
      return;
    }
    const mId = state.matchChatMatchId || safeId(state.activeStatsMatch?.fixtureId || state.activeStatsMatch?.id || "match");
    const uname = cleanLeaderboardUsername(state.profile?.username || state.profile?.name || deriveAuthUsername(fbUser)) || deriveAuthUsername(fbUser);
    try {
      await addDoc(collection(db, "matchChats", mId, "messages"), {
        uid: fbUser.uid,
        username: uname,
        photoURL: cleanPhotoUrl(state.profile?.photoURL || fbUser.photoURL || ""),
        text,
        createdAt: serverTimestamp()
      });
    } catch (error) {
      console.error("Match chat send failed: " + (error?.message || error));
      showToast("Chat Failed: " + (error?.message || error));
    }
  },
  async deleteMatchChatMessage(msgId) {
    if (!db || !fbAuth?.currentUser || !state.matchChatMatchId || !msgId) return;
    try {
      await deleteDoc(doc(db, "matchChats", state.matchChatMatchId, "messages", msgId));
    } catch (error) {
      showToast("Delete Failed: " + (error?.message || error));
    }
  },

  // ---------- Home Polls (+20 pts settlement) ----------
  async votePoll(poll, side) {
    if (!poll?.id || (side !== "yes" && side !== "no")) return;
    const fbUser = fbAuth?.currentUser;
    if (!db || !fbUser?.uid) {
      showToast("Sign in with Google or Phone OTP to vote in polls.");
      return go("/account");
    }
    const yesArr = Array.isArray(poll.yes) ? poll.yes : [];
    const noArr = Array.isArray(poll.no) ? poll.no : [];
    if (yesArr.includes(fbUser.uid) || noArr.includes(fbUser.uid)) {
      return showToast("You already voted on this poll.");
    }
    try {
      await setDoc(
        doc(db, "polls", poll.id),
        side === "yes" ? { yes: arrayUnion(fbUser.uid) } : { no: arrayUnion(fbUser.uid) },
        { merge: true }
      );
      showToast(`Vote recorded: ${side.toUpperCase()}! Winners earn +20 pts`);
    } catch (error) {
      console.error("Poll vote failed: " + (error?.message || error));
      showToast("Vote Failed: " + (error?.message || error));
    }
  },
  setAdminPollDraft(v) {
    state.adminPollDraft = v;
  },
  async adminCreatePoll(question) {
    const qText = String(question || "").trim().slice(0, 200);
    if (qText.length < 5) return showToast("Enter a clear poll question (min 5 chars).");
    if (!db || !fbAuth?.currentUser) return showToast("Admin sign-in required.");
    const pollId = safeId(`poll_${Date.now()}`);
    try {
      await setDoc(doc(db, "polls", pollId), {
        question: qText,
        yes: [],
        no: [],
        status: "open",
        winner: "",
        createdAt: serverTimestamp(),
        createdAtMs: Date.now()
      });
      state.adminPollDraft = "";
      showToast("Poll published to Home!");
      render();
    } catch (error) {
      console.error("Create poll failed: " + (error?.message || error));
      showToast("Poll Failed: " + (error?.message || error));
    }
  },
  async adminSettlePoll(poll, winner) {
    if (!db || !fbAuth?.currentUser || !poll?.id || (winner !== "yes" && winner !== "no")) return;
    if (poll.status === "settled") return showToast("Poll already settled.");
    const winners = Array.isArray(poll[winner]) ? Array.from(new Set(poll[winner])) : [];
    try {
      await setDoc(doc(db, "polls", poll.id), { status: "settled", winner, settledAt: serverTimestamp() }, { merge: true });
      let rewarded = 0;
      for (const uid of winners) {
        if (!uid) continue;
        try {
          const lRef = doc(db, "leaderboard", uid);
          const pRef = doc(db, "profiles", uid);
          await runTransaction(db, async (tx) => {
            const [lSnap, pSnap] = await Promise.all([tx.get(lRef), tx.get(pRef)]);
            const lEx = lSnap.exists() ? lSnap.data() || {} : {};
            const pEx = pSnap.exists() ? pSnap.data() || {} : {};
            const uname = cleanLeaderboardUsername(lEx.username || pEx.username || "Player") || "Player";
            const nextPts = Math.max(0, Math.round((Number(lEx.points) || Number(pEx.points) || 0) + 20));
            const nextWins = Math.round((Number(lEx.wins) || Number(pEx.wins) || 0) + 1);
            tx.set(lRef, { uid, username: uname, points: nextPts, wins: nextWins, slips: Number(lEx.slips) || Number(pEx.slips) || 0, lastActive: serverTimestamp() }, { merge: true });
            tx.set(pRef, { username: uname, points: nextPts, wins: nextWins }, { merge: true });
          });
          sendNotification(uid, "Poll Won! +20 points", `Your ${winner.toUpperCase()} vote on "${poll.question}" was right!`, "win");
          rewarded += 1;
        } catch (err) {
          console.error("Poll reward error for " + uid, err);
        }
      }
      showToast(`Poll settled! Awarded +20 pts to ${rewarded} voter(s)`);
    } catch (error) {
      showToast("Settle Failed: " + (error?.message || error));
    }
  },
  async adminDeletePoll(pollId) {
    if (!db || !fbAuth?.currentUser || !pollId) return;
    try {
      await deleteDoc(doc(db, "polls", pollId));
      showToast("Poll deleted.");
    } catch (error) {
      showToast("Delete Failed: " + (error?.message || error));
    }
  },

  // ---------- Tipster Battles + Battle Chat ----------
  toggleCreateBattleForm() {
    state.showCreateBattleForm = !state.showCreateBattleForm;
    render();
  },
  setBattleDraftField(field, val) {
    state.battleDraft = { ...(state.battleDraft || {}), [field]: val };
  },
  setBattleSlipDraftField(field, val) {
    state.battleSlipDraft = { ...(state.battleSlipDraft || {}), [field]: val };
  },
  setBattleTab(tab) {
    state.battleTab = tab === "chat" ? "chat" : tab === "slips" ? "slips" : "ranking";
    render();
    if (state.battleTab === "chat") {
      scrollChatToBottom("battle-chat-scroll");
    }
  },
  openBattle(battleId) {
    if (!battleId) return;
    state.battleTab = "ranking";
    go(`/battles/${encodeURIComponent(battleId)}`);
  },
  copyBattleInvite(battleId) {
    const url = `${location.origin}/battles/${encodeURIComponent(battleId)}`;
    copyText(url);
    showToast("Battle invite link copied! Share with friends");
  },
  async createBattle() {
    const fbUser = fbAuth?.currentUser;
    if (!db || !fbUser?.uid) {
      showToast("Sign in with Google or Phone OTP to create a battle.");
      return go("/account");
    }
    const name = String(state.battleDraft?.name || "").trim().slice(0, 80);
    const endsAt = String(state.battleDraft?.endsAt || "").trim() || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    if (name.length < 2) return showToast("Enter a Battle Name (min 2 chars).");
    const uname = cleanLeaderboardUsername(state.profile?.username || state.profile?.name || deriveAuthUsername(fbUser)) || deriveAuthUsername(fbUser);
    const photoURL = cleanPhotoUrl(state.profile?.photoURL || fbUser.photoURL || "");
    const battleId = safeId(`battle_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
    try {
      await setDoc(doc(db, "battles", battleId), {
        name,
        creatorUid: fbUser.uid,
        members: [fbUser.uid],
        memberMeta: { [fbUser.uid]: { username: uname, photoURL } },
        entrySlips: 5,
        endsAt,
        status: "active",
        createdAt: serverTimestamp()
      });
      state.showCreateBattleForm = false;
      state.battleDraft = { name: "", endsAt: "" };
      copyText(`${location.origin}/battles/${battleId}`);
      showToast("Battle created! Invite link copied");
      go(`/battles/${encodeURIComponent(battleId)}`);
    } catch (error) {
      console.error("Create battle failed: " + (error?.message || error));
      showToast("Create Failed: " + (error?.message || error));
    }
  },
  async joinBattle(battleId) {
    const fbUser = fbAuth?.currentUser;
    if (!db || !fbUser?.uid) {
      showToast("Sign in with Google or Phone OTP to join this battle.");
      return go("/account");
    }
    const uname = cleanLeaderboardUsername(state.profile?.username || state.profile?.name || deriveAuthUsername(fbUser)) || deriveAuthUsername(fbUser);
    const photoURL = cleanPhotoUrl(state.profile?.photoURL || fbUser.photoURL || "");
    try {
      await setDoc(
        doc(db, "battles", battleId),
        {
          members: arrayUnion(fbUser.uid),
          memberMeta: { [fbUser.uid]: { username: uname, photoURL } }
        },
        { merge: true }
      );
      showToast("Joined battle! Post up to 5 slips");
    } catch (error) {
      showToast("Join Failed: " + (error?.message || error));
    }
  },
  async endBattle(battleId) {
    if (!db || !fbAuth?.currentUser || !battleId) return;
    try {
      await setDoc(doc(db, "battles", battleId), { status: "ended" }, { merge: true });
      showToast("Battle ended & final ranking locked");
    } catch (error) {
      showToast("End Failed: " + (error?.message || error));
    }
  },
  async postBattleSlip(battleId) {
    const fbUser = fbAuth?.currentUser;
    if (!db || !fbUser?.uid) {
      showToast("Sign in with Google or Phone OTP to post a battle slip.");
      return go("/account");
    }
    const title = String(state.battleSlipDraft?.title || "").trim().slice(0, 140);
    const totalOdds = Number(state.battleSlipDraft?.totalOdds);
    if (title.length < 2) return showToast("Enter your slip picks/title.");
    if (!Number.isFinite(totalOdds) || totalOdds < 1.01) return showToast("Enter valid odds (e.g. 2.45).");
    const myCount = (state.activeBattleSlips || []).filter((s) => s.uid === fbUser.uid).length;
    if (myCount >= 5) return showToast("Entry limit reached: 5 slips max.");
    const uname = cleanLeaderboardUsername(state.profile?.username || state.profile?.name || deriveAuthUsername(fbUser)) || deriveAuthUsername(fbUser);
    const photoURL = cleanPhotoUrl(state.profile?.photoURL || fbUser.photoURL || "");
    try {
      await addDoc(collection(db, "battles", battleId, "slips"), {
        uid: fbUser.uid,
        username: uname,
        photoURL,
        title,
        totalOdds: Number(totalOdds.toFixed(2)),
        status: "pending",
        createdAt: serverTimestamp()
      });
      state.battleSlipDraft = { title: "", totalOdds: "" };
      showToast("Battle slip submitted!");
      render();
    } catch (error) {
      showToast("Slip Failed: " + (error?.message || error));
    }
  },
  async updateBattleSlipStatus(battleId, slip, nextStatus) {
    if (!db || !fbAuth?.currentUser || !battleId || !slip?.id) return;
    try {
      await setDoc(doc(db, "battles", battleId, "slips", slip.id), { status: nextStatus }, { merge: true });
      showToast(nextStatus === "won" ? "Slip marked WON! Ranking updated" : "Slip marked LOST.");
    } catch (error) {
      showToast("Update Failed: " + (error?.message || error));
    }
  },
  async sendBattleChatMessage(rawText) {
    const text = String(rawText || "").trim().slice(0, 200);
    if (!text) return showToast("Type a message first.");
    const fbUser = fbAuth?.currentUser;
    if (!db || !fbUser?.uid || !state.activeBattleId) {
      showToast("Sign in with Google or Phone OTP to chat.");
      return;
    }
    const uname = cleanLeaderboardUsername(state.profile?.username || state.profile?.name || deriveAuthUsername(fbUser)) || deriveAuthUsername(fbUser);
    try {
      await addDoc(collection(db, "battleChats", state.activeBattleId, "messages"), {
        uid: fbUser.uid,
        username: uname,
        photoURL: cleanPhotoUrl(state.profile?.photoURL || fbUser.photoURL || ""),
        text,
        createdAt: serverTimestamp()
      });
    } catch (error) {
      showToast("Chat Failed: " + (error?.message || error));
    }
  },
  async deleteBattleChatMessage(msgId) {
    if (!db || !fbAuth?.currentUser || !state.activeBattleId || !msgId) return;
    try {
      await deleteDoc(doc(db, "battleChats", state.activeBattleId, "messages", msgId));
    } catch (error) {
      showToast("Delete Failed: " + (error?.message || error));
    }
  },

  // A) Google Sign-In (One tap, no password)
  async signInWithGoogle() {
    state.authError = "";
    state.authNotice = "";
    if (!fbAuth) {
      state.authError = "Firebase Auth is not configured yet. Use Username + Password below.";
      return render();
    }
    state.authLoading = true;
    state.authMethodActive = "google";
    render();
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const res = await signInWithPopup(fbAuth, provider);
      await applyFirebaseUserToState(res.user, "google", true);
      showToast(`Welcome, ${deriveAuthUsername(res.user)}`);
    } catch (err) {
      const code = String(err?.code || "");
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
        try {
          const provider = new GoogleAuthProvider();
          await signInWithRedirect(fbAuth, provider);
          return;
        } catch {
          state.authError = "Google sign-in popup was blocked. Please allow popups and try again.";
        }
      } else if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        state.authError = "";
      } else {
        state.authError = "Could not sign in with Google. Please try again.";
      }
      state.authLoading = false;
      state.authMethodActive = "";
      render();
    }
  },

  // B) Phone +255 OTP Login (invisible reCAPTCHA)
  setPhoneInput(val) {
    state.phoneInput = String(val || "").replace(/[^\d ]/g, "").slice(0, 14);
  },
  setOtpDigit(idx, val) {
    if (!Array.isArray(state.otpDigits) || state.otpDigits.length !== 6) {
      state.otpDigits = ["", "", "", "", "", ""];
    }
    state.otpDigits[idx] = String(val || "").replace(/\D/g, "").slice(0, 1);
  },
  async sendPhoneOtp(rawPhone) {
    state.authError = "";
    state.authNotice = "";
    const phoneE164 = normalizeTzPhone(rawPhone || state.phoneInput);
    if (!phoneE164) {
      state.authError = "Enter a valid Tanzania number (e.g. 712 345 678).";
      return render();
    }
    if (!fbAuth) {
      state.authError = "Firebase Auth is not configured yet. Use Username + Password below.";
      return render();
    }
    state.phoneInput = String(rawPhone || state.phoneInput || "").trim();
    state.authLoading = true;
    state.authMethodActive = "phone";
    render();
    try {
      const verifier = ensureRecaptchaVerifier();
      if (!verifier) throw new Error("reCAPTCHA unavailable");
      const result = await signInWithPhoneNumber(fbAuth, phoneE164, verifier);
      otpConfirmationResult = result;
      pendingPhoneE164 = phoneE164;
      state.otpSent = true;
      state.otpPhoneE164 = phoneE164;
      state.otpDigits = ["", "", "", "", "", ""];
      state.authNotice = `OTP sent to ${phoneE164}`;
      startOtpCooldown(30);
    } catch (err) {
      resetRecaptcha();
      const code = String(err?.code || "");
      if (code === "auth/too-many-requests") {
        state.authError = "Too many attempts. Please wait a minute and try again.";
      } else if (code === "auth/invalid-phone-number") {
        state.authError = "Invalid phone number. Check your +255 number.";
      } else {
        state.authError = "Could not send SMS OTP. Try again or use Google / Username.";
      }
    } finally {
      state.authLoading = false;
      state.authMethodActive = "";
      render();
      if (state.otpSent) {
        requestAnimationFrame(() => document.getElementById("otp-digit-0")?.focus());
      }
    }
  },
  async resendPhoneOtp() {
    if (Number(state.otpResendSeconds || 0) > 0) return;
    resetRecaptcha();
    state.otpDigits = ["", "", "", "", "", ""];
    await actions.sendPhoneOtp(pendingPhoneE164 || state.phoneInput);
  },
  resetPhoneOtp() {
    clearOtpTimer();
    resetRecaptcha();
    otpConfirmationResult = null;
    state.otpSent = false;
    state.otpDigits = ["", "", "", "", "", ""];
    state.authError = "";
    state.authNotice = "";
    render();
  },
  async verifyPhoneOtp() {
    state.authError = "";
    state.authNotice = "";
    const code = (state.otpDigits || []).join("").trim();
    if (code.length !== 6) {
      state.authError = "Enter all 6 digits of your OTP code.";
      return render();
    }
    if (!otpConfirmationResult) {
      state.authError = "OTP expired, resend";
      return render();
    }
    state.authLoading = true;
    state.authMethodActive = "otp";
    render();
    try {
      const res = await otpConfirmationResult.confirm(code);
      otpConfirmationResult = null;
      clearOtpTimer();
      await applyFirebaseUserToState(res.user, "phone", true);
      showToast(`Welcome, ${deriveAuthUsername(res.user)}`);
    } catch (err) {
      const errCode = String(err?.code || "");
      if (errCode === "auth/code-expired" || errCode === "auth/session-expired") {
        state.authError = "OTP expired, resend";
      } else {
        state.authError = "Wrong OTP, try again";
      }
      state.authLoading = false;
      state.authMethodActive = "";
      render();
    }
  },
  toggleUsernameLogin() {
    state.showUsernameLogin = !state.showUsernameLogin;
    state.authError = "";
    state.authNotice = "";
    render();
  },

  // C) Fallback Username + Password Auth (goldenodds_users / goldenodds_session)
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
      state.authError = "Username taken";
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
      console.warn("Firestore write failed: Username-only account has no Firebase Auth token. Sign in with Google or Phone OTP for global PC/Phone sync.");
      fetchGlobalLeaderboard();
      showToast(`Welcome, ${displayName} (use Google/Phone for global sync)`);
      render();
    } catch {
      state.authError = "Could not create account on this browser.";
      render();
    }
  },
  async uploadProfilePhoto(file) {
    if (!state.user || !file) return;
    try {
      const dataUrl = await cropAndCompressImageFile(file);
      const name = state.profile?.username || state.profile?.name || state.user.displayName || state.user.username;
      saveLocalProfilePhoto(state.user.uid, dataUrl);
      state.profilePhoto = dataUrl;
      if (state.profile) state.profile.photoBase64 = dataUrl;
      render();

      if (!state.user.isLocal && db && fbAuth?.currentUser) {
        try {
          const nowIso = new Date().toISOString();
          await setDoc(
            doc(db, "profiles", state.user.uid),
            { username: name, photoBase64: dataUrl, updatedAt: nowIso },
            { merge: true }
          );
          const pPts = Math.max(0, Math.round(Number(state.profile?.points) || 0));
          const pWins = Math.max(0, Math.round(Number(state.profile?.wins) || 0));
          const pSlips = Math.max(pWins, Math.round(Number(state.profile?.slips) || 0));
          await setDoc(
            doc(db, "leaderboard", state.user.uid),
            {
              username: name,
              name,
              photoBase64: dataUrl,
              points: pPts,
              wins: pWins,
              totalWins: pWins,
              slips: pSlips,
              totalSlips: pSlips,
              lastActive: nowIso,
              date: nowIso
            },
            { merge: true }
          );
          fetchGlobalLeaderboard();
          showToast("Profile photo updated!");
          return;
        } catch {}
      }
      const ok = await uploadProfilePhotoGlobal(name, dataUrl);
      showToast(ok ? "Profile photo updated!" : "Photo saved on this phone (offline).");
    } catch (err) {
      showToast(err?.message || "Could not process photo.");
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
      console.warn("Firestore write failed: Username-only login has no Firebase Auth token. Sign in with Google or Phone OTP for global PC/Phone sync.");
      fetchGlobalLeaderboard();
      showToast(`Welcome, ${displayName} (use Google/Phone for global sync)`);
      render();
    } catch {
      state.authError = "Could not verify password on this browser.";
      render();
    }
  },
  async logout() {
    if (isSigningOut) return;
    isSigningOut = true;
    state.loggingOut = true;
    // Mark offline before signing out, but cap wait at 1.5s so logout never hangs
    const hadFbUser = Boolean(fbAuth?.currentUser);
    try {
      if (hadFbUser) {
        await Promise.race([
          updatePresence(false).catch(() => {}),
          new Promise((resolve) => setTimeout(resolve, 1500))
        ]);
      }
      // Clear local session & UI state immediately so even a quick refresh stays logged out
      resetSignedOutState();
      render();
      if (fbAuth) {
        await signOut(fbAuth);
      }
      try { sessionStorage.clear(); } catch {}
      showToast("Signed out successfully.");
    } catch (err) {
      console.error("Sign out error:", err?.message || err);
      resetSignedOutState();
      showToast("Signed out on this device.");
    } finally {
      isSigningOut = false;
      state.loggingOut = false;
      render();
    }
  },
  toggleAllMembers() {
    state.showAllMembers = !state.showAllMembers;
    render();
  },
  setArchiveFilter(filter) {
    state.archiveFilter = filter || "all";
    render();
  },
  toggleArchiveExpanded() {
    state.archiveExpanded = !state.archiveExpanded;
    render();
  },
  setHistoryTab(tab) {
    state.historyTab = ["all", "admin", "ai"].includes(tab) ? tab : "all";
    render();
  },
  setHistoryStatusFilter(status) {
    state.historyStatusFilter = ["all", "won", "lost", "pending", "void"].includes(status) ? status : "all";
    render();
  },
  setHistorySearch(q) {
    state.historySearch = String(q || "");
    render();
  },
  toggleHistoryExpand(id) {
    const cur = new Set(Array.isArray(state.expandedHistoryIds) ? state.expandedHistoryIds : []);
    if (cur.has(id)) cur.delete(id);
    else cur.add(id);
    state.expandedHistoryIds = Array.from(cur);
    render();
  },
  settleSlip(slipId, result, slipMeta) {
    return settleSlip(slipId, result, slipMeta);
  },
  async notifyAdminTip() {
    const next = !state.notifyAdminTipEnabled;
    state.notifyAdminTipEnabled = next;
    try { localStorage.setItem("go_notify_admin_tip", next ? "1" : "0"); } catch {}
    if (next && typeof Notification !== "undefined" && Notification.permission === "default") {
      try { await Notification.requestPermission(); } catch {}
    }
    showToast(next ? "Alerts enabled — we will notify you when Admin posts today." : "Admin tip alert turned off.");
    render();
  },
  toggleFollowMatch(match) {
    if (!match) return;
    const mId = String(match.fixtureId || match.id || `${match.homeName}_${match.awayName}`);
    const cur = new Set(Array.isArray(state.followedMatchIds) ? state.followedMatchIds : []);
    let added = false;
    if (cur.has(mId)) {
      cur.delete(mId);
    } else {
      cur.add(mId);
      added = true;
    }
    state.followedMatchIds = Array.from(cur);
    try { localStorage.setItem("go_followed_matches", JSON.stringify(state.followedMatchIds)); } catch {}
    const label = `${match.homeName || match.homeTeam || "Home"} vs ${match.awayName || match.awayTeam || "Away"}`;
    showToast(added ? `Following ${label}` : `Unfollowed ${label}`);
    render();
  },
  async saveDailyTipSlip(slip, kind = "ai") {
    if (!slip) return;
    if (!state.user) {
      showToast("Sign in to save this slip to your account.");
      return go("/account");
    }
    const rawLegs = Array.isArray(slip.legs) && slip.legs.length > 0
      ? slip.legs
      : (Array.isArray(slip.matches) ? slip.matches : []);
    if (rawLegs.length === 0) return showToast("No legs in this slip to save.");

    const normalizedLegs = rawLegs.map((l) => {
      const parts = String(l.match || `${l.home || ""} vs ${l.away || ""}`).split(/\s+vs\s+/i);
      return {
        match: l.match || `${l.home || ""} vs ${l.away || ""}`.trim(),
        home: (l.home || parts[0] || "Home").trim(),
        away: (l.away || parts[1] || "Away").trim(),
        league: l.league || "Football",
        market: l.market || "Pick",
        pick: l.pick || l.selection || "1",
        selection: l.pick || l.selection || "1",
        odd: Math.max(1.01, Number(l.odd || l.odds) || 1.5),
        odds: Math.max(1.01, Number(l.odd || l.odds) || 1.5),
        result: l.result || "pending"
      };
    });
    const totalOdds = Number((Number(slip.totalOdds) || normalizedLegs.reduce((a, l) => a * l.odds, 1)).toFixed(2));
    const title = kind === "admin"
      ? (slip.title || `Admin Tip (${slip.date || currentAiSlipDateKey()})`)
      : `Golden AI Tip (${slip.date || currentAiSlipDateKey()})`;
    const tipsterName = state.profile?.name || state.user.displayName || state.user.username || "Tipster";

    try {
      if (db && fbAuth?.currentUser && !state.user.isLocal) {
        await addDoc(collection(db, "slips"), {
          userId: state.user.uid,
          tipsterId: state.user.uid,
          tipsterName,
          title,
          status: "PENDING",
          totalOdds,
          sourceType: kind,
          sourceDate: slip.date || currentAiSlipDateKey(),
          isSlipOfDay: kind === "admin",
          isAi: kind === "ai",
          approved: true,
          legs: normalizedLegs,
          bookingCodes: slip.bookingCode ? { sportybet_code: slip.bookingCode } : {},
          createdAt: serverTimestamp()
        });
        await syncUserProgressToFirestore({ addPoints: 5, addWins: 0, addSlips: 1 });
        markLiveSync();
        showToast(`${kind === "admin" ? "Admin" : "Golden AI"} slip saved to your account (+5 pts).`);
      } else {
        state.mySlips = [
          {
            id: safeId(`saved_${kind}_${Date.now()}`),
            userId: state.user.uid,
            tipsterName,
            title,
            status: "PENDING",
            totalOdds,
            legs: normalizedLegs,
            createdAt: Date.now()
          },
          ...(state.mySlips || [])
        ].slice(0, 50);
        saveLocalUserData(state.user.uid);
        await submitLeaderboardWin({ username: tipsterName, points: 5, wins: 0, slips: 1 });
        showToast(`${kind === "admin" ? "Admin" : "Golden AI"} slip saved (+5 pts).`);
      }
      logHistory("save", `Saved "${title}"`, `${fmtOdds(totalOdds)}x`);
      render();
    } catch (err) {
      console.error("saveDailyTipSlip failed:", err?.message || err);
      showToast("Save failed: " + (err?.message || "Please try again."));
    }
  },
  setComposeField(field, val) {
    state[field] = val;
  },
  setComposePasteRaw(val) {
    state.composePasteRaw = val;
    const p = parseSlipInput(val, state.composePasteBookie || "SportyBet TZ");
    if (p && p.code) {
      state.composeExtractedCode = p.code;
      state.composeExtractedBookie = p.bookie?.short || state.composePasteBookie || "SportyBet TZ";
      state.composeCodeSb = p.code;
      if (p.bookie?.name) state.composePasteBookie = p.bookie.name;
      state.composeError = "";
    } else if (!String(val || "").trim()) {
      state.composeExtractedCode = "";
      state.composeExtractedBookie = "";
      state.composeCodeSb = "";
      state.composeLoadedSlip = null;
      state.composeError = "";
    }
  },
  setComposePasteBookie(name) {
    state.composePasteBookie = name;
    const p = parseSlipInput(state.composePasteRaw || "", name);
    if (p && p.code) {
      state.composeExtractedCode = p.code;
      state.composeExtractedBookie = p.bookie?.short || name;
      state.composeCodeSb = p.code;
    }
    render();
  },
  async pasteComposeFromClipboard() {
    try {
      const txt = await navigator.clipboard.readText();
      if (!txt || !txt.trim()) return showToast("Clipboard is empty.");
      state.composePasteRaw = txt.trim();
      const p = parseSlipInput(state.composePasteRaw, state.composePasteBookie || "SportyBet TZ");
      if (p && p.code) {
        state.composeExtractedCode = p.code;
        state.composeExtractedBookie = p.bookie?.short || state.composePasteBookie;
        state.composeCodeSb = p.code;
        if (p.bookie?.name) state.composePasteBookie = p.bookie.name;
        state.composeError = "";
        render();
        await actions.loadComposeSlip(false);
        return;
      }
      render();
      showToast("Pasted! Now tap Load Slip.");
    } catch {
      showToast("Long-press the box and tap Paste.");
    }
  },
  async loadComposeSlip(forceRefresh = false) {
    const raw = String(state.composePasteRaw || "").trim();
    const parsed = parseSlipInput(raw, state.composePasteBookie || "SportyBet TZ");
    if (!parsed || !parsed.code) {
      state.composeError = "Paste a valid SportyBet or bookie booking code / link first.";
      render();
      return;
    }
    state.composeExtractedCode = parsed.code;
    state.composeExtractedBookie = parsed.bookie.short;
    state.composePasteBookie = parsed.bookie.name;
    state.composeCodeSb = parsed.code;
    state.composeError = "";

    if (!forceRefresh && parsed.bookie.key === "sportybet") {
      const cached = getCachedSportyBetSlip(parsed.code);
      if (cached && Array.isArray(cached.legs) && cached.legs.length > 0) {
        state.composeLoadedSlip = enrichSlipWithLive(cached, state.liveMatches);
        state.composeLoading = false;
        showToast(`Loaded ${parsed.code} (${cached.legs.length} legs)`);
        render();
        return;
      }
    }

    state.composeLoading = true;
    render();
    try {
      const res = await viewSlipViaBackend({
        db,
        getDoc,
        doc,
        bookie: parsed.bookie,
        code: parsed.code,
        country: parsed.country,
        forceRefresh
      });
      state.composeLoading = false;
      if (!res || !res.ok || !res.slip) {
        state.composeLoadedSlip = null;
        state.composeError = `Auto-read unavailable for ${parsed.bookie.short} ${parsed.code} right now — you can still publish directly with booking code ${parsed.code}!`;
        render();
        return;
      }
      state.composeLoadedSlip = enrichSlipWithLive(res.slip, state.liveMatches);
      state.composeError = "";
      showToast(`Loaded ${parsed.bookie.short} ${parsed.code} (${(res.slip.legs || []).length} legs)`);
      render();
    } catch (err) {
      state.composeLoading = false;
      state.composeLoadedSlip = null;
      state.composeError = `Could not auto-read ${parsed.code} right now — you can still publish directly with booking code ${parsed.code}!`;
      render();
    }
  },
  clearComposeSlip() {
    state.composePasteRaw = "";
    state.composeExtractedCode = "";
    state.composeExtractedBookie = "";
    state.composeCodeSb = "";
    state.composeLoadedSlip = null;
    state.composeLoading = false;
    state.composeError = "";
    render();
  },
  async setDailySlipStatus(slip, status) {
    const id = slip?.id || slip?.date || currentAiSlipDateKey();
    return settleSlip(id, status, slip);
  },
  async refreshAiSlip() {
    await refreshLive(false);
    const ok = await ensureAndSettleGoldenAiSlip(false);
    render();
    showToast(ok ? "Golden AI Slip refreshed" : "Showing latest available AI slip.");
  },
  async regenerateAiSlip() {
    if (!isCurrentUserAdmin()) {
      showToast("Admin access required.");
      return;
    }
    if (state.liveMatches.length === 0) {
      await refreshLive(false);
    }
    const ok = await ensureAndSettleGoldenAiSlip(true);
    render();
    showToast(ok ? "Golden AI Slip regenerated & synced!" : "No fixtures available right now.");
  },
  async requestAdminAccess() {
    if (!state.user || state.user.isLocal || !db || !fbAuth?.currentUser) {
      showToast("Sign in with Google or Phone OTP first.");
      return;
    }
    const uid = fbAuth.currentUser.uid;
    try {
      await setDoc(doc(db, "adminRequests", uid), {
        uid,
        email: String(fbAuth.currentUser.email || state.user.email || "").toLowerCase(),
        username: state.profile?.username || state.profile?.name || deriveAuthUsername(fbAuth.currentUser),
        createdAt: serverTimestamp()
      }, { merge: true });
      state.adminRequestSent = true;
      showToast("Admin request sent!");
      render();
    } catch (error) {
      console.error("adminRequests write failed: " + (error?.message || error));
      showToast("Request failed: " + (error?.message || error));
    }
  },
  async addAdminByEmail(rawEmail) {
    if (!isCurrentUserAdmin()) {
      showToast("Admin access required.");
      return;
    }
    const email = String(rawEmail || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      showToast("Enter a valid email address.");
      return;
    }
    if (!db) return;
    try {
      let targetUid = "";
      let targetName = email;
      const snap = await getDocs(query(collection(db, "profiles"), where("email", "==", email), limit(1)));
      if (!snap.empty) {
        const d = snap.docs[0];
        targetUid = d.id;
        targetName = d.data()?.username || email;
      } else {
        const matchLocal = (state.onlineProfiles || []).find((p) => String(p.email || "").toLowerCase() === email);
        if (matchLocal) {
          targetUid = matchLocal.uid || matchLocal.id;
          targetName = matchLocal.username || email;
        }
      }
      if (!targetUid) {
        showToast("User not found — ask them to sign in once first.");
        return;
      }
      await setDoc(doc(db, "profiles", targetUid), { isAdmin: true, role: "admin" }, { merge: true });
      sendNotification(targetUid, "You are now Admin", "Open Account -> Admin Panel to manage slips & AI picks.", "admin");
      showToast(`${targetName} promoted to Admin`);
      render();
    } catch (error) {
      console.error("addAdminByEmail failed: " + (error?.message || error));
      showToast("Promote failed: " + (error?.message || error));
    }
  },
  async approveAdminRequest(req) {
    if (!isCurrentUserAdmin() || !req?.uid || !db) return;
    try {
      await setDoc(doc(db, "profiles", req.uid), { isAdmin: true, role: "admin" }, { merge: true });
      await deleteDoc(doc(db, "adminRequests", req.uid));
      sendNotification(req.uid, "Admin Request Approved", "You now have Admin Panel access on GOLDENODDS.", "admin");
      showToast(`${req.username || req.email || "User"} approved as Admin`);
      render();
    } catch (error) {
      console.error("approveAdminRequest failed: " + (error?.message || error));
      showToast("Approve failed: " + (error?.message || error));
    }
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
    if (
      btn.classList.contains("side-nav-btn") ||
      btn.classList.contains("nav-btn") ||
      btn.classList.contains("topnav-btn")
    ) {
      btn.classList.toggle("active", active);
    }
  });

  const avatar = document.getElementById("mobile-avatar-btn");
  const sideLabel = document.getElementById("side-account-label");
  const topnavAccountLabel = document.getElementById("topnav-account-label");
  if (state.user) {
    const nm = state.profile?.name || state.user.displayName || state.user.username || "User";
    const initial = nm.trim().charAt(0).toUpperCase() || "U";
    const first = nm.split(" ")[0].slice(0, 14);
    if (avatar) {
      clear(avatar);
      const activeHeaderPhoto = state.profilePhoto || state.profile?.photoURL || state.user.photoURL || "";
      if (activeHeaderPhoto && (activeHeaderPhoto === GOLDEN_AI_AVATAR || activeHeaderPhoto.startsWith("data:image/") || activeHeaderPhoto.startsWith("https://"))) {
        const img = document.createElement("img");
        img.src = activeHeaderPhoto;
        img.alt = nm;
        img.className = "avatar-img";
        img.referrerPolicy = "no-referrer";
        avatar.appendChild(img);
      } else {
        avatar.textContent = initial;
      }
      avatar.title = nm;
    }
    if (sideLabel) sideLabel.textContent = first;
    if (topnavAccountLabel) topnavAccountLabel.textContent = first || "Account";
  } else {
    if (avatar) {
      clear(avatar);
      avatar.appendChild(icon("userRound", 20, "#FFC107", "", 1.7));
      avatar.title = "Account";
    }
    if (sideLabel) sideLabel.textContent = "Account";
    if (topnavAccountLabel) topnavAccountLabel.textContent = "Account";
  }

  const inboxUnread = (state.userNotifications || []).filter((n) => n.read !== true).length;
  const broadcastUnread = state.notifications.filter((n) => (n.createdAt?.toMillis?.() || 0) > state.readNotifsAt).length;
  const unread = inboxUnread + broadcastUnread;
  const unreadLabel = unread > 9 ? "9+" : String(unread);
  const dot = document.getElementById("mobile-notif-dot");
  const dDot = document.getElementById("desktop-notif-dot");
  const sideCount = document.getElementById("side-notif-count");
  if (dot) {
    dot.textContent = unreadLabel;
    dot.classList.toggle("hidden", unread === 0);
  }
  if (dDot) {
    dDot.textContent = unreadLabel;
    dDot.classList.toggle("hidden", unread === 0);
  }
  if (sideCount) sideCount.textContent = unread > 0 ? `(${unread})` : "";

  updateLiveSyncIndicator();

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
  const onlineEl = document.getElementById("right-online");
  const sotdEl = document.getElementById("right-sotd");
  const lbEl = document.getElementById("right-leaderboard");
  const accaEl = document.getElementById("right-acca");
  const liveEl = document.getElementById("right-live");
  const trendEl = document.getElementById("right-trending");
  if (onlineEl) {
    clear(onlineEl);
    onlineEl.appendChild(renderOnlineNowSection(state, actions));
  }
  if (sotdEl) {
    clear(sotdEl);
    sotdEl.appendChild(renderRightSlipOfDayCard(state, actions));
  }
  if (lbEl) {
    clear(lbEl);
    lbEl.appendChild(renderRightLeaderboardCard(state, actions));
  }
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
  const savedChatInput = document.getElementById("match-chat-input");
  const savedChatVal = savedChatInput ? savedChatInput.value : null;
  const savedChatFocused = savedChatInput && document.activeElement === savedChatInput;
  const savedChatStart = savedChatFocused && typeof savedChatInput.selectionStart === "number" ? savedChatInput.selectionStart : null;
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
    const mergedNotifs = [...(state.userNotifications || []), ...(state.notifications || [])]
      .sort((a, b) => (b.createdAt?.toMillis?.() || Number(b.createdAtMs) || 0) - (a.createdAt?.toMillis?.() || Number(a.createdAtMs) || 0));
    sheet.appendChild(
      el("div", { class: "row", style: { marginBottom: "10px", gap: "6px", alignItems: "center" } }, [
        el("h3", { class: "card-title gold", style: { margin: 0, flex: 1 }, text: "Notifications" }),
        mergedNotifs.length > 0
          ? el("button", { class: "btn btn-outline btn-sm", text: "Mark All Read", onClick: () => actions.markAllNotificationsRead() })
          : null,
        el("button", { class: "btn btn-outline btn-sm", text: "Close", onClick: () => { state.modal = null; renderModal(); } })
      ])
    );
    if (mergedNotifs.length === 0) {
      sheet.appendChild(el("p", { class: "sub", text: "No notifications yet - When friend publishes, you'll see it here" }));
    } else {
      mergedNotifs.forEach((n) => {
        const isUnread = n.inbox ? n.read !== true : (n.createdAt?.toMillis?.() || 0) > state.readNotifsAt;
        sheet.appendChild(
          el("div", { class: "sub-item", style: isUnread ? { borderColor: "var(--gold)" } : {} }, [
            el("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center" } }, [
              el("strong", { text: n.title || "GOLDENODDS" }),
              isUnread ? el("span", { class: "badge badge-gold", text: "NEW" }) : null
            ]),
            el("p", { class: "sub", text: n.body || n.message || "" }),
            el("div", { class: "sub", style: { fontSize: "10px" }, text: fmtDate(n.createdAt || n.createdAtMs) })
          ])
        );
      });
    }
  } else if (state.modal === "match-stats") {
    renderMatchStatsModal(sheet, state, actions);
    if (savedChatVal !== null) {
      const nextChatInput = document.getElementById("match-chat-input");
      if (nextChatInput) {
        nextChatInput.value = savedChatVal;
        if (savedChatFocused) {
          try {
            nextChatInput.focus({ preventScroll: true });
            if (savedChatStart !== null && typeof nextChatInput.setSelectionRange === "function") {
              nextChatInput.setSelectionRange(savedChatStart, savedChatStart);
            }
          } catch {}
        }
      }
    }
  } else if (state.modal === "won-slip-zoom") {
    renderWonSlipZoomModal(sheet, state, actions);
  } else if (state.modal === "ai-profile") {
    renderAiProfileModal(sheet, state, actions);
  }
}

function render() {
  const prevScrollY = window.scrollY;
  const active = document.activeElement;
  const focusId = active && active.id ? active.id : null;
  const focusBattleChatVal = focusId === "battle-chat-input" && typeof active.value === "string" ? active.value : null;
  const selStart = active && typeof active.selectionStart === "number" ? active.selectionStart : null;
  const selEnd = active && typeof active.selectionEnd === "number" ? active.selectionEnd : null;

  const main = document.getElementById("main-content");
  if (main) {
    const prevHeight = main.offsetHeight;
    if (prevHeight > 0) main.style.minHeight = `${prevHeight}px`;
    const frag = document.createDocumentFragment();
    try {
      if (state.route === "/") renderHome(frag, state, actions);
      else if (state.route === "/live") renderLive(frag, state, actions);
      else if (state.route === "/paste-slip") renderPasteSlip(frag, state, actions);
      else if (state.route === "/converter") renderConverter(frag, state, actions);
      else if (state.route === "/ranks") renderTipsters(frag, state, actions);
      else if (state.route === "/community") renderCommunity(frag, state, actions);
      else if (state.route === "/battles") renderBattles(frag, state, actions);
      else if (state.route === "/my-slips") renderMySlips(frag, state, actions);
      else if (state.route === "/history") renderTipsHistory(frag, state, actions);
      else if (state.route === "/compose") renderCompose(frag, state, actions);
      else if (state.route === "/admin" || state.route === "/admin/system") renderAdminSystem(frag, state, actions);
      else if (state.route === "/account") renderAccount(frag, state, actions);
      else renderHome(frag, state, actions);
    } catch (renderErr) {
      console.error("Render error on route " + state.route + ":", renderErr);
      frag.textContent = "";
      const errCard = el("div", { class: "card offline-retry-card" }, [
        el("h3", { class: "card-title gold", text: "Unable to load this page" }),
        el("p", { class: "sub", text: "Please check your connection and tap Retry to reload." }),
        el("button", {
          type: "button",
          class: "btn btn-gold btn-sm",
          text: "Tap to Retry",
          onClick: () => actions.retryConnection()
        })
      ]);
      frag.appendChild(errCard);
    }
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
        if (focusBattleChatVal !== null) next.value = focusBattleChatVal;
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

function showUpdateBanner(reg) {
  swWaitingReg = reg || swWaitingReg;
  const banner = document.getElementById("update-banner");
  if (banner) banner.classList.remove("hidden");
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (swReloading) return;
    swReloading = true;
    window.location.reload();
  });
  navigator.serviceWorker.register("/sw.js?v=goldenodds-web-v27").then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) {
      showUpdateBanner(reg);
    }
    reg.addEventListener("updatefound", () => {
      const nw = reg.installing;
      if (!nw) return;
      nw.addEventListener("statechange", () => {
        if (nw.state === "installed" && navigator.serviceWorker.controller) {
          showUpdateBanner(reg);
        }
      });
    });
    reg.update().catch(() => {});
  }).catch(() => {});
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

  document.getElementById("update-refresh-btn")?.addEventListener("click", async () => {
    try {
      if (swWaitingReg?.waiting) {
        swWaitingReg.waiting.postMessage({ type: "SKIP_WAITING" });
        return;
      }
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {}
    window.location.reload();
  });

  const openNotifs = () => {
    state.readNotifsAt = Date.now();
    localStorage.setItem("go_notif_read_at", String(state.readNotifsAt));
    state.modal = "notifications";
    updateHeaderAndNav();
    renderModal();
  };
  document.getElementById("mobile-notif-btn")?.addEventListener("click", openNotifs);
  document.getElementById("desktop-notif-btn")?.addEventListener("click", openNotifs);
  document.getElementById("side-notif-btn")?.addEventListener("click", openNotifs);
  document.getElementById("mobile-avatar-btn")?.addEventListener("click", () => go("/account"));

  document.getElementById("modal-backdrop")?.addEventListener("click", (e) => {
    if (e.target?.id === "modal-backdrop") {
      if (state.modal === "match-stats") detachMatchChatListener();
      state.modal = null;
      renderModal();
    }
  });
}

// ---------- Boot ----------
function init() {
  window.addEventListener("unhandledrejection", (ev) => {
    console.error("Unhandled async error:", ev?.reason?.message || ev?.reason || "unknown");
  });
  wireShellEvents();
  setupInstallPrompt();
  setupNetworkBanner();
  registerServiceWorker();

  const initial = parseRoute(location.pathname);
  state.route = initial.route;
  state.slipRouteParams = initial.slipParams;
  state.activeBattleId = initial.battleId || "";
  updateSeoForRoute(initial.route, initial.slipParams);

  // Restore local session synchronously before first render (zero Firebase Auth calls)
  const savedSession = readLocalSession();
  if (savedSession) applyLocalSessionToState(savedSession);
  render();

  initFirebaseClient().finally(() => {
    attachPublicListeners();
    fetchGlobalLeaderboard();
    if (fbAuth?.currentUser) updatePresence(true);
  });
  refreshLive(false);
  autoSettlePastDailySlips();
  // Lightweight 5s ticker solely to update "Updated Xs ago" text (zero Firestore polling)
  setInterval(() => {
    if (document.visibilityState === "visible" && state.lastSyncAt) {
      updateLiveSyncIndicator();
    }
  }, 5000);
  liveRefreshTimer = setInterval(() => {
    if (document.visibilityState === "visible" && navigator.onLine) {
      refreshLive(false);
      autoSettlePastDailySlips();
      if (fbAuth?.currentUser) updatePresence(true);
    }
  }, 60000);

  // Presence lifecycle: online on return, offline on tab close / hide
  window.addEventListener("pagehide", () => { if (fbAuth?.currentUser) updatePresence(false); });
  window.addEventListener("beforeunload", () => { if (fbAuth?.currentUser) updatePresence(false); });
  document.addEventListener("visibilitychange", () => {
    if (!fbAuth?.currentUser) return;
    if (document.visibilityState === "visible") updatePresence(true);
  });

  // Pull-to-refresh touch gesture at top of scroll
  let pullStartY = 0;
  let pulling = false;
  const pullBar = document.getElementById("pull-refresh-bar");
  const pullLabel = document.getElementById("pull-refresh-label");
  document.addEventListener("touchstart", (e) => {
    if (window.scrollY <= 2 && e.touches && e.touches.length === 1) {
      pullStartY = e.touches[0].clientY;
      pulling = true;
    } else {
      pulling = false;
    }
  }, { passive: true });
  document.addEventListener("touchmove", (e) => {
    if (!pulling || !e.touches || !e.touches[0]) return;
    const dy = e.touches[0].clientY - pullStartY;
    if (dy > 55 && pullBar) {
      pullBar.classList.add("visible");
      if (pullLabel) pullLabel.textContent = dy > 95 ? "Release to refresh" : "Pull to refresh";
    }
  }, { passive: true });
  document.addEventListener("touchend", async (e) => {
    if (!pulling) return;
    pulling = false;
    const endY = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : pullStartY;
    if (endY - pullStartY > 90 && window.scrollY <= 4) {
      if (pullLabel) pullLabel.textContent = "Refreshing live data...";
      await Promise.allSettled([refreshLive(true), fetchGlobalLeaderboard()]);
      if (fbAuth?.currentUser) updatePresence(true);
    }
    if (pullBar) {
      setTimeout(() => pullBar.classList.remove("visible"), 300);
    }
  }, { passive: true });

  if (initial.slipParams) {
    const b = findBookie(initial.slipParams.bookieKey);
    state.pasteBookie = b.name;
    state.pasteRaw = initial.slipParams.code;
    viewPastedSlip(false);
  }
}

init();

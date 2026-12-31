// Golden AI Slip Generator, Auto-Settler, Leaderboard Stats & Won Slip Image Compressor
// Uses real live ESPN fixture data — zero hardcoded demo matches.

export const GOLDEN_AI_UID = "golden-ai-bot";
export const GOLDEN_AI_NAME = "Golden AI";
export const GOLDEN_AI_AVATAR = "/icons/golden-ai-avatar.svg";
export const MAX_WON_SLIP_IMAGE_BYTES = 480 * 1024;
export const MAX_WON_SLIP_IMAGE_CHARS = 680000;

/**
 * Returns the active AI slip date key (YYYY-MM-DD) in East Africa Time (EAT).
 * Rolls over every day at 00:00 EAT.
 */
export function currentAiSlipDateKey(nowMs = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Dar_es_Salaam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date(nowMs));

  const map = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}-${map.day}`;
}

export function yesterdayAiSlipDateKey(nowMs = Date.now()) {
  return currentAiSlipDateKey(nowMs - 86400000);
}

function stableHash(str) {
  let h = 2166136261;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Builds 1 high-confidence market candidate (1.30–1.80) from any fixture in Today's Fixtures.
 * Markets: Favourite to Win, Over 1.5 Goals, or BTTS Yes.
 */
function buildAiPickCandidate(m) {
  const home = String(m?.homeName || m?.homeTeam || "Home").trim();
  const away = String(m?.awayName || m?.awayTeam || "Away").trim();
  const league = String(m?.leagueName || m?.league || "Football").trim();
  const o = m?.odds || {};
  const o1 = Number(o.o1) || 1.85;
  const o2 = Number(o.o2) || 2.85;
  const over25 = Number(o.over25) || 1.88;
  const bttsYes = Number(o.bttsYes) || 1.72;
  const h = stableHash(`${m.fixtureId || m.id}|${home}|${away}`);

  // Derive realistic safe odds in 1.30–1.80 band
  const over15Odds = Number(Math.min(1.62, Math.max(1.30, 1.15 + (over25 - 1.50) * 0.45)).toFixed(2));
  const bttsOdds = Number(Math.min(1.80, Math.max(1.42, bttsYes)).toFixed(2));
  const favOdds = o1 <= o2 ? o1 : o2;
  const favSide = o1 <= o2 ? home : away;
  const favInBand = favOdds >= 1.30 && favOdds <= 1.80;

  let pick = "Over 1.5 Goals";
  let market = "O/U 1.5";
  let odd = over15Odds;
  let reason = `${home} vs ${away} shows strong attacking tempo — solid Over 1.5 Goals spot.`;
  let homeAdvBonus = o1 < o2 ? 4 : 2;

  if (favInBand && (h % 3 !== 2)) {
    pick = `${favSide} to Win`;
    market = "1X2";
    odd = Number(favOdds.toFixed(2));
    homeAdvBonus = o1 <= o2 ? 6 : 3;
    reason = `${favSide} priced as clear favourite (${odd.toFixed(2)}) based on form and ratings.`;
  } else if (bttsYes <= 1.82 && (h % 3 === 1)) {
    pick = "BTTS (Both Teams Score)";
    market = "BTTS";
    odd = bttsOdds;
    homeAdvBonus = 2;
    reason = `Both ${home} and ${away} create steady chances — strong BTTS value.`;
  }

  // Clamp strictly into requested 1.30–1.80 window
  odd = Number(Math.min(1.80, Math.max(1.30, odd)).toFixed(2));
  const baseConf = Math.round(90 - (odd - 1.30) * 34);
  const confidence = Math.min(93, Math.max(66, baseConf + homeAdvBonus + (h % 3)));

  return {
    fixtureId: String(m.fixtureId || m.id || `${home}_${away}`.replace(/\s+/g, "_")),
    eventId: String(m.eventId || ""),
    leagueSlug: String(m.leagueSlug || ""),
    match: `${home} vs ${away}`,
    home,
    away,
    league,
    kickoffEat: String(m.kickoffEat || m.minute || "Today"),
    pick,
    market,
    odd,
    odds: odd,
    confidence,
    reason,
    result: "pending"
  };
}

/**
 * Picks 3–4 safest legs from the EXACT SAME fixtures list as "Today's Fixtures" sidebar.
 * Targets odds 1.30–1.80 per leg and combined odds roughly 3.00–6.00.
 */
export function pickDailyGoldenAiSlip(liveMatches, dateKey = currentAiSlipDateKey()) {
  const allValid = (Array.isArray(liveMatches) ? liveMatches : []).filter(
    (m) => m && (m.homeName || m.homeTeam) && (m.awayName || m.awayTeam)
  );
  if (allValid.length === 0) return null;

  const upcoming = allValid.filter((m) => String(m.status || "").toUpperCase() === "UPCOMING");
  const liveOrUpcoming = allValid.filter((m) => {
    const st = String(m.status || "").toUpperCase();
    return st !== "FT" && st !== "FINISHED";
  });
  const pool = upcoming.length >= 3 ? upcoming : (liveOrUpcoming.length >= 2 ? liveOrUpcoming : allValid);

  const ranked = pool
    .map((m) => buildAiPickCandidate(m))
    .sort((a, b) => (b.confidence - a.confidence) || (a.odd - b.odd));

  // Pick 3–4 legs targeting totalOdds between 3.00 and 6.00
  const selected = [];
  let runningOdds = 1;
  for (const leg of ranked) {
    if (selected.length >= 4) break;
    const nextOdds = runningOdds * leg.odd;
    if (selected.length >= 3 && nextOdds > 6.2) continue;
    selected.push(leg);
    runningOdds = nextOdds;
  }
  if (selected.length === 0) return null;

  const totalOdds = Number(
    selected.reduce((acc, leg) => acc * (Number(leg.odd || leg.odds) || 1), 1).toFixed(2)
  );
  const avgConfidence = Math.round(
    selected.reduce((acc, leg) => acc + (Number(leg.confidence) || 70), 0) / selected.length
  );

  return {
    type: "ai",
    date: dateKey,
    title: "GOLDEN AI TIP OF THE DAY",
    legs: selected.map((l) => ({
      match: l.match,
      pick: l.pick,
      odd: l.odd,
      odds: l.odd,
      market: l.market,
      league: l.league,
      kickoffEat: l.kickoffEat,
      confidence: l.confidence,
      reason: l.reason,
      fixtureId: l.fixtureId,
      result: l.result || "pending"
    })),
    matches: selected,
    totalOdds,
    confidence: avgConfidence,
    status: "pending",
    pointsAwarded: 0,
    settledAt: "",
    createdAt: new Date().toISOString()
  };
}

function normTeamName(name) {
  return String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function evaluateAiLegResult(leg, homeScore, awayScore) {
  const h = Number(homeScore);
  const a = Number(awayScore);
  if (!Number.isFinite(h) || !Number.isFinite(a)) return "pending";
  const total = h + a;
  const pick = String(leg?.pick || leg?.selection || "").toLowerCase().trim();
  const homeNorm = normTeamName(leg?.home || String(leg?.match || "").split(/\s+vs\s+/i)[0]);
  const awayNorm = normTeamName(leg?.away || String(leg?.match || "").split(/\s+vs\s+/i)[1]);
  const pickNorm = normTeamName(pick);

  if (pick.includes("over 1.5")) return total >= 2 ? "won" : "lost";
  if (pick.includes("under 1.5")) return total <= 1 ? "won" : "lost";
  if (pick.includes("over 2.5")) return total >= 3 ? "won" : "lost";
  if (pick.includes("under 2.5")) return total <= 2 ? "won" : "lost";
  if (pick.includes("under 3.5")) return total <= 3 ? "won" : "lost";
  if (pick.includes("btts") || pick.includes("both teams")) {
    if (pick.includes("no")) return (h === 0 || a === 0) ? "won" : "lost";
    return (h >= 1 && a >= 1) ? "won" : "lost";
  }
  if (pick.includes("1x") || pick.includes("home or draw")) return h >= a ? "won" : "lost";
  if (pick.includes("x2") || pick.includes("draw or away")) return a >= h ? "won" : "lost";
  if (pick === "draw" || pick === "x") return h === a ? "won" : "lost";
  if (pick === "1" || pick.includes("home win")) return h > a ? "won" : "lost";
  if (pick === "2" || pick.includes("away win")) return a > h ? "won" : "lost";
  if (pick.includes("to win")) {
    if (homeNorm && pickNorm.includes(homeNorm)) return h > a ? "won" : "lost";
    if (awayNorm && pickNorm.includes(awayNorm)) return a > h ? "won" : "lost";
  }
  return "pending";
}

/**
 * Returns true when a daily slip is older than 24h (or from a prior EAT calendar date).
 */
export function isSlipOlderThan24h(slip, nowMs = Date.now()) {
  if (!slip) return false;
  const dateStr = String(slip.date || String(slip.id || "").replace(/_admin$/, "")).slice(0, 10);
  const todayKey = currentAiSlipDateKey(nowMs);
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && dateStr < todayKey) {
    return true;
  }
  const created = slip.createdAt?.toMillis?.()
    || (typeof slip.createdAt === "number" ? slip.createdAt : Date.parse(slip.createdAt || ""))
    || 0;
  return created > 0 && (nowMs - created) >= 86400000;
}

/**
 * Fetches real finished/live ESPN match scores for a specific YYYY-MM-DD date.
 */
export async function fetchEspnScoresForDate(dateKey) {
  const clean = String(dateKey || "").replace(/-/g, "").slice(0, 8);
  if (!/^\d{8}$/.test(clean)) return [];
  const leagues = ["eng.1", "esp.1", "ita.1", "ger.1", "fra.1", "uefa.champions", "tan.1"];
  const results = [];
  await Promise.allSettled(
    leagues.map(async (slug) => {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
      try {
        const res = await fetch(
          `https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard?dates=${clean}`,
          ctrl ? { signal: ctrl.signal } : undefined
        );
        if (!res.ok) return;
        const json = await res.json();
        const events = Array.isArray(json?.events) ? json.events : [];
        for (const ev of events) {
          const comp = ev?.competitions?.[0];
          const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
          const home = competitors.find((c) => c.homeAway === "home") || competitors[0];
          const away = competitors.find((c) => c.homeAway === "away") || competitors[1];
          const stName = String(ev?.status?.type?.name || comp?.status?.type?.name || "").toUpperCase();
          const completed = Boolean(ev?.status?.type?.completed || stName.includes("FINAL") || stName.includes("FULL_TIME"));
          if (!home || !away) continue;
          const hs = Number(home.score);
          const as = Number(away.score);
          if (!completed || !Number.isFinite(hs) || !Number.isFinite(as)) continue;
          results.push({
            fixtureId: String(ev.id || ""),
            id: String(ev.id || ""),
            homeName: home.team?.displayName || home.team?.name || "",
            awayName: away.team?.displayName || away.team?.name || "",
            homeScore: hs,
            awayScore: as,
            status: "FT"
          });
        }
      } catch {} finally {
        if (timer) clearTimeout(timer);
      }
    })
  );
  return results;
}

/**
 * Evaluates a daily slip (Golden AI or Admin) against live/finished scores.
 * Supports both `legs` and `matches` arrays and matches by fixtureId or team names.
 * When `forceExpireAfter24h` is true, ensures no slip stays PENDING beyond 24h.
 * Returns { changed, slip, pointsDelta, becameSettled }.
 */
export function settleGoldenAiSlip(aiSlip, liveMatches, options = {}) {
  const forceExpireAfter24h = Boolean(options?.forceExpireAfter24h);
  const nowMs = Number(options?.nowMs) || Date.now();
  const sourceLegs = Array.isArray(aiSlip?.matches) && aiSlip.matches.length > 0
    ? aiSlip.matches
    : (Array.isArray(aiSlip?.legs) ? aiSlip.legs : []);
  if (!aiSlip || sourceLegs.length === 0) {
    return { changed: false, slip: aiSlip, pointsDelta: 0, becameSettled: false };
  }
  const byFixture = new Map();
  const byPair = new Map();
  for (const m of Array.isArray(liveMatches) ? liveMatches : []) {
    if (m?.fixtureId) byFixture.set(String(m.fixtureId), m);
    if (m?.id) byFixture.set(String(m.id), m);
    const pairKey = `${normTeamName(m?.homeName || m?.homeTeam)}__${normTeamName(m?.awayName || m?.awayTeam)}`;
    if (pairKey !== "__") byPair.set(pairKey, m);
  }

  let changed = false;
  let allSettled = true;
  let anyLost = false;
  let anyWon = false;

  const nextLegs = sourceLegs.map((leg) => {
    const legHome = leg?.home || String(leg?.match || "").split(/\s+vs\s+/i)[0] || "";
    const legAway = leg?.away || String(leg?.match || "").split(/\s+vs\s+/i)[1] || "";
    const pairKey = `${normTeamName(legHome)}__${normTeamName(legAway)}`;
    const live = (leg?.fixtureId ? byFixture.get(String(leg.fixtureId)) : null) || (pairKey !== "__" ? byPair.get(pairKey) : null);
    const st = String(live?.status || "").toUpperCase();
    if (!live || (st !== "FT" && st !== "FINISHED")) {
      if (leg.result === "won" || leg.result === "lost") {
        if (leg.result === "lost") anyLost = true;
        if (leg.result === "won") anyWon = true;
        return leg;
      }
      if (forceExpireAfter24h) {
        changed = true;
        return { ...leg, result: "void" };
      }
      allSettled = false;
      return leg;
    }
    const res = evaluateAiLegResult({ ...leg, home: legHome, away: legAway }, live.homeScore, live.awayScore);
    const nextScore = `${live.homeScore} - ${live.awayScore}`;
    if (res === "pending") {
      if (leg.result === "won" || leg.result === "lost") {
        if (leg.result === "lost") anyLost = true;
        if (leg.result === "won") anyWon = true;
        return leg;
      }
      if (forceExpireAfter24h) {
        changed = true;
        return { ...leg, result: "void", finalScore: nextScore };
      }
      allSettled = false;
      return leg;
    }
    if (leg.result !== res || leg.finalScore !== nextScore) changed = true;
    if (res === "lost") anyLost = true;
    if (res === "won") anyWon = true;
    return { ...leg, result: res, finalScore: nextScore };
  });

  const currentStatus = String(aiSlip.status || "pending").toLowerCase();
  let nextStatus = currentStatus;
  let pointsDelta = 0;
  let becameSettled = false;

  if (allSettled && !forceExpireAfter24h && currentStatus === "pending") {
    // Only auto-settle when every leg has a confirmed real final score; never auto-mark unverified slips as LOST.
    nextStatus = anyLost ? "lost" : (anyWon ? "won" : "pending");
    if (nextStatus !== "pending") {
      pointsDelta = nextStatus === "won" ? 10 : -2;
      becameSettled = true;
      changed = true;
    }
  }

  return {
    changed,
    becameSettled,
    pointsDelta,
    slip: {
      ...aiSlip,
      legs: nextLegs,
      matches: nextLegs,
      status: nextStatus,
      pointsAwarded: becameSettled ? pointsDelta : (Number(aiSlip.pointsAwarded) || 0),
      settledAt: becameSettled ? new Date(nowMs).toISOString() : (aiSlip.settledAt || "")
    }
  };
}

/**
 * Returns true when current EAT clock hour is >= 06:00 (for Admin settlement reminders).
 */
export function isPastSixAmEat(nowMs = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Dar_es_Salaam",
    hour: "2-digit",
    hour12: false
  }).formatToParts(new Date(nowMs));
  const hourStr = parts.find((p) => p.type === "hour")?.value || "0";
  return Number(hourStr) >= 6;
}

/**
 * Returns a clean YYYY-MM-DD date key from a slip doc or its createdAt timestamp.
 */
export function extractSlipDateKey(slip) {
  if (!slip) return "";
  const rawDate = String(slip.date || "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return rawDate;
  const idClean = String(slip.id || "").replace(/_(admin|ai)$/i, "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(idClean)) return idClean;
  const ms = slip.createdAt?.toMillis?.()
    || (typeof slip.createdAt === "number" ? slip.createdAt : Date.parse(slip.createdAt || ""))
    || (typeof slip.createdAt?.seconds === "number" ? slip.createdAt.seconds * 1000 : 0);
  if (ms > 0) return currentAiSlipDateKey(ms);
  return currentAiSlipDateKey();
}

/**
 * Merges Firestore dailySlips, aiSlips, adminSlips, and public slips (isSlipOfDay/isAi)
 * into a unified, deduplicated Tips History array sorted newest date first.
 */
export function mergeAllTipsHistory({ dailySlipsList = [], aiHistorySlips = [], adminSlipsList = [], publicSlips = [] } = {}) {
  const byKey = new Map();

  const statusRank = (s) => {
    const st = String(s || "pending").toLowerCase();
    if (st === "won" || st === "lost" || st === "void") return 2;
    return 1;
  };

  const upsert = (raw, forcedKind) => {
    if (!raw) return;
    const legs = Array.isArray(raw.legs) && raw.legs.length > 0
      ? raw.legs
      : (Array.isArray(raw.matches) ? raw.matches : []);
    if (legs.length === 0) return;

    const kind = forcedKind
      || (raw.type === "admin" || String(raw.id || "").endsWith("_admin") || (raw.isSlipOfDay && !raw.isAi) ? "admin" : "ai");
    const dateKey = extractSlipDateKey(raw);
    if (!dateKey) return;
    const mergeKey = `${kind}_${dateKey}`;
    const docId = String(raw.id || (kind === "admin" ? `${dateKey}_admin` : dateKey));
    const normStatus = String(raw.status || "pending").toLowerCase();
    const safeStatus = ["won", "lost", "void", "pending"].includes(normStatus) ? normStatus : "pending";
    const totalOdds = Number(raw.totalOdds) || legs.reduce((a, l) => a * (Number(l.odd || l.odds) || 1), 1);

    const normalized = {
      ...raw,
      id: docId,
      _kind: kind,
      _date: dateKey,
      type: kind,
      date: dateKey,
      legs,
      matches: legs,
      totalOdds: Number(totalOdds.toFixed(2)),
      status: safeStatus,
      slipId: raw.slipId || (raw.collection === "slips" ? raw.id : "")
    };

    const prev = byKey.get(mergeKey);
    if (!prev) {
      byKey.set(mergeKey, normalized);
      return;
    }
    // Prefer settled doc over pending, and keep firestore slipId / bookingCode / settledAt if present
    const prevRank = statusRank(prev.status);
    const nextRank = statusRank(normalized.status);
    const winner = nextRank >= prevRank ? { ...prev, ...normalized } : { ...normalized, ...prev };
    if (!winner.slipId) winner.slipId = prev.slipId || normalized.slipId || "";
    if (!winner.bookingCode) winner.bookingCode = prev.bookingCode || normalized.bookingCode || "";
    if (!winner.tipsterName) winner.tipsterName = prev.tipsterName || normalized.tipsterName || (kind === "ai" ? GOLDEN_AI_NAME : "Admin");
    if (!winner.title) winner.title = prev.title || normalized.title || (kind === "ai" ? "GOLDEN AI TIP OF THE DAY" : "Admin Tip of the Day");
    if (nextRank === prevRank && prev.settledAt && !normalized.settledAt) winner.settledAt = prev.settledAt;
    if (winner.legs.length < prev.legs.length) winner.legs = prev.legs;
    byKey.set(mergeKey, winner);
  };

  // Seed order: public slips first, then daily/ai/admin collections (more specific wins on tie)
  for (const s of Array.isArray(publicSlips) ? publicSlips : []) {
    if (s && (s.isSlipOfDay === true || s.isAi === true)) {
      upsert({ ...s, collection: "slips", slipId: s.id }, s.isAi ? "ai" : "admin");
    }
  }
  for (const s of Array.isArray(dailySlipsList) ? dailySlipsList : []) {
    upsert(s);
  }
  for (const s of Array.isArray(aiHistorySlips) ? aiHistorySlips : []) {
    upsert(s, "ai");
  }
  for (const s of Array.isArray(adminSlipsList) ? adminSlipsList : []) {
    upsert(s, "admin");
  }

  return Array.from(byKey.values()).sort(
    (a, b) => String(b._date || "").localeCompare(String(a._date || "")) || (a._kind === "admin" ? -1 : 1)
  );
}

/**
 * Computes live W / L / P / VOID record, Win Rate %, Total Points & Last 5 form.
 */
export function computeDailySlipRecord(slipsList) {
  const list = [...(Array.isArray(slipsList) ? slipsList : [])]
    .sort((a, b) => String(b._date || b.date || "").localeCompare(String(a._date || a.date || "")));
  let won = 0;
  let lost = 0;
  let pending = 0;
  let voidCount = 0;
  const last5 = [];
  for (const s of list) {
    const st = String(s?.status || "pending").toLowerCase();
    if (st === "won") {
      won += 1;
      if (last5.length < 5) last5.push("W");
    } else if (st === "lost") {
      lost += 1;
      if (last5.length < 5) last5.push("L");
    } else if (st === "void") {
      voidCount += 1;
      if (last5.length < 5) last5.push("V");
    } else {
      pending += 1;
    }
  }
  const settled = won + lost;
  const winRate = settled > 0 ? Math.round((won / settled) * 100) : 0;
  const points = Math.max(0, won * 10 - lost * 2);
  return { total: list.length, won, lost, pending, voidCount, settled, winRate, points, last5 };
}

/**
 * Computes Golden AI Profile stats from cached daily AI slips & leaderboard doc.
 */
export function computeAiProfileStats(aiHistorySlips, aiLeaderboardEntry) {
  const list = [...(Array.isArray(aiHistorySlips) ? aiHistorySlips : [])]
    .filter((s) => s && s.date)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const settled = list.filter((s) => s.status === "won" || s.status === "lost");
  const wonSlips = settled.filter((s) => s.status === "won");
  const totalSlips = Math.max(list.length, Number(aiLeaderboardEntry?.slips) || 0);
  const wins = Math.max(wonSlips.length, Number(aiLeaderboardEntry?.wins) || 0);
  const winRate = settled.length > 0 ? Math.round((wonSlips.length / settled.length) * 100) : 0;
  const bestSlipOdds = wonSlips.reduce((best, s) => Math.max(best, Number(s.totalOdds) || 0), 0);

  let streakCount = 0;
  let streakType = "";
  for (const s of settled) {
    if (!streakType) {
      streakType = s.status;
      streakCount = 1;
    } else if (s.status === streakType) {
      streakCount += 1;
    } else {
      break;
    }
  }

  const last5 = settled.slice(0, 5).map((s) => (s.status === "won" ? "W" : "L"));
  const currentStreak =
    streakCount > 0 ? `${streakCount}${streakType === "won" ? "W" : "L"}` : "—";

  return {
    totalSlips,
    wonCount: wins,
    lostCount: Math.max(0, settled.length - wonSlips.length),
    winRate,
    bestSlipOdds,
    currentStreak,
    last5,
    points: Math.max(0, Math.round(Number(aiLeaderboardEntry?.points) || 0))
  };
}

/**
 * Compresses an uploaded Won Slip screenshot to JPEG base64 under 500KB.
 */
export function compressWonSlipImage(file, maxBytes = MAX_WON_SLIP_IMAGE_BYTES) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error("Please pick a screenshot image."));
    if (!String(file.type || "").startsWith("image/")) {
      return reject(new Error("Only image files are supported."));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid screenshot image."));
      img.onload = () => {
        const origW = img.naturalWidth || img.width || 800;
        const origH = img.naturalHeight || img.height || 1000;
        let maxSide = 1280;
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");

        while (maxSide >= 420) {
          const scale = Math.min(1, maxSide / Math.max(origW, origH));
          canvas.width = Math.max(1, Math.round(origW * scale));
          canvas.height = Math.max(1, Math.round(origH * scale));
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          for (let q = 0.84; q >= 0.34; q -= 0.12) {
            const dataUrl = canvas.toDataURL("image/jpeg", Number(q.toFixed(2)));
            const bytes = Math.ceil((dataUrl.split(",")[1] || "").length * 0.75);
            if (bytes <= maxBytes && dataUrl.length <= MAX_WON_SLIP_IMAGE_CHARS) {
              return resolve(dataUrl);
            }
          }
          maxSide = Math.round(maxSide * 0.78);
        }
        reject(new Error("Screenshot is too large even after compression (max 500KB)."));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

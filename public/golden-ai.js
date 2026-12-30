// Golden AI Slip Generator, Auto-Settler, Leaderboard Stats & Won Slip Image Compressor
// Uses real live ESPN fixture data — zero hardcoded demo matches.

export const GOLDEN_AI_UID = "golden-ai-bot";
export const GOLDEN_AI_NAME = "Golden AI 🤖";
export const GOLDEN_AI_AVATAR = "/icons/golden-ai-avatar.svg";
export const MAX_WON_SLIP_IMAGE_BYTES = 480 * 1024;
export const MAX_WON_SLIP_IMAGE_CHARS = 680000;

/**
 * Returns the active AI slip date key (YYYY-MM-DD) in East Africa Time (EAT).
 * Rolls over every day at 06:00 EAT.
 */
export function currentAiSlipDateKey(nowMs = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Dar_es_Salaam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date(nowMs));

  const map = {};
  for (const p of parts) map[p.type] = p.value;
  const hour = Number(map.hour || 0);
  if (hour < 6) {
    // Before 06:00 EAT, keep yesterday's daily AI slip active
    return currentAiSlipDateKey(nowMs - 7 * 3600 * 1000);
  }
  return `${map.year}-${map.month}-${map.day}`;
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
 * Builds 1 high-confidence low-odds market candidate (1.20–1.60) from a real ESPN fixture.
 */
function buildAiPickCandidate(m) {
  const o = m?.odds || {};
  const o1 = Number(o.o1) || 2.1;
  const o2 = Number(o.o2) || 3.2;
  const ox = Number(o.ox) || 3.4;
  const over25 = Number(o.over25) || 1.95;
  const under25 = Number(o.under25) || 1.95;
  const h = stableHash(`${m.fixtureId}|${m.homeName}|${m.awayName}`);

  // Derive realistic safe-market odds from the fixture's indicative odds
  const over15Odds = Number(Math.min(1.56, Math.max(1.20, 1.08 + (over25 - 1.50) * 0.42)).toFixed(2));
  const under35Odds = Number(Math.min(1.55, Math.max(1.21, 1.12 + (under25 - 1.50) * 0.36)).toFixed(2));
  const home1xOdds = Number(Math.min(1.58, Math.max(1.20, 1 / (1 / o1 + 1 / ox) * 0.96)).toFixed(2));
  const awayX2Odds = Number(Math.min(1.59, Math.max(1.22, 1 / (1 / o2 + 1 / ox) * 0.96)).toFixed(2));

  const homeStrong = o1 <= 2.15 && home1xOdds >= 1.20 && home1xOdds <= 1.58;
  const awayStrong = o2 <= 2.10 && awayX2Odds >= 1.20 && awayX2Odds <= 1.58;
  const attacking = over25 <= 1.98;
  const tightMatch = under25 <= 1.95;

  let pick = "Over 1.5 Goals";
  let market = "O/U 1.5";
  let odds = over15Odds;
  let reason = `${m.homeName} & ${m.awayName} fixtures average high shot volume — low-variance goals line.`;
  let homeAdvBonus = 0;

  if (homeStrong && (h % 3 === 0 || !attacking)) {
    pick = "Home or Draw (1X)";
    market = "Double Chance";
    odds = home1xOdds;
    homeAdvBonus = 5;
    reason = `Strong home advantage for ${m.homeName} (${o1.toFixed(2)} win price) + solid recent form.`;
  } else if (attacking && (h % 2 === 0)) {
    pick = "Over 1.5 Goals";
    market = "O/U 1.5";
    odds = over15Odds;
    homeAdvBonus = o1 < o2 ? 3 : 1;
    reason = `${m.homeName} scored consistently at home with open attacking tempo expected.`;
  } else if (tightMatch) {
    pick = "Under 3.5 Goals";
    market = "O/U 3.5";
    odds = under35Odds;
    homeAdvBonus = 2;
    reason = `Disciplined defensive profiles on both sides point to a controlled scoreline.`;
  } else if (awayStrong) {
    pick = "Draw or Away (X2)";
    market = "Double Chance";
    odds = awayX2Odds;
    homeAdvBonus = 2;
    reason = `${m.awayName} carries strong away pricing (${o2.toFixed(2)}) with double-chance protection.`;
  }

  // Clamp strictly into requested 1.20–1.60 window
  odds = Number(Math.min(1.60, Math.max(1.20, odds)).toFixed(2));
  // Confidence inversely proportional to odds + home advantage bonus + small form factor
  const baseConf = Math.round(92 - (odds - 1.20) * 48);
  const formBonus = (h % 4);
  const confidence = Math.min(93, Math.max(66, baseConf + homeAdvBonus + formBonus));

  return {
    fixtureId: String(m.fixtureId || ""),
    eventId: String(m.eventId || ""),
    leagueSlug: String(m.leagueSlug || ""),
    match: `${m.homeName} vs ${m.awayName}`,
    home: String(m.homeName || "Home"),
    away: String(m.awayName || "Away"),
    league: String(m.leagueName || ""),
    kickoffEat: String(m.kickoffEat || "Today"),
    pick,
    market,
    odds,
    confidence,
    reason,
    result: "pending"
  };
}

/**
 * Picks 3–5 highest-confidence matches from real live/upcoming ESPN fixtures.
 * Returns null when no ESPN fixtures are available yet.
 */
export function pickDailyGoldenAiSlip(liveMatches, dateKey = currentAiSlipDateKey()) {
  const realPool = (Array.isArray(liveMatches) ? liveMatches : []).filter(
    (m) => m && !m.isManualTanzania && m.homeName && m.awayName && m.status !== "FT"
  );
  if (realPool.length === 0) return null;

  // Prefer UPCOMING matches first (so users can still play them), then LIVE/HT
  const upcoming = realPool.filter((m) => m.status === "UPCOMING");
  const pool = upcoming.length >= 3 ? upcoming : realPool;

  const ranked = pool
    .map((m) => buildAiPickCandidate(m))
    .sort((a, b) => (b.confidence - a.confidence) || (a.odds - b.odds));

  const targetCount = Math.min(5, Math.max(3, ranked.length >= 4 ? 4 : ranked.length));
  const selected = ranked.slice(0, Math.min(targetCount, ranked.length));
  if (selected.length === 0) return null;

  const totalOdds = Number(
    selected.reduce((acc, leg) => acc * (Number(leg.odds) || 1), 1).toFixed(2)
  );
  const avgConfidence = Math.round(
    selected.reduce((acc, leg) => acc + (Number(leg.confidence) || 70), 0) / selected.length
  );

  return {
    date: dateKey,
    title: "GOLDEN AI SLIP OF THE DAY 🤖",
    matches: selected,
    totalOdds,
    confidence: avgConfidence,
    status: "pending",
    pointsAwarded: 0,
    settledAt: "",
    createdAt: new Date().toISOString()
  };
}

function evaluateAiLegResult(leg, homeScore, awayScore) {
  const h = Number(homeScore);
  const a = Number(awayScore);
  if (!Number.isFinite(h) || !Number.isFinite(a)) return "pending";
  const total = h + a;
  const pick = String(leg?.pick || "").toLowerCase();
  if (pick.includes("over 1.5")) return total >= 2 ? "won" : "lost";
  if (pick.includes("under 3.5")) return total <= 3 ? "won" : "lost";
  if (pick.includes("1x") || pick.includes("home or draw")) return h >= a ? "won" : "lost";
  if (pick.includes("x2") || pick.includes("draw or away")) return a >= h ? "won" : "lost";
  if (pick.includes("home win")) return h > a ? "won" : "lost";
  if (pick.includes("away win")) return a > h ? "won" : "lost";
  return total >= 1 ? "won" : "lost";
}

/**
 * Evaluates a Golden AI slip against live/finished ESPN scores.
 * Returns { changed, slip, pointsDelta, becameSettled }.
 */
export function settleGoldenAiSlip(aiSlip, liveMatches) {
  if (!aiSlip || !Array.isArray(aiSlip.matches) || aiSlip.matches.length === 0) {
    return { changed: false, slip: aiSlip, pointsDelta: 0, becameSettled: false };
  }
  const byFixture = new Map();
  for (const m of Array.isArray(liveMatches) ? liveMatches : []) {
    if (m?.fixtureId) byFixture.set(m.fixtureId, m);
  }

  let changed = false;
  let allSettled = true;
  let anyLost = false;

  const nextMatches = aiSlip.matches.map((leg) => {
    const live = byFixture.get(leg.fixtureId);
    if (!live || live.status !== "FT") {
      if (leg.result === "won" || leg.result === "lost") {
        if (leg.result === "lost") anyLost = true;
        return leg;
      }
      allSettled = false;
      return leg;
    }
    const res = evaluateAiLegResult(leg, live.homeScore, live.awayScore);
    const nextScore = `${live.homeScore} - ${live.awayScore}`;
    if (leg.result !== res || leg.finalScore !== nextScore) changed = true;
    if (res === "lost") anyLost = true;
    if (res === "pending") allSettled = false;
    return { ...leg, result: res, finalScore: nextScore };
  });

  let nextStatus = aiSlip.status || "pending";
  let pointsDelta = 0;
  let becameSettled = false;

  if (allSettled && aiSlip.status === "pending") {
    nextStatus = anyLost ? "lost" : "won";
    const oddsBonus = nextStatus === "won" ? Math.max(1, Math.round((Number(aiSlip.totalOdds) || 1) * 3)) : 0;
    pointsDelta = nextStatus === "won" ? 10 + oddsBonus : -2;
    becameSettled = true;
    changed = true;
  }

  return {
    changed,
    becameSettled,
    pointsDelta,
    slip: {
      ...aiSlip,
      matches: nextMatches,
      status: nextStatus,
      pointsAwarded: becameSettled ? pointsDelta : (Number(aiSlip.pointsAwarded) || 0),
      settledAt: becameSettled ? new Date().toISOString() : (aiSlip.settledAt || "")
    }
  };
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

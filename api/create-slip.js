// Vercel Serverless Function: Create a NEW SportyBet share code from edited legs.
// Security: MBC_API_KEY MUST stay strictly in Vercel server env vars — NEVER in frontend or VITE_.
// Note: This creates a booking code only. GOLDENODDS never places bets or handles user funds.

const ALLOWED_ORIGIN = "https://www.goldenodds.co.tz";
const ALLOWED_COUNTRIES = new Set(["tz", "ng", "gh", "ke", "ug", "zm"]);
const MBC_BASE = "https://api.managebetcodes.app/v1";
const RATE_LIMIT_MS = 5000;

// Per-user / per-IP in-memory cooldown (1 create per 5 seconds)
const lastCreateByKey = new Map();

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
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-User-Id");
}

function getClientKey(req) {
  const userId = String(req.headers?.["x-user-id"] || req.body?.userId || "").trim();
  const ip = String(req.headers?.["x-forwarded-for"] || "")
    .split(",")[0]
    .trim() || "anon";
  return userId ? `u:${userId}` : `ip:${ip}`;
}

function normTeam(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/\b(fc|sc|cf|ac|cp|utd|united|city)\b/g, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

function dayKey(iso) {
  const s = String(iso || "").trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : "";
}

export function mapMarketToMbc(rawMarket, rawPick) {
  const m = String(rawMarket || "").trim();
  const p = String(rawPick || "").trim();
  const ml = m.toLowerCase();
  const pl = p.toLowerCase();
  const combined = `${m} ${p}`.toLowerCase();

  // Over/Under (e.g. "Over 1.5", "Over/Under" + "Over 2.5", "Under 3.5")
  const ouMatch = combined.match(/\b(over|under)\s*(\d+(?:\.\d+)?)\b/);
  if (ouMatch) {
    const side = ouMatch[1] === "over" ? "Over" : "Under";
    return { market: "Over/Under", outcome: `${side} ${ouMatch[2]}` };
  }

  // Double Chance
  if (ml.includes("double") || ml === "dc" || /\b(1x|x2|12)\b/.test(pl)) {
    if (pl.includes("1x") || (pl.includes("home") && pl.includes("draw"))) {
      return { market: "Double Chance", outcome: "1X" };
    }
    if (pl.includes("x2") || (pl.includes("draw") && pl.includes("away"))) {
      return { market: "Double Chance", outcome: "X2" };
    }
    if (pl.includes("12") || (pl.includes("home") && pl.includes("away"))) {
      return { market: "Double Chance", outcome: "12" };
    }
    return { market: "Double Chance", outcome: p || "1X" };
  }

  // BTTS / GG-NG
  if (ml.includes("both teams") || ml.includes("btts") || ml.includes("gg")) {
    const yes = pl.includes("yes") || pl === "gg" || pl === "y";
    return { market: "Both Teams To Score", outcome: yes ? "Yes" : "No" };
  }

  // 1X2 (default)
  if (
    ml.includes("1x2") ||
    ml.includes("match result") ||
    ml.includes("full time") ||
    ml.includes("winner") ||
    ml === ""
  ) {
    if (pl === "1" || pl.includes("home") || pl.includes("win (1)")) {
      return { market: "1X2", outcome: "1" };
    }
    if (pl === "x" || pl.includes("draw")) {
      return { market: "1X2", outcome: "X" };
    }
    if (pl === "2" || pl.includes("away") || pl.includes("win (2)")) {
      return { market: "1X2", outcome: "2" };
    }
  }

  return { market: m || "1X2", outcome: p || "1" };
}

function normalizeLegTeams(leg) {
  let home = String(leg.home || leg.homeTeam || "").trim();
  let away = String(leg.away || leg.awayTeam || "").trim();
  const title = String(leg.matchTitle || "").trim();
  if ((!home || !away) && title.includes(" vs ")) {
    const parts = title.split(/\s+vs\s+/i);
    if (!home) home = parts[0]?.trim() || "";
    if (!away) away = parts[1]?.trim() || "";
  }
  const display = title || (home && away ? `${home} vs ${away}` : "Match");
  return { home, away, display };
}

async function resolveMissingEventIds(legs, apiKey, country) {
  const missing = legs
    .map((leg, idx) => ({ leg, idx }))
    .filter(({ leg }) => !String(leg.sportybetEventId || leg.eventId || leg.matchId || "").trim());

  if (!missing.length) return legs;

  const queries = missing.map(({ leg }) => normalizeLegTeams(leg).display);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${MBC_BASE}/events/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": apiKey
      },
      body: JSON.stringify({
        bookmaker: "sportybet",
        country,
        queries
      }),
      signal: controller.signal
    });
    const text = await res.text();
    console.log("[create-slip] events/search status:", res.status, "len:", text.length);
    if (!res.ok) return legs;
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      return legs;
    }

    const groups = Array.isArray(json?.results)
      ? json.results
      : Array.isArray(json?.events)
      ? [json.events]
      : Array.isArray(json?.data)
      ? json.data
      : [];

    const updated = legs.map((l) => ({ ...l }));
    missing.forEach(({ leg, idx }, qPos) => {
      const { home, away } = normalizeLegTeams(leg);
      const nh = normTeam(home);
      const na = normTeam(away);
      const targetDay = dayKey(leg.kickoff || leg.kickoffIso);

      const poolRaw = groups[qPos]?.events || groups[qPos] || [];
      const pool = Array.isArray(poolRaw) ? poolRaw : groups.flat();
      const match = pool.find((ev) => {
        if (!ev || typeof ev !== "object") return false;
        const eh = normTeam(ev.home || ev.homeTeam || ev.homeTeamName);
        const ea = normTeam(ev.away || ev.awayTeam || ev.awayTeamName);
        const teamsOk =
          (nh && na && eh && ea && (eh.includes(nh) || nh.includes(eh)) && (ea.includes(na) || na.includes(ea)));
        if (!teamsOk) return false;
        const evDay = dayKey(ev.kickoff || ev.startTime || ev.estimateStartTime);
        return !targetDay || !evDay || evDay === targetDay;
      }) || pool[0];

      const foundId = String(match?.event_id || match?.eventId || match?.id || "").trim();
      if (foundId) {
        updated[idx].eventId = foundId;
        updated[idx].sportybetEventId = foundId;
      }
    });
    return updated;
  } catch (e) {
    console.log("[create-slip] events/search error:", e?.message || e);
    return legs;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  setCors(res, req.headers?.origin);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  if (req.method !== "POST") {
    return res.status(405).json({ success: false, reason: "method_not_allowed" });
  }

  // Rate limit: 1 create per 5 seconds per user / IP
  const clientKey = getClientKey(req);
  const now = Date.now();
  const prev = lastCreateByKey.get(clientKey) || 0;
  if (now - prev < RATE_LIMIT_MS) {
    const waitSec = Math.ceil((RATE_LIMIT_MS - (now - prev)) / 1000);
    return res.status(429).json({
      success: false,
      reason: "rate_limited",
      retryAfterSec: waitSec,
      message: "Tafadhali subiri..."
    });
  }

  const apiKey = String(process.env.MBC_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(503).json({
      success: false,
      reason: "missing_api_key",
      message: "MBC_API_KEY is not configured in Vercel server environment variables."
    });
  }

  const rawLegs = Array.isArray(req.body?.legs) ? req.body.legs : [];
  if (!rawLegs.length || rawLegs.length > 30) {
    return res.status(400).json({
      success: false,
      reason: "invalid_legs",
      message: "Please provide between 1 and 30 valid legs."
    });
  }

  const rawCountry = String(req.body?.country || "tz").toLowerCase().trim();
  const country = ALLOWED_COUNTRIES.has(rawCountry) ? rawCountry : "tz";
  const originalCode = String(req.body?.originalCode || "").toUpperCase().replace(/[^A-Z0-9_-]/g, "");

  // Record cooldown timestamp only for valid booking attempts
  lastCreateByKey.set(clientKey, now);

  // Step 1: Resolve any missing SportyBet event IDs via MBC events/search
  const resolvedLegs = await resolveMissingEventIds(rawLegs, apiKey, country);

  // Verify every leg has an event_id before booking
  const missingLeg = resolvedLegs.find(
    (l) => !String(l.sportybetEventId || l.eventId || l.matchId || "").trim()
  );
  if (missingLeg) {
    const failed = normalizeLegTeams(missingLeg).display;
    return res.status(200).json({
      success: false,
      reason: "Could not match event on SportyBet (game may have started or been renamed)",
      failedLeg: failed
    });
  }

  // Step 2: Build picks array with normalized MBC market/outcome mappings
  const picks = resolvedLegs.map((leg) => {
    const { market, outcome } = mapMarketToMbc(leg.market, leg.pick || leg.outcome);
    const eventId = String(leg.sportybetEventId || leg.eventId || leg.matchId).trim();
    const oddsNum = Number(leg.odds);
    return {
      event_id: eventId,
      market,
      outcome,
      odds: Number.isFinite(oddsNum) && oddsNum >= 1.01 ? Number(oddsNum.toFixed(2)) : undefined
    };
  });

  // Step 3: Call MBC /book API to generate a brand-new SportyBet share code
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const bookRes = await fetch(`${MBC_BASE}/book`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": apiKey
      },
      body: JSON.stringify({
        bookmaker: "sportybet",
        country,
        picks
      }),
      signal: controller.signal
    });
    const text = await bookRes.text();
    console.log(
      "[create-slip] book status:",
      bookRes.status,
      "originalCode:",
      originalCode,
      "snippet:",
      text.slice(0, 300).replace(/\s+/g, " ")
    );

    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      return res.status(200).json({
        success: false,
        reason: "Odds changed, game started, or market closed",
        failedLeg: normalizeLegTeams(resolvedLegs[0]).display
      });
    }

    const newCode = String(
      json?.code || json?.shareCode || json?.data?.code || json?.data?.shareCode || ""
    )
      .toUpperCase()
      .trim();

    if (!bookRes.ok || !newCode) {
      const failedList = Array.isArray(json?.failedLegs)
        ? json.failedLegs
        : Array.isArray(json?.failed_legs)
        ? json.failed_legs
        : [];
      const firstFailed = failedList[0];
      const failedLegName =
        String(
          json?.failedLeg ||
            (typeof firstFailed === "string"
              ? firstFailed
              : firstFailed?.matchTitle ||
                firstFailed?.match ||
                firstFailed?.event ||
                "")
        ).trim() || normalizeLegTeams(resolvedLegs[0]).display;
      return res.status(200).json({
        success: false,
        reason: "Odds changed, game started, or market closed",
        failedLeg: failedLegName,
        detail: String(json?.message || json?.error || "")
      });
    }

    const computedOdds = resolvedLegs.reduce(
      (acc, l) => acc * (Number(l.odds) >= 1.01 ? Number(l.odds) : 1),
      1
    );
    const totalOdds = Number(json?.totalOdds || json?.total_odds || json?.data?.totalOdds || 0);
    const finalTotal = Number.isFinite(totalOdds) && totalOdds >= 1.01 ? totalOdds : computedOdds;

    return res.status(200).json({
      success: true,
      originalCode,
      newCode,
      newLink: `https://www.sportybet.com/?shareCode=${encodeURIComponent(newCode)}&c=${country}`,
      totalOdds: Number(finalTotal.toFixed(2)),
      legs: resolvedLegs
    });
  } catch (e) {
    console.log("[create-slip] book error:", e?.message || e);
    return res.status(200).json({
      success: false,
      reason: "Odds changed, game started, or market closed",
      failedLeg: normalizeLegTeams(resolvedLegs[0]).display
    });
  } finally {
    clearTimeout(timer);
  }
}

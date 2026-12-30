// Vercel Serverless Function: Secure proxy for API-Football live scores & match stats.
// Reads VITE_API_FOOTBALL_KEY (or API_FOOTBALL_KEY) strictly from server env.
// Never hardcodes, returns, or logs the API key.

import { estimateMatchOdds } from "../public/services/teamRatings.js";

const ALLOWED_ORIGINS = new Set([
  "https://www.goldenodds.co.tz",
  "https://goldenodds.co.tz",
  "https://www.baru24.goldenodds.co.tz",
  "https://baru24.goldenodds.co.tz"
]);

const API_FOOTBALL_BASE = "https://v3.football.api-sports.io";

// Map API-Football league IDs & country names to clean normalized labels
const LEAGUE_LABELS = {
  39: "EPL",
  140: "La Liga",
  135: "Serie A",
  78: "Bundesliga",
  61: "Ligue 1",
  2: "Champions League",
  3: "Europa League",
  88: "Eredivisie",
  94: "Primeira Liga",
  203: "Super Lig",
  567: "Tanzania",
  276: "Kenya",
  288: "South Africa",
  12: "CAF Champions",
  20: "CAF Confederation",
  233: "Egypt",
  200: "Morocco"
};

const LEAGUE_SLUGS = {
  39: "eng.1",
  140: "esp.1",
  135: "ita.1",
  78: "ger.1",
  61: "fra.1",
  2: "uefa.champions",
  3: "uefa.europa",
  567: "tan.1",
  276: "ken.1",
  288: "rsa.1"
};

const ALLOWED_LEAGUE_IDS = new Set([39, 140, 135, 78, 61, 2, 3, 88, 94, 203, 567, 276, 288, 12, 20, 233, 200]);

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

function buildEstimatedOdds(home, away, league) {
  return estimateMatchOdds(home, away, league);
}

function eatKickoffLabel(iso) {
  if (!iso) return "Today";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Today";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Dar_es_Salaam",
    hour: "2-digit",
    minute: "2-digit"
  }).format(d) + " EAT";
}

function mapStatus(shortCode) {
  const s = String(shortCode || "").toUpperCase();
  if (s === "HT" || s === "BT") return "LIVE";
  if (["1H", "2H", "ET", "P", "LIVE"].includes(s)) return "LIVE";
  if (["FT", "AET", "PEN", "AWD", "WO"].includes(s)) return "FINISHED";
  return "UPCOMING";
}

export function normalizeApiFootballFixture(row) {
  const fx = row?.fixture || {};
  const lg = row?.league || {};
  const teams = row?.teams || {};
  const goals = row?.goals || {};
  const leagueId = Number(lg.id) || 0;
  const statusShort = String(fx?.status?.short || "NS").toUpperCase();
  const status = mapStatus(statusShort);
  const rawElapsed = fx?.status?.elapsed;
  const minute =
    statusShort === "HT"
      ? "HT"
      : status === "LIVE"
      ? rawElapsed != null
        ? `${rawElapsed}'`
        : "LIVE"
      : status === "FINISHED"
      ? "FT"
      : "";
  const homeName = String(teams?.home?.name || "Home").trim();
  const awayName = String(teams?.away?.name || "Away").trim();
  const id = `apifb_${fx.id}`;
  const leagueLabel =
    LEAGUE_LABELS[leagueId] ||
    (lg.country === "Tanzania" ? "Tanzania" : lg.country === "Kenya" ? "Kenya" : lg.country === "South-Africa" ? "South Africa" : String(lg.name || "Football"));
  const dateIso = fx.date || "";
  const isUpcoming = status === "UPCOMING";

  return {
    id,
    fixtureId: id,
    eventId: String(fx.id || ""),
    source: "api-football",
    leagueId,
    leagueSlug: LEAGUE_SLUGS[leagueId] || `apifb.${leagueId}`,
    league: leagueLabel,
    leagueName: leagueLabel,
    homeTeam: homeName,
    awayTeam: awayName,
    homeName,
    awayName,
    homeLogo: String(teams?.home?.logo || ""),
    awayLogo: String(teams?.away?.logo || ""),
    homeScore: isUpcoming ? null : Number(goals?.home ?? 0),
    awayScore: isUpcoming ? null : Number(goals?.away ?? 0),
    status,
    rawStatus: statusShort,
    minute,
    date: dateIso,
    kickoffEat: eatKickoffLabel(dateIso),
    odds: buildEstimatedOdds(homeName, awayName, leagueLabel),
    stats: {},
    isManualTanzania: false
  };
}

export function parseApiFootballOddsResponse(json) {
  const resp = Array.isArray(json?.response) ? json.response[0] : null;
  const bookmakers = Array.isArray(resp?.bookmakers) ? resp.bookmakers : [];
  if (bookmakers.length === 0) return null;
  const bk = bookmakers.find((b) => b.id === 8) || bookmakers.find((b) => b.id === 6) || bookmakers[0];
  const bets = Array.isArray(bk?.bets) ? bk.bets : [];

  const findBet = (...names) =>
    bets.find((b) => names.some((n) => String(b?.name || "").toLowerCase().includes(n)));

  const toNum = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 1.01 ? Number(n.toFixed(2)) : null;
  };

  let o1 = null, ox = null, o2 = null;
  const mw = findBet("match winner");
  if (mw && Array.isArray(mw.values)) {
    for (const v of mw.values) {
      const lbl = String(v?.value || "").toLowerCase();
      if (lbl === "home" || lbl === "1") o1 = toNum(v.odd);
      else if (lbl === "draw" || lbl === "x") ox = toNum(v.odd);
      else if (lbl === "away" || lbl === "2") o2 = toNum(v.odd);
    }
  }

  let over25 = null, under25 = null;
  const ou = findBet("goals over/under", "over/under 2.5");
  if (ou && Array.isArray(ou.values)) {
    for (const v of ou.values) {
      const lbl = String(v?.value || "").toLowerCase().trim();
      if (lbl === "over 2.5") over25 = toNum(v.odd);
      else if (lbl === "under 2.5") under25 = toNum(v.odd);
    }
  }

  let bttsYes = null, bttsNo = null;
  const btts = findBet("both teams score");
  if (btts && Array.isArray(btts.values)) {
    for (const v of btts.values) {
      const lbl = String(v?.value || "").toLowerCase().trim();
      if (lbl === "yes") bttsYes = toNum(v.odd);
      else if (lbl === "no") bttsNo = toNum(v.odd);
    }
  }

  if (!o1 && !over25 && !bttsYes) return null;

  return {
    bookmaker: String(bk?.name || "Bet365"),
    bookmakerId: Number(bk?.id) || 8,
    o1,
    ox,
    o2,
    over25,
    under25,
    bttsYes,
    bttsNo,
    isRealOdds: true,
    indicative: false,
    sourceLabel: `Live Odds - ${bk?.name || "Bet365"}`,
    attribution: `Odds by ${bk?.name || "Bet365"} via API-Football`,
    updatedAtMs: Date.now()
  };
}

function normalizeStatsResponse(json) {
  const arr = Array.isArray(json?.response) ? json.response : [];
  if (arr.length < 2) return null;
  const toMap = (entry) => {
    const out = {};
    for (const s of Array.isArray(entry?.statistics) ? entry.statistics : []) {
      const k = String(s?.type || "").toLowerCase();
      const raw = String(s?.value ?? "").replace("%", "").trim();
      const n = Number(raw);
      if (Number.isFinite(n)) out[k] = Math.round(n);
    }
    return out;
  };
  const h = toMap(arr[0]);
  const a = toMap(arr[1]);
  const pair = (k) => (Number.isFinite(h[k]) && Number.isFinite(a[k]) ? [h[k], a[k]] : null);
  return {
    possession: pair("ball possession"),
    totalShots: pair("total shots"),
    shotsOnTarget: pair("shots on goal"),
    fouls: pair("fouls"),
    corners: pair("corner kicks"),
    yellowCards: pair("yellow cards"),
    redCards: pair("red cards"),
    offsides: pair("offsides"),
    saves: pair("goalkeeper saves")
  };
}

export default async function handler(req, res) {
  setCors(res, req.headers?.origin);
  res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=30");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed", matches: [] });
  }

  const apiKey = String(process.env.VITE_API_FOOTBALL_KEY || process.env.API_FOOTBALL_KEY || "").trim();
  if (!apiKey) {
    return res.status(200).json({ ok: false, configured: false, error: "API key not configured", matches: [] });
  }

  const action = String(req.query?.action || "fixtures").toLowerCase();
  if (action === "odds") {
    res.setHeader("Cache-Control", "s-maxage=600, stale-while-revalidate=60");
    const fixtureId = String(req.query?.fixture || "").replace(/[^0-9]/g, "");
    if (!fixtureId) {
      return res.status(400).json({ ok: false, error: "Invalid fixture ID", odds: null });
    }
    try {
      for (const bkId of [8, 6]) {
        const upstream = await fetch(
          `${API_FOOTBALL_BASE}/odds?fixture=${encodeURIComponent(fixtureId)}&bookmaker=${bkId}`,
          { headers: { "x-apisports-key": apiKey, Accept: "application/json" } }
        );
        if (!upstream.ok) continue;
        const json = await upstream.json();
        const parsed = parseApiFootballOddsResponse(json);
        if (parsed) {
          return res.status(200).json({ ok: true, odds: parsed });
        }
      }
      return res.status(200).json({ ok: false, configured: true, odds: null });
    } catch {
      return res.status(502).json({ ok: false, error: "Odds fetch failed", odds: null });
    }
  }

  if (action === "stats") {
    const fixtureId = String(req.query?.fixture || "").replace(/[^0-9]/g, "");
    if (!fixtureId) {
      return res.status(400).json({ ok: false, error: "Invalid fixture ID", stats: null });
    }
    try {
      const upstream = await fetch(`${API_FOOTBALL_BASE}/fixtures/statistics?fixture=${encodeURIComponent(fixtureId)}`, {
        headers: { "x-apisports-key": apiKey, Accept: "application/json" }
      });
      if (!upstream.ok) {
        return res.status(502).json({ ok: false, error: "Upstream stats error", stats: null });
      }
      const json = await upstream.json();
      return res.status(200).json({ ok: true, stats: normalizeStatsResponse(json) });
    } catch {
      return res.status(502).json({ ok: false, error: "Stats fetch failed", stats: null });
    }
  }

  const rawDate = String(req.query?.date || "").trim();
  let dateParam = rawDate;
  if (/^\d{8}$/.test(rawDate)) {
    dateParam = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    const now = new Date();
    dateParam = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Dar_es_Salaam",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(now);
  }

  try {
    const upstream = await fetch(
      `${API_FOOTBALL_BASE}/fixtures?date=${encodeURIComponent(dateParam)}&timezone=Africa%2FDar_es_Salaam`,
      {
        headers: { "x-apisports-key": apiKey, Accept: "application/json" }
      }
    );
    if (!upstream.ok) {
      return res.status(502).json({ ok: false, configured: true, error: "Upstream API error", matches: [] });
    }
    const json = await upstream.json();
    const list = Array.isArray(json?.response) ? json.response : [];
    const prioritized = list.filter(
      (r) =>
        ALLOWED_LEAGUE_IDS.has(Number(r?.league?.id)) ||
        ["Tanzania", "Kenya", "South-Africa"].includes(String(r?.league?.country || ""))
    );
    const chosen = prioritized.length > 0 ? prioritized : list.slice(0, 60);
    const matches = chosen.map(normalizeApiFootballFixture);

    return res.status(200).json({
      ok: true,
      configured: true,
      source: "api-football",
      date: dateParam,
      updatedAt: Date.now(),
      matches
    });
  } catch {
    return res.status(502).json({ ok: false, configured: true, error: "API-Football unavailable", matches: [] });
  }
}

// Unified Live Scores Service: ESPN primary -> API-Football proxy fallback -> Firestore/local 60s cache.
// API-Football credentials are read strictly server-side in /api/live-scores.js.
// Never hardcodes or logs any API key.
import { eatDateKey } from "../config.js";
import { estimateMatchOdds } from "./teamRatings.js";

export const ODDS_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes to protect 100/day quota

export const ESPN_LEAGUES = [
  ["eng.1", "EPL"],
  ["esp.1", "La Liga"],
  ["ita.1", "Serie A"],
  ["ger.1", "Bundesliga"],
  ["fra.1", "Ligue 1"],
  ["uefa.champions", "Champions League"],
  ["uefa.europa", "Europa League"],
  ["uefa.europa.conf", "Conference League"],
  ["tan.1", "Tanzania"],
  ["ken.1", "Kenya"],
  ["rsa.1", "South Africa"],
  ["egy.1", "Egypt"],
  ["mar.1", "Morocco"],
  ["nga.1", "Nigeria"],
  ["gha.1", "Ghana"],
  ["alg.1", "Algeria"],
  ["tun.1", "Tunisia"],
  ["caf.champions", "CAF Champions"],
  ["caf.confed", "CAF Confederation"],
  ["caf.nations", "AFCON"],
  ["eng.2", "Championship"],
  ["eng.3", "League One"],
  ["eng.4", "League Two"],
  ["eng.fa", "FA Cup"],
  ["eng.league_cup", "EFL Cup"],
  ["esp.2", "La Liga 2"],
  ["esp.copa_del_rey", "Copa del Rey"],
  ["ita.2", "Serie B"],
  ["ita.coppa_italia", "Coppa Italia"],
  ["ger.2", "2. Bundesliga"],
  ["ger.dfb_pokal", "DFB Pokal"],
  ["fra.2", "Ligue 2"],
  ["fra.coupe_de_france", "Coupe de France"],
  ["ned.1", "Eredivisie"],
  ["por.1", "Primeira Liga"],
  ["tur.1", "Super Lig"],
  ["bel.1", "Pro League"],
  ["sco.1", "Scottish Premiership"],
  ["gre.1", "Greece Super League"],
  ["aut.1", "Austria Bundesliga"],
  ["sui.1", "Switzerland Super League"],
  ["den.1", "Denmark Superliga"],
  ["swe.1", "Sweden Allsvenskan"],
  ["nor.1", "Norway Eliteserien"],
  ["pol.1", "Poland Ekstraklasa"],
  ["rus.1", "Russian Premier"],
  ["ukr.1", "Ukraine Premier"],
  ["usa.1", "MLS"],
  ["mex.1", "Liga MX"],
  ["bra.1", "Brazil Serie A"],
  ["arg.1", "Argentina Primera"],
  ["col.1", "Colombia Primera"],
  ["conmebol.libertadores", "Copa Libertadores"],
  ["conmebol.sudamericana", "Copa Sudamericana"],
  ["ksa.1", "Saudi Pro League"],
  ["jpn.1", "J1 League"],
  ["aus.1", "A-League"],
  ["chn.1", "Chinese Super League"],
  ["ind.1", "Indian Super League"],
  ["fifa.friendly", "Int'l Friendly"],
  ["uefa.nations", "Nations League"],
  ["eng.w.1", "WSL (Women)"],
  ["esp.w.1", "Liga F (Women)"],
  ["usa.nwsl", "NWSL (Women)"]
];

export const HOME_LEAGUE_OPTIONS = [
  "All",
  "EPL",
  "La Liga",
  "Serie A",
  "Bundesliga",
  "Ligue 1",
  "Champions League",
  "Tanzania",
  "Kenya",
  "South Africa"
];

export const CACHE_TTL_MS = 60 * 1000;

let useEspnCache = true;
let memCache = new Map();

export function setUseEspn(flag) {
  useEspnCache = flag !== false;
}

export function formatIsoDateKey(dayOffset = 0) {
  const compact = eatDateKey(dayOffset);
  return `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;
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

export function normalizeLeagueLabel(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "premier league" || s === "epl" || s === "eng.1") return "EPL";
  if (s === "la liga" || s === "esp.1") return "La Liga";
  if (s === "serie a" || s === "ita.1") return "Serie A";
  if (s === "bundesliga" || s === "ger.1") return "Bundesliga";
  if (s === "ligue 1" || s === "fra.1") return "Ligue 1";
  if (s.includes("champions") && !s.includes("caf")) return "Champions League";
  if (s.includes("tanzania") || s === "tan.1") return "Tanzania";
  if (s.includes("kenya") || s === "ken.1") return "Kenya";
  if (s.includes("south africa") || s === "rsa.1") return "South Africa";
  return String(raw || "Football");
}

function extractEspnStats(teamObj) {
  const arr = Array.isArray(teamObj?.statistics) ? teamObj.statistics : [];
  const map = {};
  for (const s of arr) {
    if (!s?.name) continue;
    const n = Number(String(s.displayValue ?? "").replace("%", ""));
    if (Number.isFinite(n)) map[s.name] = Math.round(n);
  }
  return map;
}

const SLUG_LABELS = new Map(ESPN_LEAGUES);

function resolveEventLeague(ev, comp, json, fallbackSlug, fallbackLabel) {
  const evLeague = ev?.league || comp?.league || null;
  const rawSlug = String(
    evLeague?.slug ||
    evLeague?.abbreviation ||
    (fallbackSlug && fallbackSlug !== "all" ? fallbackSlug : "") ||
    json?.leagues?.[0]?.slug ||
    "football"
  ).trim().toLowerCase();
  const known = SLUG_LABELS.get(rawSlug);
  const rawName = String(
    known ||
    evLeague?.name ||
    evLeague?.shortName ||
    (fallbackLabel && fallbackLabel !== "All" ? fallbackLabel : "") ||
    json?.leagues?.[0]?.name ||
    "Football"
  ).trim();
  return {
    slug: rawSlug || fallbackSlug || "football",
    label: normalizeLeagueLabel(rawName)
  };
}

export function parseEspnScoreboard(json, slug, leagueLabel) {
  const events = Array.isArray(json?.events) ? json.events : [];
  return events
    .map((ev) => {
      const comp = ev?.competitions?.[0];
      const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
      if (competitors.length < 2) return null;
      const { slug: resolvedSlug, label: resolvedLabel } = resolveEventLeague(ev, comp, json, slug, leagueLabel);
      const homeObj = competitors.find((c) => c.homeAway === "home") || competitors[0];
      const awayObj = competitors.find((c) => c.homeAway === "away") || competitors[1];
      const st = ev?.status?.type?.state || "pre";
      const shortDetail = String(ev?.status?.type?.shortDetail || "");
      const isHt = shortDetail.toUpperCase() === "HT";
      const status =
        st === "in" || isHt
          ? "LIVE"
          : st === "post"
          ? "FINISHED"
          : "UPCOMING";
      const homeTeam = homeObj?.team?.shortDisplayName || homeObj?.team?.displayName || "Home";
      const awayTeam = awayObj?.team?.shortDisplayName || awayObj?.team?.displayName || "Away";
      const hStats = extractEspnStats(homeObj);
      const aStats = extractEspnStats(awayObj);
      const pair = (k) =>
        Number.isFinite(hStats[k]) && Number.isFinite(aStats[k]) ? [hStats[k], aStats[k]] : null;
      const stats = {
        possession: pair("possessionPct"),
        totalShots: pair("totalShots"),
        shotsOnTarget: pair("shotsOnTarget"),
        fouls: pair("foulsCommitted"),
        corners: pair("wonCorners"),
        yellowCards: pair("yellowCards"),
        redCards: pair("redCards"),
        offsides: pair("offsides"),
        saves: pair("saves")
      };

      const id = `feed_${resolvedSlug}_${ev.id}`;
      const minute =
        isHt
          ? "HT"
          : status === "LIVE"
          ? ev?.status?.displayClock || shortDetail || "LIVE"
          : status === "FINISHED"
          ? "FT"
          : "";
      const dateIso = ev?.date || "";

      return {
        id,
        fixtureId: id,
        eventId: String(ev.id || ""),
        source: "espn",
        leagueSlug: resolvedSlug,
        league: resolvedLabel,
        leagueName: resolvedLabel,
        homeTeam,
        awayTeam,
        homeName: homeTeam,
        awayName: awayTeam,
        homeLogo: homeObj?.team?.logo || "",
        awayLogo: awayObj?.team?.logo || "",
        homeScore: st === "pre" ? null : Number(homeObj?.score ?? 0),
        awayScore: st === "pre" ? null : Number(awayObj?.score ?? 0),
        status,
        isHalftime: isHt,
        minute,
        date: dateIso,
        kickoffEat: eatKickoffLabel(dateIso),
        odds: buildEstimatedOdds(homeTeam, awayTeam, resolvedLabel),
        stats,
        isManualTanzania: false
      };
    })
    .filter(Boolean);
}

export function normalizeMatch(raw) {
  if (!raw || typeof raw !== "object") return null;
  const homeTeam = raw.homeTeam || raw.homeName || raw.home || "Home";
  const awayTeam = raw.awayTeam || raw.awayName || raw.away || "Away";
  const league = normalizeLeagueLabel(raw.league || raw.leagueName || "Football");
  const id = raw.id || raw.fixtureId || `m_${deterministicHash(`${homeTeam}|${awayTeam}|${raw.date || ""}`)}`;
  const rawSt = String(raw.status || "UPCOMING").toUpperCase();
  const status =
    rawSt === "LIVE" || rawSt === "HT" || rawSt === "IN_PROGRESS"
      ? "LIVE"
      : rawSt === "FT" || rawSt === "FINISHED"
      ? "FINISHED"
      : "UPCOMING";
  const minute = rawSt === "HT" ? "HT" : String(raw.minute || (status === "FINISHED" ? "FT" : ""));
  return {
    ...raw,
    id,
    fixtureId: id,
    league,
    leagueName: league,
    homeTeam,
    awayTeam,
    homeName: homeTeam,
    awayName: awayTeam,
    homeLogo: raw.homeLogo || "",
    awayLogo: raw.awayLogo || "",
    homeScore: raw.homeScore === undefined ? null : raw.homeScore,
    awayScore: raw.awayScore === undefined ? null : raw.awayScore,
    status,
    isHalftime: rawSt === "HT" || Boolean(raw.isHalftime),
    minute,
    date: raw.date || "",
    kickoffEat: raw.kickoffEat || eatKickoffLabel(raw.date),
    odds: raw.odds && raw.odds.isRealOdds ? raw.odds : (raw.odds?.o1 && raw.odds?.over25 && raw.odds?.bookmaker === "Estimated" ? raw.odds : buildEstimatedOdds(homeTeam, awayTeam, league)),
    stats: raw.stats || {}
  };
}

function readLocalCache(isoDate) {
  try {
    const raw = localStorage.getItem(`go_live_cache_${isoDate}`) || localStorage.getItem("go_live_cache_last");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.matches)) {
      return {
        matches: parsed.matches.map(normalizeMatch).filter(Boolean),
        updatedAt: Number(parsed.updatedAt) || 0,
        source: parsed.source || "cache"
      };
    }
  } catch {}
  return null;
}

function writeLocalCache(isoDate, matches, source) {
  const payload = { matches, updatedAt: Date.now(), date: isoDate, source };
  memCache.set(isoDate, payload);
  try {
    localStorage.setItem(`go_live_cache_${isoDate}`, JSON.stringify(payload));
    localStorage.setItem("go_live_cache_last", JSON.stringify(payload));
  } catch {}
  return payload;
}

function dedupeMatches(list) {
  const byKey = new Map();
  for (const m of list) {
    if (!m) continue;
    const key = m.eventId
      ? `ev_${m.eventId}`
      : `${String(m.homeName || "").toLowerCase()}|${String(m.awayName || "").toLowerCase()}|${m.date || ""}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, m);
      continue;
    }
    // Prefer richer league label (not generic "Football") and LIVE status / populated scores
    const prevScore = (prev.status === "LIVE" ? 4 : 0) + (prev.homeScore !== null ? 2 : 0) + (prev.leagueName !== "Football" ? 1 : 0);
    const nextScore = (m.status === "LIVE" ? 4 : 0) + (m.homeScore !== null ? 2 : 0) + (m.leagueName !== "Football" ? 1 : 0);
    if (nextScore >= prevScore) byKey.set(key, m);
  }
  return Array.from(byKey.values());
}

async function fetchFromEspn(compactDate) {
  const results = [];
  let okCount = 0;

  // 1. Fetch ESPN's global ALL-soccer scoreboard first (captures every worldwide league, cup, friendly & lower tier)
  const allPromise = (async () => {
    try {
      const res = await fetch(
        `https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?dates=${compactDate}&limit=500`,
        { headers: { Accept: "application/json" } }
      );
      if (!res.ok) return;
      const json = await res.json();
      const parsed = parseEspnScoreboard(json, "all", "All");
      if (parsed.length > 0) {
        okCount += 1;
        results.push(...parsed);
      }
    } catch {
      // Fall back smoothly to per-league fetches below
    }
  })();

  // 2. Also query regional/major leagues in parallel (guarantees East/African & key leagues that /all sometimes omits)
  const leaguePromises = ESPN_LEAGUES.map(async ([slug, label]) => {
    try {
      const res = await fetch(
        `https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard?dates=${compactDate}&limit=100`,
        { headers: { Accept: "application/json" } }
      );
      if (!res.ok) return;
      const json = await res.json();
      okCount += 1;
      results.push(...parseEspnScoreboard(json, slug, label));
    } catch {
      // Ignore individual unreachable leagues
    }
  });

  await Promise.all([allPromise, ...leaguePromises]);
  const deduped = dedupeMatches(results);
  return { ok: okCount > 0 && deduped.length > 0, okCount, matches: deduped };
}

async function fetchFromApiFootball(isoDate) {
  try {
    const res = await fetch(`/api/live-scores?date=${encodeURIComponent(isoDate)}`, {
      method: "GET",
      headers: { Accept: "application/json" }
    });
    if (!res.ok) return { ok: false, matches: [] };
    const json = await res.json();
    if (!json?.ok || !Array.isArray(json.matches) || json.matches.length === 0) {
      return { ok: false, matches: [] };
    }
    return {
      ok: true,
      matches: json.matches.map(normalizeMatch).filter(Boolean)
    };
  } catch {
    return { ok: false, matches: [] };
  }
}

export async function fetchApiFootballStats(eventId) {
  const cleanId = String(eventId || "").replace(/[^0-9]/g, "");
  if (!cleanId) return null;
  try {
    const res = await fetch(`/api/live-scores?action=stats&fixture=${encodeURIComponent(cleanId)}`, {
      headers: { Accept: "application/json" }
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.ok ? json.stats || null : null;
  } catch {
    return null;
  }
}

export async function fetchFixtureRealOdds(match, firestore = null) {
  if (!match) return null;
  const fixtureId = String(match.fixtureId || match.id || "").trim();
  const home = match.homeTeam || match.homeName || "Home";
  const away = match.awayTeam || match.awayName || "Away";
  const league = match.league || match.leagueName || "EPL";
  const fallback = () => estimateMatchOdds(home, away, league);

  if (!fixtureId) return fallback();

  // 1. Check 10-min local cache first (protects 100/day API limit)
  const localKey = `go_odds_cache_${fixtureId}`;
  try {
    const cached = JSON.parse(localStorage.getItem(localKey) || "null");
    if (cached && cached.isRealOdds && Date.now() - (Number(cached.updatedAtMs) || 0) < ODDS_CACHE_TTL_MS) {
      return cached;
    }
  } catch {}

  // 2. Check 10-min Firestore oddsCache/{fixtureId}
  if (firestore?.db && firestore?.doc && firestore?.getDoc) {
    try {
      const snap = await firestore.getDoc(firestore.doc(firestore.db, "oddsCache", fixtureId));
      if (snap.exists()) {
        const data = snap.data() || {};
        if (data.isRealOdds && Date.now() - (Number(data.updatedAtMs) || 0) < ODDS_CACHE_TTL_MS) {
          try { localStorage.setItem(localKey, JSON.stringify(data)); } catch {}
          return data;
        }
      }
    } catch {}
  }

  // 3. Only call API-Football odds endpoint for numeric API-Football fixture IDs
  const numericId = match.source === "api-football" ? String(match.eventId || "").replace(/[^0-9]/g, "") : "";
  if (numericId) {
    try {
      const res = await fetch(`/api/live-scores?action=odds&fixture=${encodeURIComponent(numericId)}`, {
        headers: { Accept: "application/json" }
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json.odds) {
          const est = fallback();
          const merged = {
            ...est,
            ...json.odds,
            o1: json.odds.o1 ?? est.o1,
            ox: json.odds.ox ?? est.ox,
            o2: json.odds.o2 ?? est.o2,
            over25: json.odds.over25 ?? est.over25,
            under25: json.odds.under25 ?? est.under25,
            bttsYes: json.odds.bttsYes ?? est.bttsYes,
            bttsNo: json.odds.bttsNo ?? est.bttsNo,
            isRealOdds: true,
            indicative: false,
            updatedAtMs: Date.now()
          };
          try { localStorage.setItem(localKey, JSON.stringify(merged)); } catch {}
          if (firestore?.canWrite && firestore?.db && firestore?.doc && firestore?.setDoc) {
            try {
              await firestore.setDoc(firestore.doc(firestore.db, "oddsCache", fixtureId), merged, { merge: true });
            } catch {}
          }
          return merged;
        }
      }
    } catch {}
  }

  // 4. Keep existing real odds if already attached, otherwise return calibrated Elo estimate
  if (match.odds?.isRealOdds) return match.odds;
  return fallback();
}

export async function getLiveScores({
  dayOffset = 0,
  force = false,
  firestore = null
} = {}) {
  const compactDate = eatDateKey(dayOffset);
  const isoDate = formatIsoDateKey(dayOffset);

  // 1. Check in-memory 60s cache first
  if (!force) {
    const mem = memCache.get(isoDate);
    if (mem && Date.now() - mem.updatedAt < CACHE_TTL_MS && mem.matches.length > 0) {
      return {
        ok: true,
        matches: mem.matches,
        updatedAt: mem.updatedAt,
        dateParam: compactDate,
        isoDate,
        source: mem.source || "cache",
        isOffline: false,
        fromCache: true
      };
    }

    // 2. Check Firestore oddsCache/{today} if < 60s old
    if (firestore?.db && firestore?.doc && firestore?.getDoc) {
      try {
        const snap = await firestore.getDoc(firestore.doc(firestore.db, "oddsCache", isoDate));
        if (snap.exists()) {
          const data = snap.data() || {};
          const age = Date.now() - (Number(data.updatedAtMs) || 0);
          if (age >= 0 && age < CACHE_TTL_MS && Array.isArray(data.matches) && data.matches.length > 0) {
            const normalized = data.matches.map(normalizeMatch).filter(Boolean);
            writeLocalCache(isoDate, normalized, data.source || "firestore-cache");
            return {
              ok: true,
              matches: normalized,
              updatedAt: Number(data.updatedAtMs),
              dateParam: compactDate,
              isoDate,
              source: data.source || "firestore-cache",
              isOffline: false,
              fromCache: true
            };
          }
        }
      } catch {
        // Proceed to live fetch if Firestore cache is unavailable
      }
    }
  }

  // 3. STEP 1: Try ESPN first (when VITE_USE_ESPN !== "false")
  let chosenMatches = [];
  let source = "";
  let succeeded = false;

  if (useEspnCache) {
    const espnRes = await fetchFromEspn(compactDate);
    if (espnRes.ok) {
      chosenMatches = espnRes.matches;
      source = "espn";
      succeeded = true;
    }
  }

  // 4. STEP 2: Fallback to API-Football proxy (/api/live-scores) if ESPN returned empty/error
  if (!succeeded) {
    const apiRes = await fetchFromApiFootball(isoDate);
    if (apiRes.ok) {
      chosenMatches = apiRes.matches;
      source = "api-football";
      succeeded = true;
    }
  }

  if (succeeded) {
    const payload = writeLocalCache(isoDate, chosenMatches, source);
    // Write to Firestore oddsCache/{today} only for authorized admin clients (rules restrict oddsCache writes to admin)
    if (firestore?.canWrite && firestore?.db && firestore?.doc && firestore?.setDoc) {
      try {
        await firestore.setDoc(
          firestore.doc(firestore.db, "oddsCache", isoDate),
          {
            date: isoDate,
            source,
            updatedAtMs: payload.updatedAt,
            matches: chosenMatches.slice(0, 120)
          },
          { merge: true }
        );
      } catch {
        // Never fail live scores if cache write is skipped
      }
    }
    return {
      ok: true,
      matches: chosenMatches,
      updatedAt: payload.updatedAt,
      dateParam: compactDate,
      isoDate,
      source,
      isOffline: false,
      fromCache: false
    };
  }

  // 5. Fallback to local cache when both APIs fail
  const cached = readLocalCache(isoDate);
  if (cached && cached.matches.length > 0) {
    return {
      ok: false,
      error: "Live scores unavailable, showing fixtures",
      matches: cached.matches,
      updatedAt: cached.updatedAt,
      dateParam: compactDate,
      isoDate,
      source: "offline-cache",
      isOffline: true,
      fromCache: true
    };
  }

  return {
    ok: false,
    error: "Live scores unavailable, showing fixtures",
    matches: [],
    updatedAt: 0,
    dateParam: compactDate,
    isoDate,
    source: "none",
    isOffline: true,
    fromCache: false
  };
}

export function getMatchAiPrediction(match) {
  if (!match) return null;
  const o1 = Math.max(1.05, Number(match.odds?.o1) || 2.1);
  const ox = Math.max(1.5, Number(match.odds?.ox) || 3.3);
  const o2 = Math.max(1.05, Number(match.odds?.o2) || 3.4);

  const p1Raw = 1 / o1;
  const pxRaw = 1 / ox;
  const p2Raw = 1 / o2;
  const sum = p1Raw + pxRaw + p2Raw;
  let homePct = Math.round((p1Raw / sum) * 100);
  let drawPct = Math.round((pxRaw / sum) * 100);
  let awayPct = Math.max(1, 100 - homePct - drawPct);

  // Subtle live-score adjustment when match is already in progress
  if (match.status === "LIVE" && match.homeScore != null && match.awayScore != null) {
    const diff = Number(match.homeScore) - Number(match.awayScore);
    if (diff > 0) {
      homePct = Math.min(92, homePct + 18);
      awayPct = Math.max(3, awayPct - 12);
      drawPct = Math.max(4, 100 - homePct - awayPct);
    } else if (diff < 0) {
      awayPct = Math.min(92, awayPct + 18);
      homePct = Math.max(3, homePct - 12);
      drawPct = Math.max(4, 100 - homePct - awayPct);
    }
  }

  let pick = "Home Win (1)";
  let market = "1X2";
  let selection = "1";
  let odds = o1;
  let confidence = homePct;
  let reason = `${match.homeName || match.homeTeam} holds strong home edge and lower implied risk.`;

  if (awayPct > homePct && awayPct > drawPct + 6) {
    pick = "Away Win (2)";
    selection = "2";
    odds = o2;
    confidence = awayPct;
    reason = `${match.awayName || match.awayTeam} rates higher on implied probability and matchup value.`;
  } else if (Math.abs(homePct - awayPct) <= 10) {
    pick = "Over 1.5 Goals";
    market = "O/U 1.5";
    selection = "Over 1.5";
    odds = Math.max(1.22, Number(((match.odds?.over25 || 1.85) - 0.45).toFixed(2)));
    confidence = Math.min(82, Math.max(62, Math.round(70 + (drawPct > 28 ? 4 : 0))));
    reason = "Balanced matchup — goals market reduces draw variance for accumulator slips.";
  }

  return {
    homePct,
    drawPct,
    awayPct,
    pick,
    market,
    selection,
    odds,
    confidence: Math.min(92, Math.max(45, confidence)),
    reason
  };
}

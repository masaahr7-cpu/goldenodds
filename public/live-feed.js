// Real-time public football scoreboard fetcher with offline cache & EAT dates.
import { eatDateKey, LEAGUE_ORDER } from "./config.js";

const FEED_LEAGUES = [
  ["eng.1", "Premier League"],
  ["esp.1", "La Liga"],
  ["ita.1", "Serie A"],
  ["ger.1", "Bundesliga"],
  ["fra.1", "Ligue 1"],
  ["uefa.champions", "Champions League"],
  ["uefa.europa", "Europa League"],
  ["ned.1", "Eredivisie"],
  ["por.1", "Primeira Liga"],
  ["tur.1", "Super Lig"],
  ["caf.champions", "CAF Champions"],
  ["caf.confed", "CAF Confederation"],
  ["rsa.1", "South Africa"],
  ["egy.1", "Egypt"],
  ["mar.1", "Morocco"],
  ["alg.1", "Algeria"],
  ["tun.1", "Tunisia"],
  ["nga.1", "Nigeria"],
  ["gha.1", "Ghana"]
];

function deterministicHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function buildIndicativeOdds(id, home, away) {
  const h = deterministicHash(`${id}|${home}|${away}`);
  const r = (min, max, shift) => {
    const t = ((h >> shift) & 255) / 255;
    return Number((min + t * (max - min)).toFixed(2));
  };
  return {
    o1: r(1.45, 3.35, 0),
    ox: r(2.85, 3.95, 4),
    o2: r(1.75, 4.95, 8),
    over25: r(1.55, 2.35, 12),
    under25: r(1.55, 2.35, 16),
    bttsYes: r(1.58, 2.25, 20),
    bttsNo: r(1.62, 2.30, 22),
    indicative: true
  };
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

function parseScoreboard(json, slug, leagueName) {
  const events = Array.isArray(json?.events) ? json.events : [];
  return events
    .map((ev) => {
      const comp = ev?.competitions?.[0];
      const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
      if (competitors.length < 2) return null;
      const homeObj = competitors.find((c) => c.homeAway === "home") || competitors[0];
      const awayObj = competitors.find((c) => c.homeAway === "away") || competitors[1];
      const st = ev?.status?.type?.state || "pre";
      const shortDetail = ev?.status?.type?.shortDetail || "";
      const status =
        shortDetail.toUpperCase() === "HT"
          ? "HT"
          : st === "in"
          ? "LIVE"
          : st === "post"
          ? "FT"
          : "UPCOMING";
      const home = homeObj?.team?.shortDisplayName || homeObj?.team?.displayName || "Home";
      const away = awayObj?.team?.shortDisplayName || awayObj?.team?.displayName || "Away";
      const extractStats = (teamObj) => {
        const arr = Array.isArray(teamObj?.statistics) ? teamObj.statistics : [];
        const map = {};
        for (const s of arr) {
          if (!s?.name) continue;
          const n = Number(String(s.displayValue ?? "").replace("%", ""));
          if (Number.isFinite(n)) map[s.name] = Math.round(n);
        }
        return map;
      };
      const hStats = extractStats(homeObj);
      const aStats = extractStats(awayObj);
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

      const id = `feed_${slug}_${ev.id}`;
      return {
        eventId: String(ev.id || ""),
        leagueSlug: slug,
        fixtureId: id,
        leagueName,
        homeName: home,
        awayName: away,
        homeLogo: homeObj?.team?.logo || "",
        awayLogo: awayObj?.team?.logo || "",
        homeScore: st === "pre" ? null : Number(homeObj?.score ?? 0),
        awayScore: st === "pre" ? null : Number(awayObj?.score ?? 0),
        status,
        minute: status === "LIVE" ? ev?.status?.displayClock || shortDetail : status === "HT" ? "HT" : "",
        kickoffEat: eatKickoffLabel(ev?.date),
        odds: buildIndicativeOdds(id, home, away),
        stats,
        isManualTanzania: false
      };
    })
    .filter(Boolean);
}

export async function fetchMatchStatsBreakdown(leagueSlug, eventId) {
  const safeSlug = String(leagueSlug || "").replace(/[^a-zA-Z0-9._-]/g, "");
  const safeEvent = String(eventId || "").replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeSlug || !safeEvent || safeSlug === "tz.manual") return null;
  try {
    const res = await fetch(
      `https://site.api.espn.com/apis/site/v2/sports/soccer/${safeSlug}/summary?event=${safeEvent}`
    );
    if (!res.ok) return null;
    const json = await res.json();
    const teams = Array.isArray(json?.boxscore?.teams) ? json.boxscore.teams : [];
    if (teams.length < 2) return null;
    const homeObj = teams.find((t) => t.homeAway === "home") || teams[0];
    const awayObj = teams.find((t) => t.homeAway === "away") || teams[1];
    const parse = (team) => {
      const out = {};
      for (const s of Array.isArray(team?.statistics) ? team.statistics : []) {
        if (!s?.name) continue;
        const n = Number(String(s.displayValue ?? "").replace("%", ""));
        if (Number.isFinite(n)) out[s.name] = Math.round(n);
      }
      return out;
    };
    const h = parse(homeObj);
    const a = parse(awayObj);
    const pair = (k) => (Number.isFinite(h[k]) && Number.isFinite(a[k]) ? [h[k], a[k]] : null);
    return {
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
  } catch {
    return null;
  }
}

export function sortMatchesInLeague(matches) {
  const rank = (m) => (m.status === "LIVE" || m.status === "HT" ? 0 : m.status === "UPCOMING" ? 1 : 2);
  return [...matches].sort((a, b) => rank(a) - rank(b));
}

export function groupMatchesByLeague(matches) {
  const map = new Map();
  for (const m of matches) {
    if (!map.has(m.leagueName)) map.set(m.leagueName, []);
    map.get(m.leagueName).push(m);
  }
  const ordered = [];
  for (const lg of LEAGUE_ORDER) {
    if (map.has(lg)) {
      ordered.push({ league: lg, matches: sortMatchesInLeague(map.get(lg)) });
      map.delete(lg);
    }
  }
  for (const [lg, list] of map.entries()) {
    ordered.push({ league: lg, matches: sortMatchesInLeague(list) });
  }
  return ordered;
}

export async function fetchLiveMatches(dayOffset = 0) {
  const dateParam = eatDateKey(dayOffset);
  const cacheKey = `go_live_cache_${dateParam}`;
  let succeeded = 0;
  const results = [];

  await Promise.all(
    FEED_LEAGUES.map(async ([slug, label]) => {
      try {
        const res = await fetch(
          `https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard?dates=${dateParam}`
        );
        if (!res.ok) return;
        const json = await res.json();
        succeeded += 1;
        results.push(...parseScoreboard(json, slug, label));
      } catch {
        // Silently skip unreachable leagues so page never breaks.
      }
    })
  );

  if (succeeded > 0) {
    const payload = { matches: results, updatedAt: Date.now(), dateParam };
    try {
      localStorage.setItem(cacheKey, JSON.stringify(payload));
      localStorage.setItem("go_live_cache_last", JSON.stringify(payload));
    } catch {}
    return { ...payload, isOffline: false, succeeded };
  }

  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey) || localStorage.getItem("go_live_cache_last") || "null");
    if (cached && Array.isArray(cached.matches)) {
      return { ...cached, isOffline: true, succeeded: 0 };
    }
  } catch {}

  return { matches: [], updatedAt: 0, dateParam, isOffline: true, succeeded: 0 };
}

export function mapManualFixtureToLive(doc) {
  return {
    fixtureId: doc.fixtureId || doc.id,
    leagueName: "Tanzania Premier League",
    homeName: doc.home || "Home",
    awayName: doc.away || "Away",
    homeLogo: doc.homeLogo || "",
    awayLogo: doc.awayLogo || "",
    homeScore: doc.homeScore ?? null,
    awayScore: doc.awayScore ?? null,
    status: String(doc.status || "UPCOMING").toUpperCase(),
    minute: doc.minute || "",
    kickoffEat: doc.kickoff || "Today",
    odds: buildIndicativeOdds(doc.fixtureId || doc.id || "tz", doc.home || "", doc.away || ""),
    isManualTanzania: true
  };
}

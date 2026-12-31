const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

const SLIP_SERVICE_BASE_URL = defineSecret("SLIP_SERVICE_BASE_URL");
const SLIP_SERVICE_API_KEY = defineSecret("SLIP_SERVICE_API_KEY");
const ADMIN_EMAILS = new Set([
  "masaahr7@gmail.com",
  "ibrahimmkwela@gmail.com",
  "nelson@gmail.com"
]);

const GENERIC_NOT_FOUND = "Slip haijapatikana, check code";

const BOOKIE_URLS = {
  sportybet: (code, country) =>
    `https://www.sportybet.com/${country || "tz"}/?shareCode=${encodeURIComponent(code)}&c=${country || "tz"}`,
  "1xbet": (code) => `https://1xbet.co.tz/?code=${encodeURIComponent(code)}`,
  melbet: (code) => `https://melbet.com/en?code=${encodeURIComponent(code)}`,
  betwinner: (code) => `https://betwinner.com/en?code=${encodeURIComponent(code)}`,
  msport: (code, country) =>
    `https://www.msport.com/${country || "tz"}/?shareCode=${encodeURIComponent(code)}`,
  betway: (code) =>
    `https://www.betway.co.tz/sport/soccer?bookingCode=${encodeURIComponent(code)}`,
};

function eatDateKey() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Dar_es_Salaam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function sanitizeId(raw) {
  return String(raw || "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 120);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function verifyAdminRequest(req) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) return false;
  const token = authHeader.slice(7).trim();
  if (!token) return false;
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    if (decoded.email_verified && ADMIN_EMAILS.has(String(decoded.email || "").toLowerCase())) {
      return true;
    }
    const adminDoc = await db.collection("admins").doc(decoded.uid).get();
    return adminDoc.exists;
  } catch {
    return false;
  }
}

async function upstreamPostWithRetry(path, payload) {
  const base = (process.env.SLIP_SERVICE_BASE_URL || "").trim().replace(/\/+$/, "");
  const key = (process.env.SLIP_SERVICE_API_KEY || "").trim();
  if (!base || !key) return null;

  const delays = [0, 650, 1400];
  for (const waitMs of delays) {
    if (waitMs > 0) await sleep(waitMs);
    try {
      const res = await fetch(`${base}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
          "x-api-key": key,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 429 || res.status === 502 || res.status === 503) {
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      continue;
    }
  }
  return null;
}

async function bumpDailyMetric(field, creditsRemaining) {
  const dateKey = eatDateKey();
  const ref = db.collection("system_metrics").doc(dateKey);
  const update = {
    dateKey,
    [field]: admin.firestore.FieldValue.increment(1),
    online: true,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  if (typeof creditsRemaining === "number" && Number.isFinite(creditsRemaining)) {
    update.creditsRemaining = creditsRemaining;
  }
  await ref.set(update, { merge: true });
}

function normalizeLegs(rawLegs) {
  if (!Array.isArray(rawLegs)) return [];
  return rawLegs
    .map((l, idx) => {
      const home = String(l.homeTeam || l.home || "").trim();
      const away = String(l.awayTeam || l.away || "").trim();
      const matchTitle = String(l.matchTitle || l.match || `${home} vs ${away}`).trim();
      return {
        index: Number(l.index || idx + 1),
        matchTitle: matchTitle || `Match #${idx + 1}`,
        homeTeam: home || matchTitle.split(" vs ")[0] || "",
        awayTeam: away || matchTitle.split(" vs ")[1] || "",
        league: String(l.league || "Football"),
        market: String(l.market || "1X2"),
        pick: String(l.pick || l.selection || "1"),
        odds: Math.max(1.0, Number(l.odds || 1.0)),
        sport: String(l.sport || "Football"),
        kickoffIso: String(l.kickoffIso || l.kickoff || ""),
        kickoffEat: String(l.kickoffEat || ""),
        status: String(l.status || "UPCOMING").toUpperCase(),
        liveScore: String(l.liveScore || ""),
        liveMinute: String(l.liveMinute || ""),
        matchId: String(l.matchId || ""),
      };
    })
    .filter((l) => l.matchTitle);
}

/**
 * White-label proxy: View Slip with Firestore cache (saves credits across users).
 */
exports.viewSlip = onRequest(
  { secrets: [SLIP_SERVICE_BASE_URL, SLIP_SERVICE_API_KEY], cors: true },
  async (req, res) => {
    if (req.method !== "POST") {
      return res.status(405).json({ ok: false, error: GENERIC_NOT_FOUND });
    }
    const bookmaker = String(req.body?.bookmaker || "sportybet").toLowerCase().trim();
    const bookmakerName = String(req.body?.bookmakerName || bookmaker);
    const code = String(req.body?.code || "").toUpperCase().trim();
    const country = String(req.body?.country || "tz").toLowerCase().trim();

    if (!code || code.length < 3 || code.length > 24) {
      return res.status(400).json({ ok: false, error: GENERIC_NOT_FOUND });
    }

    const cacheKey = sanitizeId(`${bookmaker}_${code}`);
    const cacheRef = db.collection("pasted_slips").doc(cacheKey);
    const cached = await cacheRef.get();

    if (cached.exists) {
      const data = cached.data() || {};
      await cacheRef.set(
        {
          viewCount: admin.firestore.FieldValue.increment(1),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      await bumpDailyMetric("viewsToday");
      return res.json({
        ok: true,
        fromCache: true,
        slip: {
          cacheKey,
          bookmakerName: data.bookmakerName || bookmakerName,
          bookmakerKey: data.bookmakerKey || bookmaker,
          country: data.country || country,
          code,
          legs: data.legs || [],
          totalOdds: data.totalOdds || 1.0,
          startsLabelEat: data.startsLabelEat || "",
          viewCount: (data.viewCount || 0) + 1,
        },
      });
    }

    const upstream = await upstreamPostWithRetry("/view", {
      bookmaker,
      code,
      country,
    });
    const rawSlip = upstream?.slip || upstream?.data || upstream;
    const legs = normalizeLegs(rawSlip?.legs || rawSlip?.events || rawSlip?.selections);
    if (!upstream || legs.length === 0) {
      return res.status(404).json({ ok: false, error: GENERIC_NOT_FOUND });
    }

    const totalOdds =
      Number(rawSlip.totalOdds) > 1
        ? Number(rawSlip.totalOdds)
        : legs.reduce((acc, l) => acc * l.odds, 1.0);
    const startsLabelEat = String(rawSlip.startsLabelEat || legs[0]?.kickoffEat || "");
    const creditsRemaining =
      typeof upstream.creditsRemaining === "number" ? upstream.creditsRemaining : undefined;

    const record = {
      cacheKey,
      bookmakerName,
      bookmakerKey: bookmaker,
      country,
      code,
      legs: legs.slice(0, 40),
      totalOdds,
      startsLabelEat,
      viewCount: 1,
      conversionCount: 0,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    await cacheRef.set(record, { merge: true });
    await bumpDailyMetric("viewsToday", creditsRemaining);

    return res.json({
      ok: true,
      fromCache: false,
      slip: {
        cacheKey,
        bookmakerName,
        bookmakerKey: bookmaker,
        country,
        code,
        legs: record.legs,
        totalOdds,
        startsLabelEat,
        viewCount: 1,
      },
    });
  }
);

/**
 * White-label proxy: Convert Slip with Firestore cache.
 */
exports.convertSlip = onRequest(
  { secrets: [SLIP_SERVICE_BASE_URL, SLIP_SERVICE_API_KEY], cors: true },
  async (req, res) => {
    if (req.method !== "POST") {
      return res.status(405).json({ ok: false, error: GENERIC_NOT_FOUND });
    }
    const fromBookmaker = String(req.body?.fromBookmaker || "sportybet").toLowerCase().trim();
    const toBookmaker = String(req.body?.toBookmaker || "").toLowerCase().trim();
    const code = String(req.body?.code || "").toUpperCase().trim();
    const country = String(req.body?.country || "tz").toLowerCase().trim();

    if (!code || !toBookmaker) {
      return res.status(400).json({ ok: false, error: GENERIC_NOT_FOUND });
    }

    const cacheKey = sanitizeId(`${fromBookmaker}_${code}_${toBookmaker}`);
    const convRef = db.collection("slip_conversions").doc(cacheKey);
    const cached = await convRef.get();

    if (cached.exists) {
      const data = cached.data() || {};
      await bumpDailyMetric("conversionsToday");
      return res.json({
        ok: true,
        fromCache: true,
        data: {
          code: data.convertedCode,
          totalOdds: data.totalOdds || 1.0,
          failedLegs: data.failedLegs || [],
          deepLink: data.deepLink || (BOOKIE_URLS[toBookmaker]?.(data.convertedCode, country) || ""),
        },
      });
    }

    const upstream = await upstreamPostWithRetry("/convert", {
      fromBookmaker,
      toBookmaker,
      code,
      country,
    });
    const payload = upstream?.data || upstream;
    const convertedCode = String(payload?.code || payload?.convertedCode || "").toUpperCase().trim();
    const failedLegs = Array.isArray(payload?.failedLegs)
      ? payload.failedLegs.map((x) => String(x)).slice(0, 30)
      : [];

    if (!upstream || !convertedCode) {
      return res.status(404).json({
        ok: false,
        error: GENERIC_NOT_FOUND,
        data: { failedLegs },
      });
    }

    const deepLink = BOOKIE_URLS[toBookmaker]?.(convertedCode, country) || "";
    const totalOdds = Number(payload?.totalOdds || 1.0);
    const creditsRemaining =
      typeof upstream.creditsRemaining === "number" ? upstream.creditsRemaining : undefined;

    await convRef.set(
      {
        cacheKey,
        fromBookmaker,
        toBookmaker,
        sourceCode: code,
        convertedCode,
        deepLink,
        totalOdds,
        failedLegs,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    const slipRef = db.collection("pasted_slips").doc(sanitizeId(`${fromBookmaker}_${code}`));
    await slipRef.set(
      { conversionCount: admin.firestore.FieldValue.increment(1) },
      { merge: true }
    );
    await bumpDailyMetric("conversionsToday", creditsRemaining);

    return res.json({
      ok: true,
      fromCache: false,
      data: { code: convertedCode, totalOdds, failedLegs, deepLink },
    });
  }
);

/**
 * White-label proxy: Book selections for My Acca.
 */
exports.bookSelections = onRequest(
  { secrets: [SLIP_SERVICE_BASE_URL, SLIP_SERVICE_API_KEY], cors: true },
  async (req, res) => {
    if (req.method !== "POST") {
      return res.status(405).json({ ok: false, error: GENERIC_NOT_FOUND });
    }
    const bookmaker = String(req.body?.bookmaker || "sportybet").toLowerCase().trim();
    const country = String(req.body?.country || "tz").toLowerCase().trim();
    const selections = Array.isArray(req.body?.selections) ? req.body.selections.slice(0, 25) : [];
    if (selections.length === 0) {
      return res.status(400).json({ ok: false, error: GENERIC_NOT_FOUND });
    }
    const upstream = await upstreamPostWithRetry("/book", { bookmaker, country, selections });
    const code = String(upstream?.code || upstream?.data?.code || "").toUpperCase().trim();
    if (!code) {
      return res.status(404).json({ ok: false, error: GENERIC_NOT_FOUND });
    }
    return res.json({ ok: true, code });
  }
);

/**
 * Hidden Admin-only /admin/system status endpoint.
 * Returns strictly status, creditsRemaining, viewsToday, conversionsToday (no provider name or key).
 */
exports.systemStatus = onRequest(
  { secrets: [SLIP_SERVICE_BASE_URL, SLIP_SERVICE_API_KEY], cors: true },
  async (req, res) => {
    const isAdmin = await verifyAdminRequest(req);
    if (!isAdmin) {
      return res.status(403).json({ ok: false, error: "Forbidden" });
    }
    const dateKey = eatDateKey();
    const doc = await db.collection("system_metrics").doc(dateKey).get();
    const data = doc.exists ? doc.data() || {} : {};
    const configured =
      Boolean((process.env.SLIP_SERVICE_BASE_URL || "").trim()) &&
      Boolean((process.env.SLIP_SERVICE_API_KEY || "").trim());

    return res.json({
      online: configured && data.online !== false,
      creditsRemaining:
        typeof data.creditsRemaining === "number" ? data.creditsRemaining : null,
      viewsToday: Number(data.viewsToday || 0),
      conversionsToday: Number(data.conversionsToday || 0),
    });
  }
);

const ESPN_LEAGUES = [
  ["eng.1", "Premier League"],
  ["esp.1", "La Liga"],
  ["ita.1", "Serie A"],
  ["ger.1", "Bundesliga"],
  ["fra.1", "Ligue 1"],
  ["ned.1", "Eredivisie"],
  ["por.1", "Primeira Liga"],
  ["uefa.champions", "Champions League"],
  ["uefa.europa", "Europa League"],
];

/**
 * Scheduled every 5 minutes: fetches free public soccer scoreboards
 * across major leagues and caches into Firestore cached_fixtures & cached_live.
 */
exports.syncFootballFixtures = onSchedule("every 5 minutes", async () => {
  const now = admin.firestore.Timestamp.now();
  const batch = db.batch();
  let count = 0;

  for (const [slug, leagueLabel] of ESPN_LEAGUES) {
    try {
      const res = await fetch(
        `https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard`
      );
      if (!res.ok) continue;
      const json = await res.json();
      const events = (json.events || []).slice(0, 8);
      for (const ev of events) {
        const comp = ev.competitions?.[0];
        const competitors = comp?.competitors || [];
        if (competitors.length < 2) continue;
        const homeObj =
          competitors.find((c) => c.homeAway === "home") || competitors[0];
        const awayObj =
          competitors.find((c) => c.homeAway === "away") || competitors[1];
        const state = ev.status?.type?.state || "pre";
        const detail = ev.status?.type?.shortDetail || "";
        const status =
          detail.toUpperCase() === "HT"
            ? "HT"
            : state === "in"
            ? "LIVE"
            : state === "post"
            ? "FT"
            : "UPCOMING";

        const fixtureId = `espn_${slug}_${ev.id}`;
        const doc = {
          fixtureId,
          home: homeObj.team?.shortDisplayName || homeObj.team?.displayName || "Home",
          away: awayObj.team?.shortDisplayName || awayObj.team?.displayName || "Away",
          homeShort: homeObj.team?.abbreviation || "HOM",
          awayShort: awayObj.team?.abbreviation || "AWY",
          homeLogo: homeObj.team?.logo || "",
          awayLogo: awayObj.team?.logo || "",
          league: leagueLabel,
          status,
          minute: status === "LIVE" ? ev.status?.displayClock || detail : status === "HT" ? "HT" : "",
          homeScore: state === "pre" ? null : Number(homeObj.score || 0),
          awayScore: state === "pre" ? null : Number(awayObj.score || 0),
          kickoff: detail || ev.date || "Today",
          sourceApi: "ESPN",
          updatedAt: now,
        };
        batch.set(db.collection("cached_fixtures").doc(fixtureId), doc, { merge: true });
        if (status === "LIVE" || status === "HT") {
          batch.set(db.collection("cached_live").doc(fixtureId), doc, { merge: true });
        }
        count += 1;
      }
    } catch (err) {
      console.error(`Feed sync failed for ${slug}`, err);
    }
  }

  if (count > 0) {
    await batch.commit();
  }
  console.log(`Synced ${count} fixtures to Firestore.`);
});

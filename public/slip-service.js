// White-label Paste Slip, View Slip, Convert Bookie & Share Image module.
// Strictly uses shared backend cache/proxy — no provider names or keys in client code.
import {
  BOOKIES,
  eatDateKey,
  findBookie,
  GENERIC_SLIP_ERROR,
  GUEST_DAILY_LIMIT,
  safeId,
  SITE_ORIGIN,
  SLIP_PROXY_BASE_URL
} from "./config.js";

const NON_SPORTYBET_ERROR = "This is not a SportyBet link, please paste SportyBet share link";

export function parseSlipInput(rawInput, fallbackBookieName = "SportyBet TZ") {
  const text = String(rawInput || "").trim();
  if (!text) return null;

  const urlMatch = text.match(/https?:\/\/[^\s<>"']+/i);
  const bareDomainMatch = !urlMatch
    ? text.match(/\b(?:www\.)?(?:[a-z0-9-]+\.)+(?:com|co\.tz|bet|ng|gh|ke|ug|net|org|io|app|tz|ly|me)(?:\/[^\s<>"']*)?/i)
    : null;
  const rawUrl = urlMatch ? urlMatch[0] : bareDomainMatch ? `https://${bareDomainMatch[0]}` : "";
  const urlStr = rawUrl.replace(/[.,;)\]]+$/, "");

  let detected = null;
  let host = "";
  if (urlStr) {
    try {
      host = new URL(urlStr).hostname.toLowerCase();
    } catch {}
  }
  const matchTarget = host || urlStr.toLowerCase() || text.toLowerCase();
  for (const b of BOOKIES) {
    if (b.domains.some((d) => matchTarget.includes(d))) {
      detected = b;
      break;
    }
  }

  // If user pasted a URL that does NOT match SportyBet or any supported bookie, reject clearly.
  if (urlStr && !detected) {
    return {
      invalidBookieUrl: true,
      url: urlStr,
      error: NON_SPORTYBET_ERROR
    };
  }

  let country = "tz";
  if (urlStr) {
    try {
      const u = new URL(urlStr);
      const c = u.searchParams.get("c");
      if (c && c.length <= 4) country = c.toLowerCase();

      const segs = u.pathname.split("/").filter(Boolean);
      const countrySeg = segs.find((s) => ["tz", "ng", "gh", "ke", "ug", "zm"].includes(s.toLowerCase()));
      if (countrySeg) country = countrySeg.toLowerCase();

      // Check standard query params AND hash-fragment query params (SportyBet SPA links)
      const searchSources = [u.searchParams];
      if (u.hash && u.hash.includes("?")) {
        searchSources.push(new URLSearchParams(u.hash.slice(u.hash.indexOf("?") + 1)));
      }
      for (const params of searchSources) {
        const codeParam =
          params.get("shareCode") ||
          params.get("share") ||
          params.get("bookingCode") ||
          params.get("code") ||
          params.get("bcode") ||
          params.get("slip") ||
          params.get("id");
        if (codeParam) {
          return {
            code: codeParam.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24),
            bookie: detected || findBookie(fallbackBookieName),
            country,
            url: urlStr,
            autoDetected: Boolean(detected),
            isUrl: true
          };
        }
      }

      const idx = segs.findIndex((s) => ["share", "s", "slip", "booking", "b", "bet"].includes(s.toLowerCase()));
      if (idx >= 0 && segs[idx + 1]) {
        return {
          code: segs[idx + 1].toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24),
          bookie: detected || findBookie(fallbackBookieName),
          country,
          url: urlStr,
          autoDetected: Boolean(detected),
          isUrl: true
        };
      }

      // SportyBet short link with path like /tz/ABCD12 or sporty.bet/XYZ123
      if (detected && segs.length > 0) {
        const last = segs[segs.length - 1];
        if (/^[A-Za-z0-9_-]{4,24}$/.test(last) && !["sport", "soccer", "football", "home", "live", "tz", "ng", "gh", "ke", "ug", "en"].includes(last.toLowerCase())) {
          return {
            code: last.toUpperCase(),
            bookie: detected,
            country,
            url: urlStr,
            autoDetected: true,
            isUrl: true
          };
        }
      }

      // Valid SportyBet URL without an extractable code (e.g. generic share/short link)
      return {
        code: "",
        bookie: detected || findBookie(fallbackBookieName),
        country,
        url: urlStr,
        autoDetected: Boolean(detected),
        isUrl: true,
        needsManualCode: true
      };
    } catch {}
  }

  const inline = text.match(/(?:shareCode|share|bookingCode|code)\s*[:=]\s*([A-Za-z0-9_-]{3,24})/i);
  if (inline) {
    return {
      code: inline[1].toUpperCase(),
      bookie: detected || findBookie(fallbackBookieName),
      country,
      url: urlStr,
      autoDetected: Boolean(detected),
      isUrl: false
    };
  }

  const cleaned = text.replace(/\s+/g, "").toUpperCase();
  if (/^[A-Z0-9_-]{3,24}$/.test(cleaned)) {
    return {
      code: cleaned,
      bookie: detected || findBookie(fallbackBookieName),
      country,
      url: "",
      autoDetected: Boolean(detected),
      isUrl: false
    };
  }

  const token = text.match(/\b(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{4,14}\b/);
  if (token) {
    return {
      code: token[0].toUpperCase(),
      bookie: detected || findBookie(fallbackBookieName),
      country,
      url: urlStr,
      autoDetected: Boolean(detected),
      isUrl: false
    };
  }
  return null;
}

export function getGuestQuotaRemaining() {
  const today = eatDateKey(0);
  const savedDate = localStorage.getItem("go_guest_date");
  const used = savedDate === today ? Number(localStorage.getItem("go_guest_used") || 0) : 0;
  return Math.max(0, GUEST_DAILY_LIMIT - used);
}

export function consumeGuestQuota() {
  const today = eatDateKey(0);
  const savedDate = localStorage.getItem("go_guest_date");
  const used = savedDate === today ? Number(localStorage.getItem("go_guest_used") || 0) : 0;
  if (used >= GUEST_DAILY_LIMIT) return false;
  localStorage.setItem("go_guest_date", today);
  localStorage.setItem("go_guest_used", String(used + 1));
  return true;
}

export function enrichSlipWithLive(slip, liveMatches) {
  if (!slip || !Array.isArray(slip.legs) || !Array.isArray(liveMatches) || liveMatches.length === 0) return slip;
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const legs = slip.legs.map((leg) => {
    const lh = norm(leg.homeTeam || leg.matchTitle?.split(" vs ")?.[0]);
    const la = norm(leg.awayTeam || leg.matchTitle?.split(" vs ")?.[1]);
    if (!lh || !la) return leg;
    const hit = liveMatches.find((m) => {
      const mh = norm(m.homeName);
      const ma = norm(m.awayName);
      return (mh.includes(lh.slice(0, 5)) || lh.includes(mh.slice(0, 5))) &&
             (ma.includes(la.slice(0, 5)) || la.includes(ma.slice(0, 5)));
    });
    if (!hit) return leg;
    return {
      ...leg,
      status: hit.status === "LIVE" || hit.status === "HT" ? "LIVE" : hit.status === "FT" ? leg.status : leg.status,
      liveScore: hit.homeScore !== null && hit.awayScore !== null ? `${hit.homeScore}-${hit.awayScore}` : leg.liveScore,
      liveMinute: hit.minute || leg.liveMinute
    };
  });
  return { ...slip, legs };
}

export function getCachedSportyBetSlip(code) {
  try {
    const cleanCode = String(code || "").toUpperCase().trim();
    if (!cleanCode || typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(`sportybet_${cleanCode}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.legs) && parsed.legs.length > 0) return parsed;
  } catch {}
  return null;
}

export function setCachedSportyBetSlip(code, slip) {
  try {
    const cleanCode = String(code || "").toUpperCase().trim();
    if (!cleanCode || !slip || !Array.isArray(slip.legs) || !slip.legs.length || typeof localStorage === "undefined") return;
    localStorage.setItem(`sportybet_${cleanCode}`, JSON.stringify(slip));
  } catch {}
}

export async function viewSlipViaBackend({ db, getDoc, doc, bookie, code, country = "tz", forceRefresh = false }) {
  const cleanCode = String(code || "").toUpperCase().trim();
  const cacheKey = safeId(`${bookie.key}_${cleanCode}`);

  // 0. Instant localStorage cache for SportyBet (key: sportybet_5AP5QE)
  if (!forceRefresh && bookie.key === "sportybet") {
    const localCached = getCachedSportyBetSlip(cleanCode);
    if (localCached) {
      return { ok: true, fromCache: true, slip: localCached };
    }
  }

  // 1. Check shared Firestore cache first (saves credits & instant load)
  if (!forceRefresh && db) {
    try {
      const snap = await getDoc(doc(db, "pasted_slips", cacheKey));
      if (snap.exists()) {
        const d = snap.data();
        const legs = Array.isArray(d.legs) ? d.legs : [];
        if (legs.length > 0) {
          const cachedSlip = {
            cacheKey,
            bookmakerKey: d.bookmakerKey || bookie.key,
            bookmakerName: d.bookmakerName || bookie.name,
            country: d.country || country,
            code: cleanCode,
            legs,
            totalOdds: Number(d.totalOdds) || legs.reduce((a, l) => a * (Number(l.odds) || 1), 1),
            startsLabelEat: d.startsLabelEat || "",
            viewCount: Number(d.viewCount || 1)
          };
          if (bookie.key === "sportybet") setCachedSportyBetSlip(cleanCode, cachedSlip);
          return { ok: true, fromCache: true, slip: cachedSlip };
        }
      }
    } catch {}
  }

  // 2. For SportyBet, call same-origin serverless scraper (/api/sportybet) — never fetch sportybet.com directly from browser!
  if (bookie.key === "sportybet") {
    try {
      const apiRes = await fetch(
        `/api/sportybet?shareCode=${encodeURIComponent(cleanCode)}&c=${encodeURIComponent(country || "tz")}`,
        { method: "GET", headers: { Accept: "application/json" } }
      );
      const apiJson = await apiRes.json().catch(() => null);
      if (apiRes.ok && apiJson?.success && Array.isArray(apiJson.legs) && apiJson.legs.length > 0) {
        const slip = {
          cacheKey,
          bookmakerKey: "sportybet",
          bookmakerName: apiJson.bookmakerName || "SportyBet TZ",
          country: apiJson.country || country,
          code: cleanCode,
          legs: apiJson.legs,
          totalOdds: Number(apiJson.totalOdds) || apiJson.legs.reduce((a, l) => a * (Number(l.odds) || 1), 1),
          startsLabelEat: "",
          viewCount: 1
        };
        setCachedSportyBetSlip(cleanCode, slip);
        return { ok: true, fromCache: false, slip };
      }
      if (apiJson && apiJson.reason === "blocked") {
        return { ok: false, blocked: true, error: GENERIC_SLIP_ERROR };
      }
    } catch {
      // Proxy unavailable (e.g. static host without serverless /api) — fall through to Cloud Function proxy
    }
  }

  // 3. Fall back to white-label backend proxy
  try {
    const res = await fetch(`${SLIP_PROXY_BASE_URL}/viewSlip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookmaker: bookie.key,
        bookmakerName: bookie.name,
        code: cleanCode,
        country
      })
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.slip?.legs?.length) {
      return { ok: false, blocked: true, error: GENERIC_SLIP_ERROR };
    }
    return { ok: true, fromCache: Boolean(json.fromCache), slip: json.slip };
  } catch {
    return { ok: false, blocked: true, error: GENERIC_SLIP_ERROR };
  }
}

export const CONVERT_TARGETS = [
  {
    key: "1xbet",
    name: "1xBet TZ",
    short: "1xBet",
    deepLink: (code) => `https://1xbet.co.tz/?code=${encodeURIComponent(code)}`
  },
  {
    key: "melbet",
    name: "Melbet",
    short: "Melbet",
    deepLink: (code) => `https://melbet.com/en?code=${encodeURIComponent(code)}`
  },
  {
    key: "betway",
    name: "Betway",
    short: "Betway",
    deepLink: (code) => `https://www.betway.co.tz/sport/soccer?bookingCode=${encodeURIComponent(code)}`
  },
  {
    key: "msport",
    name: "MSport",
    short: "MSport",
    deepLink: (code, country = "tz") => `https://www.msport.com/${country || "tz"}/?shareCode=${encodeURIComponent(code)}`
  },
  {
    key: "bet9ja",
    name: "Bet9ja",
    short: "Bet9ja",
    deepLink: (code) => `https://web.bet9ja.com/Sport/Default.aspx?bookCode=${encodeURIComponent(code)}`
  }
];

export async function convertSlipViaBackend({ db, getDoc, doc, fromBookie, toBookie, code, country = "tz" }) {
  const cleanCode = String(code || "").toUpperCase().trim();
  const fromKey = fromBookie?.key || "sportybet";
  const toKey = toBookie?.key || "1xbet";
  const targetShort = toBookie?.short || toKey;
  const cacheKey = safeId(`${fromKey}_${cleanCode}_${toKey}`);

  // 1. Call same-origin Vercel serverless /api/convert (uses ManageBetCodes API with server-only MBC_API_KEY)
  try {
    const apiRes = await fetch("/api/convert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: cleanCode,
        from: fromKey,
        to: toKey,
        country
      })
    });
    const apiJson = await apiRes.json().catch(() => null);
    if (apiRes.ok && apiJson?.success && apiJson?.newCode) {
      return {
        ok: true,
        fromCache: false,
        bookmaker: apiJson.bookmaker || toKey,
        bookmakerName: apiJson.bookmakerName || toBookie?.name || targetShort,
        code: apiJson.newCode,
        newCode: apiJson.newCode,
        totalOdds: Number(apiJson.totalOdds || 1),
        legs: Array.isArray(apiJson.legs) ? apiJson.legs : [],
        failedLegs: [],
        deepLink: apiJson.newLink || toBookie.deepLink(apiJson.newCode, country)
      };
    }
    if (apiJson && apiJson.success === false && apiRes.status !== 404) {
      const exactFail = apiJson.failedLeg || apiJson.reason || `Could not convert to ${targetShort}`;
      return {
        ok: false,
        failedLeg: exactFail,
        error: exactFail,
        failedLegs: [exactFail]
      };
    }
  } catch {
    // Proxy unavailable locally — fall through to Firestore cache / Cloud Function fallback
  }

  // 2. Check shared Firestore conversion cache
  if (db) {
    try {
      const snap = await getDoc(doc(db, "slip_conversions", cacheKey));
      if (snap.exists()) {
        const d = snap.data();
        if (d.convertedCode) {
          return {
            ok: true,
            fromCache: true,
            bookmaker: toKey,
            bookmakerName: toBookie?.name || targetShort,
            code: d.convertedCode,
            newCode: d.convertedCode,
            totalOdds: Number(d.totalOdds || 1),
            failedLegs: Array.isArray(d.failedLegs) ? d.failedLegs : [],
            deepLink: d.deepLink || toBookie.deepLink(d.convertedCode, country)
          };
        }
      }
    } catch {}
  }

  // 3. Fallback Cloud Function proxy
  try {
    const res = await fetch(`${SLIP_PROXY_BASE_URL}/convertSlip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fromBookmaker: fromKey,
        toBookmaker: toKey,
        code: cleanCode,
        country
      })
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.data?.code) {
      const failList = Array.isArray(json?.data?.failedLegs) ? json.data.failedLegs : [];
      const firstFail = typeof failList[0] === "string" ? failList[0] : "";
      const exactErr = firstFail || json?.error || `Could not convert to ${targetShort} - market or event not available`;
      return { ok: false, failedLeg: exactErr, error: exactErr, failedLegs: failList };
    }
    return {
      ok: true,
      fromCache: Boolean(json.fromCache),
      bookmaker: toKey,
      bookmakerName: toBookie?.name || targetShort,
      code: json.data.code,
      newCode: json.data.code,
      totalOdds: Number(json.data.totalOdds || 1),
      failedLegs: Array.isArray(json.data.failedLegs) ? json.data.failedLegs : [],
      deepLink: json.data.deepLink || toBookie.deepLink(json.data.code, country)
    };
  } catch {
    const msg = `Could not convert to ${targetShort} right now. Check connection and try again.`;
    return { ok: false, failedLeg: msg, error: msg, failedLegs: [] };
  }
}

export async function bookSelectionsViaBackend(bookie, selections, country = "tz") {
  try {
    const res = await fetch(`${SLIP_PROXY_BASE_URL}/bookSelections`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookmaker: bookie.key, country, selections: selections.slice(0, 25) })
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok && json?.code) return { ok: true, code: json.code };
  } catch {}
  return { ok: false, code: null };
}

export async function createNewSportyBetCode({ originalCode, legs, stakeTzs = 2000, country = "tz", userId = "" }) {
  try {
    const headers = { "Content-Type": "application/json" };
    if (userId) headers["X-User-Id"] = String(userId);
    const res = await fetch("/api/create-slip", {
      method: "POST",
      headers,
      body: JSON.stringify({
        originalCode: String(originalCode || "").toUpperCase().trim(),
        country: String(country || "tz").toLowerCase(),
        stake: Number(stakeTzs) || 2000,
        userId: String(userId || ""),
        legs: (legs || []).map((l) => ({
          home: l.homeTeam || l.home || (l.matchTitle || "").split(" vs ")[0] || "",
          away: l.awayTeam || l.away || (l.matchTitle || "").split(" vs ")[1] || "",
          matchTitle: l.matchTitle || "",
          league: l.league || "Football",
          market: l.market || "1X2",
          pick: l.pick || l.outcome || "1",
          odds: Number(l.odds) || 1.0,
          eventId: l.sportybetEventId || l.eventId || l.matchId || "",
          sportybetEventId: l.sportybetEventId || l.eventId || l.matchId || "",
          kickoff: l.kickoff || l.kickoffIso || "",
          kickoffIso: l.kickoffIso || l.kickoff || ""
        }))
      })
    });
    const json = await res.json().catch(() => null);
    if (res.status === 429) {
      return { success: false, rateLimited: true, reason: json?.message || "Tafadhali subiri..." };
    }
    if (!json) {
      return { success: false, reason: "Odds changed, game started, or market closed", failedLeg: "" };
    }
    if (res.ok && json.success && json.newCode) {
      return {
        success: true,
        originalCode: json.originalCode || originalCode,
        newCode: json.newCode,
        newLink: json.newLink || `https://www.sportybet.com/?shareCode=${encodeURIComponent(json.newCode)}&c=${country || "tz"}`,
        totalOdds: Number(json.totalOdds) || 1,
        legs: Array.isArray(json.legs) ? json.legs : legs
      };
    }
    return {
      success: false,
      reason: json.message || json.reason || "Odds changed, game started, or market closed",
      failedLeg: json.failedLeg || ""
    };
  } catch {
    return {
      success: false,
      reason: "Could not reach booking server. Please try again.",
      failedLeg: ""
    };
  }
}

export function formatSlipShareText(slip, stakeTzs = 2000) {
  const odds = (slip.legs || []).reduce((a, l) => a * (Number(l.odds) || 1), 1);
  const ret = Math.round(stakeTzs * odds);
  const b = findBookie(slip.bookmakerKey || slip.bookmakerName);
  const lines = [
    "GOLDENODDS SLIP",
    `${b.short} TZ · ${slip.code}`,
    "",
    ...(slip.legs || []).map((l, i) => `${i + 1}. ${l.matchTitle} · ${l.market}: ${l.pick} @ ${Number(l.odds || 1).toFixed(2)}`),
    "",
    `Total Odds: ${odds.toFixed(2)} (${(slip.legs || []).length} Legs)`,
    `Stake: TZS ${Number(stakeTzs).toLocaleString("en-US")} -> Est. Return TZS ${ret.toLocaleString("en-US")}`,
    `Open in GOLDENODDS: ${SITE_ORIGIN}/slip/${b.key}/${encodeURIComponent(slip.code)}`,
    "18+ Only | GBT Tanzania: 0800 110 051"
  ];
  return lines.join("\n");
}

export function downloadSlipImage(slip, stakeTzs = 2000) {
  const legs = (slip.legs || []).slice(0, 14);
  const width = 900;
  const height = 270 + Math.max(1, legs.length) * 68;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#F5C542";
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  ctx.fillStyle = "#F5C542";
  ctx.font = "900 40px system-ui, sans-serif";
  ctx.fillText("GOLDENODDS", 48, 82);
  ctx.fillStyle = "#9CA3AF";
  ctx.font = "600 22px system-ui, sans-serif";
  ctx.fillText(`${slip.bookmakerName || "Slip"}  ·  Code: ${slip.code}`, 48, 118);

  let y = 174;
  legs.forEach((l, idx) => {
    ctx.fillStyle = "#141414";
    ctx.fillRect(44, y - 34, width - 88, 56);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.fillText(`${idx + 1}. ${String(l.matchTitle || "").slice(0, 38)}`, 60, y);
    ctx.fillStyle = "#F5C542";
    ctx.font = "800 22px system-ui, sans-serif";
    ctx.fillText(`${Number(l.odds || 1).toFixed(2)}`, width - 132, y);
    y += 68;
  });

  const odds = legs.reduce((a, l) => a * (Number(l.odds) || 1), 1);
  ctx.fillStyle = "#2ECC71";
  ctx.font = "800 28px system-ui, sans-serif";
  ctx.fillText(`Total Odds: ${odds.toFixed(2)}   ·   Est. Return: TZS ${Math.round(stakeTzs * odds).toLocaleString("en-US")}`, 48, height - 68);
  ctx.fillStyle = "#9CA3AF";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillText("goldenoddz.com  ·  18+ Only | GBT Tanzania: 0800 110 051", 48, height - 36);

  const link = document.createElement("a");
  link.download = `GOLDENODDS-${slip.code}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

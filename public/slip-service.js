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

export function parseSlipInput(rawInput, fallbackBookieName = "SportyBet TZ") {
  const text = String(rawInput || "").trim();
  if (!text) return null;

  const urlMatch = text.match(/https?:\/\/[^\s<>"']+/i);
  const urlStr = urlMatch ? urlMatch[0].replace(/[.,;)\]]+$/, "") : "";

  let detected = null;
  const low = (urlStr || text).toLowerCase();
  for (const b of BOOKIES) {
    if (b.domains.some((d) => low.includes(d))) {
      detected = b;
      break;
    }
  }

  let country = "tz";
  if (urlStr) {
    try {
      const u = new URL(urlStr);
      const c = u.searchParams.get("c");
      if (c && c.length <= 4) country = c.toLowerCase();
      const codeParam =
        u.searchParams.get("shareCode") ||
        u.searchParams.get("bookingCode") ||
        u.searchParams.get("code") ||
        u.searchParams.get("bcode") ||
        u.searchParams.get("slip");
      if (codeParam) {
        return {
          code: codeParam.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24),
          bookie: detected || findBookie(fallbackBookieName),
          country,
          url: urlStr,
          autoDetected: Boolean(detected)
        };
      }
      const segs = u.pathname.split("/").filter(Boolean);
      const idx = segs.findIndex((s) => ["share", "slip", "booking", "b"].includes(s.toLowerCase()));
      if (idx >= 0 && segs[idx + 1]) {
        return {
          code: segs[idx + 1].toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24),
          bookie: detected || findBookie(fallbackBookieName),
          country,
          url: urlStr,
          autoDetected: Boolean(detected)
        };
      }
    } catch {}
  }

  const inline = text.match(/(?:shareCode|bookingCode|code)\s*[:=]\s*([A-Za-z0-9_-]{3,24})/i);
  if (inline) {
    return {
      code: inline[1].toUpperCase(),
      bookie: detected || findBookie(fallbackBookieName),
      country,
      url: urlStr,
      autoDetected: Boolean(detected)
    };
  }

  const cleaned = text.replace(/\s+/g, "").toUpperCase();
  if (/^[A-Z0-9_-]{3,24}$/.test(cleaned)) {
    return {
      code: cleaned,
      bookie: detected || findBookie(fallbackBookieName),
      country,
      url: "",
      autoDetected: Boolean(detected)
    };
  }

  const token = text.match(/\b(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{4,14}\b/);
  if (token) {
    return {
      code: token[0].toUpperCase(),
      bookie: detected || findBookie(fallbackBookieName),
      country,
      url: urlStr,
      autoDetected: Boolean(detected)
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

export async function viewSlipViaBackend({ db, getDoc, doc, bookie, code, country = "tz", forceRefresh = false }) {
  const cleanCode = String(code || "").toUpperCase().trim();
  const cacheKey = safeId(`${bookie.key}_${cleanCode}`);

  // 1. Check shared Firestore cache first (saves credits & instant load)
  if (!forceRefresh) {
    try {
      const snap = await getDoc(doc(db, "pasted_slips", cacheKey));
      if (snap.exists()) {
        const d = snap.data();
        const legs = Array.isArray(d.legs) ? d.legs : [];
        if (legs.length > 0) {
          return {
            ok: true,
            fromCache: true,
            slip: {
              cacheKey,
              bookmakerKey: d.bookmakerKey || bookie.key,
              bookmakerName: d.bookmakerName || bookie.name,
              country: d.country || country,
              code: cleanCode,
              legs,
              totalOdds: Number(d.totalOdds) || legs.reduce((a, l) => a * (Number(l.odds) || 1), 1),
              startsLabelEat: d.startsLabelEat || "",
              viewCount: Number(d.viewCount || 1)
            }
          };
        }
      }
    } catch {}
  }

  // 2. Fall back to white-label backend proxy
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
      return { ok: false, error: GENERIC_SLIP_ERROR };
    }
    return { ok: true, fromCache: Boolean(json.fromCache), slip: json.slip };
  } catch {
    return { ok: false, error: GENERIC_SLIP_ERROR };
  }
}

export async function convertSlipViaBackend({ db, getDoc, doc, fromBookie, toBookie, code, country = "tz" }) {
  const cleanCode = String(code || "").toUpperCase().trim();
  const cacheKey = safeId(`${fromBookie.key}_${cleanCode}_${toBookie.key}`);

  // 1. Check shared Firestore conversion cache
  try {
    const snap = await getDoc(doc(db, "slip_conversions", cacheKey));
    if (snap.exists()) {
      const d = snap.data();
      if (d.convertedCode) {
        return {
          ok: true,
          fromCache: true,
          code: d.convertedCode,
          totalOdds: Number(d.totalOdds || 1),
          failedLegs: Array.isArray(d.failedLegs) ? d.failedLegs : [],
          deepLink: d.deepLink || toBookie.deepLink(d.convertedCode, country)
        };
      }
    }
  } catch {}

  // 2. Call white-label backend proxy
  try {
    const res = await fetch(`${SLIP_PROXY_BASE_URL}/convertSlip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fromBookmaker: fromBookie.key,
        toBookmaker: toBookie.key,
        code: cleanCode,
        country
      })
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.data?.code) {
      return { ok: false, error: GENERIC_SLIP_ERROR, failedLegs: json?.data?.failedLegs || [] };
    }
    return {
      ok: true,
      fromCache: Boolean(json.fromCache),
      code: json.data.code,
      totalOdds: Number(json.data.totalOdds || 1),
      failedLegs: Array.isArray(json.data.failedLegs) ? json.data.failedLegs : [],
      deepLink: json.data.deepLink || toBookie.deepLink(json.data.code, country)
    };
  } catch {
    return { ok: false, error: GENERIC_SLIP_ERROR, failedLegs: [] };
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

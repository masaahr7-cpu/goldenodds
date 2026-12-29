// Vercel Serverless Function: Convert a booking code between bookmakers via ManageBetCodes.
// Security: MBC_API_KEY stays strictly server-side in Vercel environment variables.

const ALLOWED_ORIGIN = "https://www.goldenodds.co.tz";
const MBC_BASE = "https://api.managebetcodes.app/v1";

const SUPPORTED_TARGETS = {
  "1xbet": {
    name: "1xBet TZ",
    short: "1xBet",
    buildLink: (code) => `https://1xbet.co.tz/?code=${encodeURIComponent(code)}`
  },
  melbet: {
    name: "Melbet",
    short: "Melbet",
    buildLink: (code) => `https://melbet.com/en?code=${encodeURIComponent(code)}`
  },
  betway: {
    name: "Betway",
    short: "Betway",
    buildLink: (code) => `https://www.betway.co.tz/sport/soccer?bookingCode=${encodeURIComponent(code)}`
  },
  bet9ja: {
    name: "Bet9ja",
    short: "Bet9ja",
    buildLink: (code) => `https://web.bet9ja.com/Sport/Default.aspx?bookCode=${encodeURIComponent(code)}`
  },
  msport: {
    name: "MSport",
    short: "MSport",
    buildLink: (code, country = "tz") => `https://www.msport.com/${country || "tz"}/?shareCode=${encodeURIComponent(code)}`
  },
  betwinner: {
    name: "BetWinner",
    short: "BetWinner",
    buildLink: (code) => `https://betwinner.com/en?code=${encodeURIComponent(code)}`
  },
  sportybet: {
    name: "SportyBet TZ",
    short: "SportyBet",
    buildLink: (code, country = "tz") => `https://www.sportybet.com/${country || "tz"}/?shareCode=${encodeURIComponent(code)}&c=${country || "tz"}`
  }
};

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

function normBookieKey(raw) {
  const s = String(raw || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (s.includes("1xbet") || s.includes("onexbet")) return "1xbet";
  if (s.includes("melbet")) return "melbet";
  if (s.includes("betway")) return "betway";
  if (s.includes("bet9ja")) return "bet9ja";
  if (s.includes("msport")) return "msport";
  if (s.includes("betwinner")) return "betwinner";
  if (s.includes("sporty")) return "sportybet";
  return s;
}

function extractFailedLeg(json, targetShort) {
  const failedList = Array.isArray(json?.failedLegs)
    ? json.failedLegs
    : Array.isArray(json?.failed_legs)
    ? json.failed_legs
    : Array.isArray(json?.unmatched)
    ? json.unmatched
    : [];

  if (typeof json?.failedLeg === "string" && json.failedLeg.trim()) {
    return json.failedLeg.trim();
  }
  const first = failedList[0];
  if (first) {
    if (typeof first === "string" && first.trim()) return first.trim();
    if (typeof first === "object") {
      const name = String(first.matchTitle || first.match || first.event || first.teams || "").trim();
      const reason = String(first.reason || first.message || `market not on ${targetShort}`).trim();
      if (name) return `${name} - ${reason}`;
      if (reason) return reason;
    }
  }
  const msg = String(json?.message || json?.error || json?.reason || "").trim();
  return msg || `Could not convert to ${targetShort} - market or event not available on ${targetShort}`;
}

export default async function handler(req, res) {
  setCors(res, req.headers?.origin);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  if (req.method !== "POST") {
    return res.status(405).json({ success: false, failedLeg: "Method not allowed" });
  }

  const apiKey = String(process.env.MBC_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(503).json({
      success: false,
      reason: "missing_api_key",
      failedLeg: "Conversion service is missing MBC_API_KEY on Vercel server."
    });
  }

  const cleanCode = String(req.body?.code || "").toUpperCase().replace(/[^A-Z0-9_-]/g, "").trim();
  const fromKey = normBookieKey(req.body?.from || req.body?.fromBookmaker || "sportybet");
  const toKey = normBookieKey(req.body?.to || req.body?.toBookmaker || "1xbet");
  const country = String(req.body?.country || "tz").toLowerCase().replace(/[^a-z]/g, "").slice(0, 2) || "tz";

  if (!cleanCode) {
    return res.status(400).json({ success: false, failedLeg: "Enter a valid booking code to convert." });
  }
  const target = SUPPORTED_TARGETS[toKey];
  if (!target) {
    return res.status(400).json({
      success: false,
      failedLeg: `Unsupported target bookmaker: ${toKey}. Supported: 1xBet, Melbet, Betway, Bet9ja, MSport.`
    });
  }
  if (fromKey === toKey) {
    return res.status(400).json({
      success: false,
      failedLeg: `Pick a different bookmaker than ${target.short}.`
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const mbcRes = await fetch(`${MBC_BASE}/convert`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": apiKey
      },
      body: JSON.stringify({
        code: cleanCode,
        from: fromKey,
        to: toKey
      }),
      signal: controller.signal
    });

    const text = await mbcRes.text();
    console.log(
      "[convert] status:",
      mbcRes.status,
      `${fromKey}:${cleanCode} -> ${toKey}`,
      "snippet:",
      text.slice(0, 260).replace(/\s+/g, " ")
    );

    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      return res.status(200).json({
        success: false,
        failedLeg: `${target.short} conversion returned an unreadable response. Please retry.`
      });
    }

    const newCode = String(
      json?.newCode ||
        json?.code ||
        json?.shareCode ||
        json?.convertedCode ||
        json?.data?.newCode ||
        json?.data?.code ||
        json?.data?.shareCode ||
        ""
    )
      .toUpperCase()
      .trim();

    if (!mbcRes.ok || !newCode || json?.success === false) {
      const failedLeg = extractFailedLeg(json, target.short);
      return res.status(200).json({
        success: false,
        failedLeg,
        reason: String(json?.reason || json?.error || failedLeg)
      });
    }

    const rawLegs = Array.isArray(json?.legs)
      ? json.legs
      : Array.isArray(json?.data?.legs)
      ? json.data.legs
      : [];
    const totalOdds = Number(
      json?.totalOdds || json?.total_odds || json?.data?.totalOdds || 0
    );
    const computedOdds = rawLegs.reduce(
      (acc, l) => acc * (Number(l?.odds) >= 1.01 ? Number(l.odds) : 1),
      1
    );
    const finalOdds = Number.isFinite(totalOdds) && totalOdds >= 1.01 ? totalOdds : computedOdds;
    const newLink = String(
      json?.newLink || json?.link || json?.deepLink || json?.data?.newLink || target.buildLink(newCode, country)
    );

    return res.status(200).json({
      success: true,
      originalCode: cleanCode,
      newCode,
      newLink,
      bookmaker: toKey,
      bookmakerName: target.name,
      totalOdds: Number(finalOdds.toFixed(2)),
      legs: rawLegs
    });
  } catch (e) {
    console.log("[convert] error:", e?.message || e);
    return res.status(200).json({
      success: false,
      failedLeg: `Could not reach conversion server for ${target.short}. Please try again.`
    });
  } finally {
    clearTimeout(timer);
  }
}

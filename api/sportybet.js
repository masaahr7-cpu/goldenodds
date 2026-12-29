// Vercel Serverless Scraper & Proxy for SportyBet share slips.
// Never fetch sportybet.com directly from browser — always route through this server function.
// Need Puppeteer / Browserless if SportyBet ever blocks datacenter IPs (handled in Step 3 below).

const ALLOWED_ORIGIN = "https://www.goldenodds.co.tz";
const ALLOWED_COUNTRIES = new Set(["tz", "ng", "gh", "ke", "ug", "zm"]);
const BROWSER_UA =
  "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";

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
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function normalizeOutcomes(outcomes, totalOddsHint) {
  if (!Array.isArray(outcomes) || !outcomes.length) return null;

  const legs = outcomes
    .map((o, idx) => {
      if (!o || typeof o !== "object") return null;
      const home = String(o.homeTeamName || o.homeTeam || o.home || "").trim();
      const away = String(o.awayTeamName || o.awayTeam || o.away || "").trim();
      const matchTitle =
        String(o.gameName || o.eventName || o.matchTitle || "").trim() ||
        (home && away ? `${home} vs ${away}` : "");
      if (!matchTitle) return null;

      const marketObj = Array.isArray(o.markets) ? o.markets[0] : o.market;
      const pickObj = Array.isArray(marketObj?.outcomes)
        ? marketObj.outcomes[0]
        : Array.isArray(o.outcomes)
        ? o.outcomes[0]
        : null;

      const market = String(
        marketObj?.desc || marketObj?.name || o.marketName || o.market || "1X2"
      ).trim();
      const pick = String(
        pickObj?.desc || pickObj?.name || o.selection || o.pick || "Pick"
      ).trim();
      const oddsRaw = pickObj?.odds ?? o.odds ?? o.price;
      const odds = Number(oddsRaw);
      if (!Number.isFinite(odds) || odds < 1.01) return null;

      const league = String(
        o.sport?.category?.tournament?.name ||
          o.tournamentName ||
          o.league ||
          "Football"
      ).trim();
      const sport = String(o.sport?.name || o.sportName || "Football").trim();
      const kickoffIso = o.estimateStartTime
        ? new Date(Number(o.estimateStartTime)).toISOString()
        : String(o.kickoffIso || "");

      const eventId = String(o.eventId || o.gameId || "").trim();
      return {
        index: idx + 1,
        matchTitle,
        homeTeam: home || matchTitle.split(" vs ")[0] || "",
        awayTeam: away || matchTitle.split(" vs ")[1] || "",
        league,
        market,
        pick,
        odds: Number(odds.toFixed(2)),
        sport,
        kickoffIso,
        kickoff: kickoffIso,
        status: o.matchStatus === "Live" || o.status === 1 ? "LIVE" : "UPCOMING",
        matchId: eventId,
        eventId,
        sportybetEventId: eventId,
        sportId: String(o.sport?.id || "sr:sport:1"),
        marketId: String(marketObj?.id || ""),
        specifier: String(marketObj?.specifier || ""),
        outcomeId: String(pickObj?.id || "")
      };
    })
    .filter(Boolean);

  if (!legs.length) return null;

  const hinted = Number(totalOddsHint);
  const computed = legs.reduce((acc, l) => acc * (Number(l.odds) || 1), 1);
  const totalOdds = Number.isFinite(hinted) && hinted >= 1.01 ? hinted : computed;

  return {
    legs,
    totalOdds: Number(totalOdds.toFixed(2))
  };
}

function parseSportyBetPayload(json, code, country, source) {
  if (!json || typeof json !== "object") return null;
  const data = json.data && typeof json.data === "object" ? json.data : json;
  const outcomes =
    Array.isArray(data.outcomes) && data.outcomes.length
      ? data.outcomes
      : Array.isArray(data.events) && data.events.length
      ? data.events
      : Array.isArray(data.betSlip?.outcomes) && data.betSlip.outcomes.length
      ? data.betSlip.outcomes
      : Array.isArray(data.betSlip?.selections) && data.betSlip.selections.length
      ? data.betSlip.selections
      : Array.isArray(data.selections) && data.selections.length
      ? data.selections
      : [];

  const totalOddsHint =
    data.ticket?.displayTotalOdds ??
    data.displayTotalOdds ??
    data.totalOdds ??
    json.totalOdds;

  const normalized = normalizeOutcomes(outcomes, totalOddsHint);
  if (!normalized) return null;

  return {
    success: true,
    code,
    shareCode: code,
    country,
    bookmaker: "sportybet",
    bookmakerName: `SportyBet ${country.toUpperCase()}`,
    source,
    totalOdds: normalized.totalOdds,
    legs: normalized.legs
  };
}

function extractBalancedJson(str, startIdx) {
  const open = str[startIdx];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = startIdx; i < str.length && i < startIdx + 250000; i++) {
    const ch = str[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      continue;
    }
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return str.slice(startIdx, i + 1);
    }
  }
  return null;
}

function parseEmbeddedHtmlSlip(html, code, country) {
  if (!html || typeof html !== "string") return null;

  // 1. Check __NEXT_DATA__ script tag
  const nextMatch = html.match(
    /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (nextMatch?.[1]) {
    try {
      const obj = JSON.parse(nextMatch[1]);
      const candidate =
        parseSportyBetPayload(obj?.props?.pageProps, code, country, "html_next_data") ||
        parseSportyBetPayload(obj, code, country, "html_next_data");
      if (candidate) return candidate;
    } catch {}
  }

  // 2. Check window.__DATA__, window.__INITIAL_STATE__, window.__NUXT__
  const globals = [
    /window\.__DATA__\s*=\s*/g,
    /window\.__INITIAL_STATE__\s*=\s*/g,
    /window\.__NUXT__\s*=\s*/g
  ];
  for (const re of globals) {
    let m;
    while ((m = re.exec(html)) !== null) {
      const braceIdx = html.indexOf("{", m.index + m[0].length);
      if (braceIdx === -1 || braceIdx - (m.index + m[0].length) > 16) continue;
      const raw = extractBalancedJson(html, braceIdx);
      if (!raw) continue;
      try {
        const obj = JSON.parse(raw);
        const parsed = parseSportyBetPayload(obj, code, country, "html_window_data");
        if (parsed) return parsed;
      } catch {}
    }
  }

  // 3. Scan for inline JSON containing "outcomes"/"betSlip"/"events"/"selections" with real odds
  for (const key of ['"betSlip"', '"selections"', '"outcomes"', '"events"']) {
    let pos = html.indexOf(key);
    let attempts = 0;
    while (pos !== -1 && attempts < 6) {
      attempts++;
      const braceStart = html.lastIndexOf("{", pos);
      if (braceStart !== -1 && pos - braceStart < 4000) {
        const raw = extractBalancedJson(html, braceStart);
        if (raw && raw.includes('"odds"')) {
          try {
            const obj = JSON.parse(raw);
            const parsed = parseSportyBetPayload(obj, code, country, `html_inline_${key}`);
            if (parsed) return parsed;
          } catch {}
        }
      }
      pos = html.indexOf(key, pos + key.length);
    }
  }

  return null;
}

async function fetchWithTimeout(url, headers, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers,
      redirect: "follow",
      signal: controller.signal
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } finally {
    clearTimeout(timer);
  }
}

// Need Puppeteer / Browserless: fallback when direct HTML + JSON endpoints are blocked on Vercel IP.
async function fetchViaHeadlessBrowser(code, country) {
  const targetUrl = `https://www.sportybet.com/?shareCode=${encodeURIComponent(code)}&c=${country}`;
  const browserlessToken = process.env.BROWSERLESS_TOKEN || "";
  const browserlessBase = (
    process.env.BROWSERLESS_URL || "https://chrome.browserless.io"
  ).replace(/\/$/, "");

  if (browserlessToken) {
    try {
      const fnBody = `
        export default async ({ page }) => {
          let captured = null;
          page.on("response", async (res) => {
            try {
              const u = res.url();
              if (u.includes("/orders/share/") && res.status() === 200) {
                captured = await res.json();
              }
            } catch {}
          });
          await page.setUserAgent(${JSON.stringify(BROWSER_UA)});
          await page.goto(${JSON.stringify(targetUrl)}, { waitUntil: "networkidle2", timeout: 15000 });
          const html = await page.content();
          return { captured, html };
        };
      `;
      const res = await fetch(
        `${browserlessBase}/function?token=${encodeURIComponent(browserlessToken)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/javascript" },
          body: fnBody
        }
      );
      if (res.ok) {
        const out = await res.json().catch(() => null);
        console.log("[sportybet] browserless status:", res.status, "hasCaptured:", Boolean(out?.captured));
        if (out?.captured) {
          const parsed = parseSportyBetPayload(out.captured, code, country, "browserless_xhr");
          if (parsed) return parsed;
        }
        if (out?.html) {
          const parsed = parseEmbeddedHtmlSlip(out.html, code, country);
          if (parsed) return { ...parsed, source: "browserless_html" };
        }
      } else {
        console.log("[sportybet] browserless non-ok:", res.status);
      }
    } catch (e) {
      console.log("[sportybet] browserless error:", e?.message || e);
    }
  }

  // Optional local/serverless Puppeteer path if installed on the deployment host.
  try {
    const puppeteerMod = await import("puppeteer-core");
    const chromiumMod = await import("@sparticuz/chromium");
    const puppeteer = puppeteerMod.default || puppeteerMod;
    const chromium = chromiumMod.default || chromiumMod;
    const browser = await puppeteer.launch({
      args: chromium.args,
      defaultViewport: chromium.defaultViewport,
      executablePath: await chromium.executablePath(),
      headless: chromium.headless
    });
    try {
      const page = await browser.newPage();
      let captured = null;
      page.on("response", async (resp) => {
        try {
          if (resp.url().includes("/orders/share/") && resp.status() === 200) {
            captured = await resp.json();
          }
        } catch {}
      });
      await page.setUserAgent(BROWSER_UA);
      await page.goto(targetUrl, { waitUntil: "networkidle2", timeout: 15000 });
      if (captured) {
        const parsed = parseSportyBetPayload(captured, code, country, "puppeteer_xhr");
        if (parsed) return parsed;
      }
      const html = await page.content();
      const parsedHtml = parseEmbeddedHtmlSlip(html, code, country);
      if (parsedHtml) return { ...parsedHtml, source: "puppeteer_html" };
    } finally {
      await browser.close();
    }
  } catch (e) {
    console.log("[sportybet] puppeteer unavailable:", e?.code || e?.message || "not installed");
  }

  return null;
}

export default async function handler(req, res) {
  setCors(res, req.headers?.origin);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  const rawCode =
    req.query?.shareCode ||
    req.query?.code ||
    req.body?.shareCode ||
    req.body?.code ||
    "";
  const rawCountry = String(req.query?.c || req.body?.c || "tz").toLowerCase().trim();
  const code = String(rawCode).toUpperCase().replace(/[^A-Z0-9_-]/g, "").trim();
  const country = ALLOWED_COUNTRIES.has(rawCountry) ? rawCountry : "tz";

  if (!code || code.length < 3 || code.length > 24) {
    return res.status(200).json({ success: false, reason: "invalid_code", code, shareCode: code, country });
  }

  const htmlHeaders = {
    "User-Agent": BROWSER_UA,
    Accept: "text/html,application/xhtml+xml",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: "https://www.sportybet.com/",
    Cookie: ""
  };

  const apiHeaders = {
    "User-Agent": BROWSER_UA,
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: `https://www.sportybet.com/${country}/`,
    Cookie: ""
  };

  // STEP 1: Fetch HTML share page and extract embedded JSON (__NEXT_DATA__, window.__DATA__, selections/events/odds)
  const sharePageUrl = `https://www.sportybet.com/?shareCode=${encodeURIComponent(code)}&c=${country}`;
  try {
    const htmlRes = await fetchWithTimeout(sharePageUrl, htmlHeaders, 8000);
    console.log(
      "[sportybet] html",
      code,
      country,
      "status:",
      htmlRes.status,
      "len:",
      htmlRes.text.length,
      "snippet:",
      htmlRes.text.slice(0, 220).replace(/\s+/g, " ")
    );
    if (htmlRes.ok && htmlRes.text) {
      const parsed = parseEmbeddedHtmlSlip(htmlRes.text, code, country);
      if (parsed) return res.status(200).json(parsed);
    }
  } catch (e) {
    console.log("[sportybet] html error:", code, e?.message || e);
  }

  // STEP 2: Server-side JSON endpoints (country orders share API + requested fallback endpoints)
  const apiCandidates = [
    {
      label: "orders_share",
      url: `https://www.sportybet.com/api/${country}/orders/share/${encodeURIComponent(code)}`
    },
    {
      label: "orders_share_c",
      url: `https://www.sportybet.com/api/${country}/orders/share/${encodeURIComponent(code)}?c=${country}`
    },
    {
      label: "share_bet",
      url: `https://www.sportybet.com/api/share/bet?shareCode=${encodeURIComponent(code)}&c=${country}`
    },
    {
      label: "bet_share",
      url: `https://www.sportybet.com/api/bet/share?code=${encodeURIComponent(code)}`
    }
  ];

  for (const candidate of apiCandidates) {
    try {
      const apiRes = await fetchWithTimeout(candidate.url, apiHeaders, 8000);
      console.log(
        "[sportybet] api",
        candidate.label,
        code,
        "status:",
        apiRes.status,
        "len:",
        apiRes.text.length,
        "snippet:",
        apiRes.text.slice(0, 220).replace(/\s+/g, " ")
      );
      if (!apiRes.ok || !apiRes.text) continue;
      let json = null;
      try {
        json = JSON.parse(apiRes.text);
      } catch {
        continue;
      }
      const parsed = parseSportyBetPayload(json, code, country, candidate.label);
      if (parsed) return res.status(200).json(parsed);
    } catch (e) {
      console.log("[sportybet] api error", candidate.label, code, e?.message || e);
    }
  }

  // STEP 3: Need Puppeteer / Browserless fallback for JS-rendered / IP-challenged responses
  const browserResult = await fetchViaHeadlessBrowser(code, country);
  if (browserResult) {
    return res.status(200).json(browserResult);
  }

  console.log("[sportybet] all methods blocked/empty for", code, country, "— Need Puppeteer / Browserless");
  return res.status(200).json({
    success: false,
    reason: "blocked",
    code,
    shareCode: code,
    country,
    openUrl: sharePageUrl,
    note: "Need Puppeteer / Browserless"
  });
}

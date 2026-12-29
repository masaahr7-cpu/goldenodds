package com.example.data.model

import com.google.firebase.Timestamp
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI
import java.net.URLDecoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Result of parsing pasted link, WhatsApp text containing a link, or a plain booking code.
 */
data class ParsedSlipInput(
    val code: String,
    val bookmaker: BookmakerInfo?,
    val country: String = "tz",
    val originalText: String = "",
    val isPlainCode: Boolean = false
)

/**
 * Parses URLs (including WhatsApp share text with extra lines/emojis) or plain codes
 * into a structured booking code + detected bookmaker + country.
 */
object SlipLinkParser {
    private val urlRegex = Regex("""https?://[^\s<>"']+""", RegexOption.IGNORE_CASE)
    private val plainCodeRegex = Regex("""\b[A-Za-z0-9][A-Za-z0-9_-]{3,19}\b""")

    private val queryCodeKeys = listOf(
        "sharecode",
        "bookingcode",
        "code",
        "bcode",
        "slip",
        "slipcode",
        "ticket"
    )

    fun parse(rawInput: String): ParsedSlipInput? {
        val trimmed = rawInput.trim()
        if (trimmed.isEmpty()) return null

        // 1. Check for URL inside text (works for direct paste & WhatsApp messages)
        val urlMatch = urlRegex.find(trimmed)?.value?.trimEnd('.', ',', ';', ')', ']', '!')
        if (urlMatch != null) {
            val detectedBookie = detectBookmakerFromUrl(urlMatch)
            val country = extractQueryParam(urlMatch, "c")
                ?: detectCountryFromUrl(urlMatch)
                ?: "tz"
            val extractedCode = extractCodeFromUrl(urlMatch)
            if (!extractedCode.isNullOrBlank()) {
                return ParsedSlipInput(
                    code = extractedCode.uppercase(Locale.US),
                    bookmaker = detectedBookie,
                    country = country.lowercase(Locale.US),
                    originalText = urlMatch,
                    isPlainCode = false
                )
            }
        }

        // 2. Check for inline "code: XXXXX" or "shareCode=XXXXX" in plain WhatsApp text
        val inlineParam = Regex("""(?:shareCode|bookingCode|code)\s*[:=]\s*([A-Za-z0-9_-]{4,20})""", RegexOption.IGNORE_CASE)
            .find(trimmed)
        if (inlineParam != null) {
            val code = inlineParam.groupValues[1].uppercase(Locale.US)
            return ParsedSlipInput(
                code = code,
                bookmaker = detectBookmakerFromText(trimmed),
                country = "tz",
                originalText = trimmed,
                isPlainCode = true
            )
        }

        // 3. Fallback: single plain booking code (e.g. "5YDDMK")
        val cleanedSingle = trimmed.replace(Regex("""\s+"""), "")
        if (cleanedSingle.length in 4..20 && cleanedSingle.all { it.isLetterOrDigit() || it == '-' || it == '_' }) {
            return ParsedSlipInput(
                code = cleanedSingle.uppercase(Locale.US),
                bookmaker = detectBookmakerFromText(trimmed),
                country = "tz",
                originalText = trimmed,
                isPlainCode = true
            )
        }

        // 4. Last chance: find an alphanumeric code-like token inside short text
        val tokens = plainCodeRegex.findAll(trimmed)
            .map { it.value }
            .filter { tok -> tok.any { it.isDigit() } && tok.length in 5..14 }
            .toList()
        val best = tokens.firstOrNull()
        if (best != null) {
            return ParsedSlipInput(
                code = best.uppercase(Locale.US),
                bookmaker = detectBookmakerFromText(trimmed),
                country = "tz",
                originalText = trimmed,
                isPlainCode = true
            )
        }
        return null
    }

    fun detectBookmakerFromUrl(url: String): BookmakerInfo? {
        val lower = url.lowercase(Locale.US)
        return when {
            lower.contains("sportybet") -> findBookie("sportybet")
            lower.contains("1xbet") || lower.contains("onexbet") -> findBookie("1xbet")
            lower.contains("melbet") -> findBookie("melbet")
            lower.contains("betwinner") -> findBookie("betwinner")
            lower.contains("msport") -> findBookie("msport")
            lower.contains("betway") -> findBookie("betway")
            else -> null
        }
    }

    fun detectBookmakerFromText(text: String): BookmakerInfo? {
        val lower = text.lowercase(Locale.US)
        return when {
            lower.contains("sportybet") -> findBookie("sportybet")
            lower.contains("1xbet") || lower.contains("onexbet") -> findBookie("1xbet")
            lower.contains("melbet") -> findBookie("melbet")
            lower.contains("betwinner") -> findBookie("betwinner")
            lower.contains("msport") -> findBookie("msport")
            lower.contains("betway") -> findBookie("betway")
            else -> null
        }
    }

    private fun findBookie(shortKey: String): BookmakerInfo? =
        BOOKIES.firstOrNull {
            it.shortLabel.equals(shortKey, ignoreCase = true) ||
                it.name.contains(shortKey, ignoreCase = true)
        }

    private fun extractCodeFromUrl(url: String): String? {
        for (key in queryCodeKeys) {
            val found = extractQueryParam(url, key)
            if (!found.isNullOrBlank()) return found.trim()
        }
        // Check path segment like /share/5YDDMK or /slip/5YDDMK
        val pathCode = runCatching {
            val uri = URI(url)
            val segments = uri.path.orEmpty().split('/').filter { it.isNotBlank() }
            val idx = segments.indexOfFirst {
                it.equals("share", ignoreCase = true) ||
                    it.equals("slip", ignoreCase = true) ||
                    it.equals("booking", ignoreCase = true) ||
                    it.equals("b", ignoreCase = true)
            }
            if (idx >= 0 && idx + 1 < segments.size) {
                segments[idx + 1].takeIf { it.length in 4..20 && it.all { c -> c.isLetterOrDigit() || c == '-' || c == '_' } }
            } else null
        }.getOrNull()
        return pathCode
    }

    private fun extractQueryParam(url: String, key: String): String? {
        val query = runCatching { URI(url).rawQuery }.getOrNull()
            ?: url.substringAfter('?', "").substringBefore('#').takeIf { it.isNotBlank() }
            ?: return null
        return query.split('&').firstNotNullOfOrNull { pair ->
            val k = pair.substringBefore('=')
            val v = pair.substringAfter('=', "")
            if (k.equals(key, ignoreCase = true) && v.isNotBlank()) {
                runCatching { URLDecoder.decode(v, "UTF-8") }.getOrDefault(v)
            } else null
        }
    }

    private fun detectCountryFromUrl(url: String): String? {
        val lower = url.lowercase(Locale.US)
        return when {
            lower.contains(".co.tz") || lower.contains("/tz/") || lower.contains("c=tz") -> "tz"
            lower.contains(".co.ke") || lower.contains("/ke/") || lower.contains("c=ke") -> "ke"
            lower.contains(".com.ng") || lower.contains("/ng/") || lower.contains("c=ng") -> "ng"
            lower.contains(".com.gh") || lower.contains("/gh/") || lower.contains("c=gh") -> "gh"
            lower.contains(".co.ug") || lower.contains("/ug/") || lower.contains("c=ug") -> "ug"
            else -> null
        }
    }

    fun countryLabel(code: String): String = when (code.lowercase(Locale.US)) {
        "tz" -> "Tanzania"
        "ke" -> "Kenya"
        "ng" -> "Nigeria"
        "gh" -> "Ghana"
        "ug" -> "Uganda"
        else -> code.uppercase(Locale.US)
    }
}

enum class SlipLegStatus(val label: String) {
    UPCOMING("UPCOMING"),
    LIVE("LIVE"),
    WON("WON"),
    LOST("LOST");

    companion object {
        fun fromRaw(raw: String): SlipLegStatus = when (raw.uppercase(Locale.US).trim()) {
            "LIVE", "IN_PLAY", "INPLAY", "HT" -> LIVE
            "WON", "WIN", "SETTLED_WON" -> WON
            "LOST", "LOSE", "LOSS", "SETTLED_LOST" -> LOST
            else -> UPCOMING
        }
    }
}

data class PastedSlipLeg(
    val index: Int,
    val matchTitle: String,
    val homeTeam: String,
    val awayTeam: String,
    val league: String = "Football",
    val market: String,
    val pick: String,
    val odds: Double,
    val sport: String = "Football",
    val kickoffIso: String = "",
    val kickoffEat: String = "",
    val status: SlipLegStatus = SlipLegStatus.UPCOMING,
    val liveScore: String? = null,
    val liveMinute: String? = null,
    val matchId: String = ""
) {
    val stableId: String
        get() = matchId.ifBlank { "${homeTeam}_${awayTeam}_${market}_$pick" }
            .replace(Regex("[^a-zA-Z0-9_]"), "_")
            .lowercase(Locale.US)

    fun toAccaSelection(): AccaSelection {
        val fxId = matchId.ifBlank { "${homeTeam}_vs_${awayTeam}" }
        return AccaSelection(
            id = AccaSelection.key(fxId, market, pick),
            fixtureId = fxId,
            matchLabel = matchTitle.ifBlank { "$homeTeam vs $awayTeam" },
            league = league.ifBlank { sport },
            market = market,
            selection = pick,
            odds = odds,
            kickoff = kickoffEat.ifBlank { "Today" }
        )
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("index", index)
        put("matchTitle", matchTitle)
        put("homeTeam", homeTeam)
        put("awayTeam", awayTeam)
        put("league", league)
        put("market", market)
        put("pick", pick)
        put("odds", odds)
        put("sport", sport)
        put("kickoffIso", kickoffIso)
        put("kickoffEat", kickoffEat)
        put("status", status.name)
        put("liveScore", liveScore ?: "")
        put("liveMinute", liveMinute ?: "")
        put("matchId", matchId)
    }

    companion object {
        fun fromJson(o: JSONObject, fallbackIndex: Int): PastedSlipLeg {
            val home = o.optString("homeTeam").ifBlank { o.optString("home") }
            val away = o.optString("awayTeam").ifBlank { o.optString("away") }
            val title = o.optString("matchTitle").ifBlank {
                o.optString("match").ifBlank {
                    if (home.isNotBlank() && away.isNotBlank()) "$home vs $away" else "Match #$fallbackIndex"
                }
            }
            val parsedHome = home.ifBlank { title.substringBefore(" vs ").trim() }
            val parsedAway = away.ifBlank { title.substringAfter(" vs ", "").trim() }
            val iso = o.optString("kickoffIso").ifBlank { o.optString("kickoff") }
            val eat = o.optString("kickoffEat").ifBlank { formatEatKickoff(iso) }
            return PastedSlipLeg(
                index = o.optInt("index", fallbackIndex),
                matchTitle = title,
                homeTeam = parsedHome,
                awayTeam = parsedAway,
                league = o.optString("league").ifBlank { "Football" },
                market = o.optString("market").ifBlank { "1X2" },
                pick = o.optString("pick").ifBlank { o.optString("selection").ifBlank { "1" } },
                odds = o.optDouble("odds", 1.0).coerceAtLeast(1.0),
                sport = o.optString("sport").ifBlank { "Football" },
                kickoffIso = iso,
                kickoffEat = eat,
                status = SlipLegStatus.fromRaw(o.optString("status", "UPCOMING")),
                liveScore = o.optString("liveScore").takeIf { it.isNotBlank() },
                liveMinute = o.optString("liveMinute").takeIf { it.isNotBlank() },
                matchId = o.optString("matchId")
            )
        }
    }
}

data class PastedSlipData(
    val cacheKey: String,
    val bookmakerName: String,
    val bookmakerKey: String,
    val country: String = "tz",
    val code: String,
    val originalUrl: String = "",
    val legs: List<PastedSlipLeg>,
    val totalOdds: Double,
    val startsLabelEat: String = "",
    val fetchedAtMs: Long = System.currentTimeMillis(),
    val fromCache: Boolean = false,
    val viewCount: Int = 1,
    val isFollowing: Boolean = false,
    val isSaved: Boolean = false
) {
    val bookmakerInfo: BookmakerInfo
        get() = BOOKIES.firstOrNull {
            it.name.equals(bookmakerName, ignoreCase = true) ||
                it.shortLabel.equals(bookmakerKey, ignoreCase = true) ||
                it.shortLabel.equals(bookmakerName, ignoreCase = true)
        } ?: BOOKIES.first()

    val displayHeaderSubtitle: String
        get() = "${bookmakerInfo.shortLabel} ${SlipLinkParser.countryLabel(country)} - $code"

    val computedTotalOdds: Double
        get() = if (legs.isEmpty()) totalOdds else legs.fold(1.0) { acc, l -> acc * l.odds }

    fun directShareLink(): String {
        val base = bookmakerInfo.buildDeepLink(code)
        return if (bookmakerInfo.supportsDirectShareLink && country.equals("tz", ignoreCase = true) && !base.contains("c=")) {
            "$base&c=tz"
        } else base
    }

    fun formatForWhiteLabelShare(): String {
        val sb = StringBuilder()
        sb.appendLine("GOLDENODDS SLIP")
        sb.appendLine(displayHeaderSubtitle)
        if (startsLabelEat.isNotBlank()) {
            sb.appendLine("Starts: $startsLabelEat")
        }
        sb.appendLine()
        legs.forEachIndexed { idx, leg ->
            val st = when (leg.status) {
                SlipLegStatus.WON -> " [WON]"
                SlipLegStatus.LOST -> " [LOST]"
                SlipLegStatus.LIVE -> " [LIVE ${leg.liveScore.orEmpty()} ${leg.liveMinute.orEmpty()}]".trimEnd()
                SlipLegStatus.UPCOMING -> ""
            }
            sb.appendLine("${idx + 1}. ${leg.matchTitle} · ${leg.market}: ${leg.pick} @ ${"%.2f".format(leg.odds)}$st")
        }
        sb.appendLine()
        sb.appendLine("Total Odds: ${"%.2f".format(computedTotalOdds)} (${legs.size} Legs)")
        sb.appendLine("Open in GOLDENODDS: https://goldenodds.app/slip/${bookmakerInfo.shortLabel.lowercase(Locale.US)}/$code")
        sb.append("18+ Only | GBT Tanzania: 0800 110 051")
        return sb.toString()
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("cacheKey", cacheKey)
        put("bookmakerName", bookmakerName)
        put("bookmakerKey", bookmakerKey)
        put("country", country)
        put("code", code)
        put("originalUrl", originalUrl)
        put("totalOdds", computedTotalOdds)
        put("startsLabelEat", startsLabelEat)
        put("fetchedAtMs", fetchedAtMs)
        put("viewCount", viewCount)
        put("legs", JSONArray().apply { legs.forEach { put(it.toJson()) } })
    }

    companion object {
        fun buildCacheKey(bookieShort: String, code: String): String =
            "${bookieShort.trim().lowercase(Locale.US)}_${code.trim().uppercase(Locale.US)}"
                .replace(Regex("[^a-zA-Z0-9_-]"), "_")

        fun fromJson(o: JSONObject, fromCache: Boolean = false): PastedSlipData {
            val arr = o.optJSONArray("legs") ?: JSONArray()
            val legs = buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    add(PastedSlipLeg.fromJson(obj, i + 1))
                }
            }
            val code = o.optString("code").uppercase(Locale.US)
            val bKey = o.optString("bookmakerKey").ifBlank { "sportybet" }
            val bName = o.optString("bookmakerName").ifBlank {
                BOOKIES.firstOrNull { it.shortLabel.equals(bKey, ignoreCase = true) }?.name ?: DEFAULT_BOOKIE_NAME
            }
            val calcTotal = o.optDouble("totalOdds", 0.0).takeIf { it > 1.0 }
                ?: legs.fold(1.0) { acc, l -> acc * l.odds }
            val starts = o.optString("startsLabelEat").ifBlank {
                legs.firstOrNull { it.kickoffEat.isNotBlank() }?.kickoffEat.orEmpty()
            }
            return PastedSlipData(
                cacheKey = o.optString("cacheKey").ifBlank { buildCacheKey(bKey, code) },
                bookmakerName = bName,
                bookmakerKey = bKey,
                country = o.optString("country", "tz"),
                code = code,
                originalUrl = o.optString("originalUrl"),
                legs = legs,
                totalOdds = calcTotal,
                startsLabelEat = starts,
                fetchedAtMs = o.optLong("fetchedAtMs", System.currentTimeMillis()),
                fromCache = fromCache,
                viewCount = o.optInt("viewCount", 1)
            )
        }

        fun encodeList(list: List<PastedSlipData>): String =
            JSONArray().apply { list.forEach { put(it.toJson()) } }.toString()

        fun decodeList(raw: String): List<PastedSlipData> {
            if (raw.isBlank()) return emptyList()
            return runCatching {
                val arr = JSONArray(raw)
                buildList {
                    for (i in 0 until arr.length()) {
                        val obj = arr.optJSONObject(i) ?: continue
                        add(fromJson(obj, fromCache = true))
                    }
                }
            }.getOrDefault(emptyList())
        }
    }
}

data class SlipConversionResult(
    val cacheKey: String,
    val fromBookieName: String,
    val toBookieName: String,
    val sourceCode: String,
    val convertedCode: String?,
    val deepLink: String?,
    val totalOdds: Double,
    val failedLegs: List<String> = emptyList(),
    val fromCache: Boolean = false,
    val success: Boolean,
    val message: String
)

data class TrendingPastedSlip(
    val cacheKey: String,
    val bookmakerName: String,
    val bookmakerKey: String,
    val code: String,
    val totalOdds: Double,
    val legsCount: Int,
    val views: Int,
    val conversions: Int = 0
)

data class SlipSystemMetrics(
    val online: Boolean = false,
    val creditsRemaining: Int? = null,
    val viewsToday: Int = 0,
    val conversionsToday: Int = 0,
    val clicksByBookie: Map<String, Int> = emptyMap(),
    val trendingSlips: List<TrendingPastedSlip> = emptyList(),
    val checkedAtMs: Long = 0L
)

data class CreatedSlipResult(
    val success: Boolean,
    val originalCode: String = "",
    val newCode: String = "",
    val newLink: String = "",
    val totalOdds: Double = 1.0,
    val failedLeg: String = "",
    val reason: String = ""
)

data class PasteSlipUiState(
    val rawInput: String = "",
    val parsedInput: ParsedSlipInput? = null,
    val selectedBookmakerName: String = DEFAULT_BOOKIE_NAME,
    val isLoading: Boolean = false,
    val isRefreshing: Boolean = false,
    val activeSlip: PastedSlipData? = null,
    val errorMessage: String? = null,
    val showManualFallback: Boolean = false,
    val lastAttemptedCode: String = "",
    val stakeTzs: Long = 2000L,
    val editedSlipSaved: Boolean = false,
    val isCreatingNewCode: Boolean = false,
    val createdSlipResult: CreatedSlipResult? = null,
    val convertingToBookie: String? = null,
    val conversionsByBookie: Map<String, SlipConversionResult> = emptyMap(),
    val guestViewsRemaining: Int = GUEST_DAILY_SLIP_VIEW_LIMIT,
    val isUnlimitedQuota: Boolean = false,
    val savedSlips: List<PastedSlipData> = emptyList(),
    val trendingSlips: List<TrendingPastedSlip> = emptyList(),
    val followedSlipKeys: Set<String> = emptySet()
)

const val GUEST_DAILY_SLIP_VIEW_LIMIT = 5
const val GENERIC_SLIP_NOT_FOUND_ERROR = "Slip haijapatikana, check code"

fun formatEatKickoff(rawIso: String): String {
    if (rawIso.isBlank()) return "Today EAT"
    val patterns = listOf(
        "yyyy-MM-dd'T'HH:mm:ss'Z'",
        "yyyy-MM-dd'T'HH:mm'Z'",
        "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
        "yyyy-MM-dd HH:mm:ss",
        "yyyy-MM-dd HH:mm"
    )
    for (p in patterns) {
        val parsed = runCatching {
            val parser = SimpleDateFormat(p, Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }
            parser.parse(rawIso)
        }.getOrNull()
        if (parsed != null) {
            val out = SimpleDateFormat("dd MMM, HH:mm", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("Africa/Dar_es_Salaam")
            }
            return "${out.format(parsed)} EAT"
        }
    }
    return rawIso
}

fun todayEatDateKey(): String {
    val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("Africa/Dar_es_Salaam")
    }
    return fmt.format(Date())
}

/**
 * Cross-matches pasted slip legs against live football matches (free live feed + manual TZ matches)
 * so scores, minutes, and UPCOMING/LIVE/WON/LOST status update on refresh without spending extra credits.
 */
fun enrichSlipWithLiveMatches(slip: PastedSlipData, liveMatches: List<LiveMatch>): PastedSlipData {
    if (liveMatches.isEmpty() || slip.legs.isEmpty()) return slip
    val updatedLegs = slip.legs.map { leg ->
        val matched = liveMatches.firstOrNull { m ->
            val hMatch = teamsLikelyMatch(leg.homeTeam, m.homeName) || teamsLikelyMatch(leg.homeTeam, m.homeShort)
            val aMatch = teamsLikelyMatch(leg.awayTeam, m.awayName) || teamsLikelyMatch(leg.awayTeam, m.awayShort)
            hMatch && aMatch
        }
        if (matched == null) return@map leg

        val scoreText = if (matched.homeScore != null && matched.awayScore != null) {
            "${matched.homeScore} - ${matched.awayScore}"
        } else null

        val derivedStatus = when {
            matched.isLive -> SlipLegStatus.LIVE
            matched.isFinished && matched.homeScore != null && matched.awayScore != null -> {
                evaluateLegOutcome(leg.market, leg.pick, matched.homeScore, matched.awayScore)
                    ?: leg.status
            }
            else -> leg.status
        }

        leg.copy(
            status = derivedStatus,
            liveScore = scoreText ?: leg.liveScore,
            liveMinute = if (matched.isLive) matched.badgeLabel else if (matched.isFinished) "FT" else leg.liveMinute,
            kickoffEat = leg.kickoffEat.ifBlank { matched.kickoffEatLabel }
        )
    }
    return slip.copy(legs = updatedLegs)
}

private fun teamsLikelyMatch(a: String, b: String): Boolean {
    val na = normalizeTeamName(a)
    val nb = normalizeTeamName(b)
    if (na.isEmpty() || nb.isEmpty()) return false
    return na == nb || na.contains(nb) || nb.contains(na)
}

private fun normalizeTeamName(raw: String): String =
    raw.lowercase(Locale.US)
        .replace(Regex("""\b(fc|sc|cf|afc|ac|as|fk|sk|utd|united|city|sporting|club)\b"""), "")
        .replace(Regex("""[^a-z0-9]"""), "")
        .trim()

private fun evaluateLegOutcome(market: String, pick: String, h: Int, a: Int): SlipLegStatus? {
    val m = market.lowercase(Locale.US)
    val p = pick.lowercase(Locale.US)
    val total = h + a
    return when {
        m.contains("1x2") || m.contains("match result") || m.contains("full time") -> when {
            p == "1" || p.contains("home") -> if (h > a) SlipLegStatus.WON else SlipLegStatus.LOST
            p == "x" || p.contains("draw") -> if (h == a) SlipLegStatus.WON else SlipLegStatus.LOST
            p == "2" || p.contains("away") -> if (a > h) SlipLegStatus.WON else SlipLegStatus.LOST
            else -> null
        }
        m.contains("btts") || m.contains("both teams") -> {
            val both = h > 0 && a > 0
            when {
                p.contains("yes") -> if (both) SlipLegStatus.WON else SlipLegStatus.LOST
                p.contains("no") -> if (!both) SlipLegStatus.WON else SlipLegStatus.LOST
                else -> null
            }
        }
        m.contains("over") || p.startsWith("over") -> {
            val line = Regex("""(\d+(?:\.\d+)?)""").find("$p $m")?.groupValues?.get(1)?.toDoubleOrNull() ?: return null
            if (total > line) SlipLegStatus.WON else SlipLegStatus.LOST
        }
        m.contains("under") || p.startsWith("under") -> {
            val line = Regex("""(\d+(?:\.\d+)?)""").find("$p $m")?.groupValues?.get(1)?.toDoubleOrNull() ?: return null
            if (total < line) SlipLegStatus.WON else SlipLegStatus.LOST
        }
        else -> null
    }
}

fun Timestamp?.toEpochMs(): Long = this?.toDate()?.time ?: System.currentTimeMillis()

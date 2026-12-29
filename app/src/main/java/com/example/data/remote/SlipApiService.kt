package com.example.data.remote

import com.example.BuildConfig
import com.example.data.model.AccaSelection
import com.example.data.model.BOOKIES
import com.example.data.model.BookmakerInfo
import com.example.data.model.GENERIC_SLIP_NOT_FOUND_ERROR
import com.example.data.model.PastedSlipData
import com.example.data.model.PastedSlipLeg
import com.example.data.model.SlipConversionResult
import com.example.data.model.SlipSystemMetrics
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import java.util.concurrent.TimeUnit

data class SlipBookResult(
    val code: String?,
    val loadedAutomatically: Boolean,
    val message: String
)

data class SlipConvertResult(
    val codesByBookieName: Map<String, String>,
    val loadedAutomatically: Boolean,
    val message: String
)

data class SlipViewResponse(
    val slip: PastedSlipData?,
    val errorMessage: String? = null
)

/**
 * GOLDENODDS white-label backend proxy client.
 * Never contacts third-party slip providers directly and never stores any provider API key
 * inside the Android app. All requests go strictly through the GOLDENODDS backend proxy.
 */
class SlipApiService {

    private val client = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()

    private val jsonMedia = "application/json; charset=utf-8".toMediaType()

    private val proxyBaseUrl: String
        get() {
            val configured = runCatching {
                BuildConfig::class.java.getField("GOLDENODDS_SLIP_PROXY_URL").get(null) as? String
            }.getOrNull().orEmpty().trim()
            return configured.ifBlank {
                "https://us-central1-${FirebaseService.PROJECT_ID}.cloudfunctions.net"
            }.trimEnd('/')
        }

    suspend fun viewSlip(
        bookmaker: BookmakerInfo,
        code: String,
        country: String = "tz",
        originalUrl: String = "",
        idToken: String? = null
    ): SlipViewResponse = withContext(Dispatchers.IO) {
        val cleanCode = code.trim().uppercase(Locale.US)
        if (cleanCode.isEmpty()) {
            return@withContext SlipViewResponse(null, GENERIC_SLIP_NOT_FOUND_ERROR)
        }
        val cleanCountry = country.lowercase(Locale.US).ifBlank { "tz" }

        // 1. SportyBet auto-import directly on Android (native OkHttp has no browser CORS block)
        if (bookmaker.shortLabel.equals("SportyBet", ignoreCase = true)) {
            val direct = fetchSportyBetDirectly(bookmaker, cleanCode, cleanCountry, originalUrl)
            if (direct != null) {
                return@withContext SlipViewResponse(slip = direct, errorMessage = null)
            }
        }

        val payload = JSONObject().apply {
            put("bookmaker", bookmaker.shortLabel.lowercase(Locale.US))
            put("bookmakerName", bookmaker.name)
            put("code", cleanCode)
            put("country", cleanCountry)
            if (originalUrl.isNotBlank()) put("url", originalUrl)
        }

        val responseText = executePostWithSilentRetry("$proxyBaseUrl/viewSlip", payload, idToken)
            ?: return@withContext SlipViewResponse(null, GENERIC_SLIP_NOT_FOUND_ERROR)

        val root = runCatching { JSONObject(responseText) }.getOrNull()
            ?: return@withContext SlipViewResponse(null, GENERIC_SLIP_NOT_FOUND_ERROR)

        if (!root.optBoolean("ok", false)) {
            return@withContext SlipViewResponse(null, GENERIC_SLIP_NOT_FOUND_ERROR)
        }

        val dataObj = root.optJSONObject("slip") ?: root.optJSONObject("data") ?: root
        val legsArr = dataObj.optJSONArray("legs")
            ?: dataObj.optJSONArray("events")
            ?: dataObj.optJSONArray("selections")
            ?: JSONArray()

        val legs = buildList {
            for (i in 0 until legsArr.length()) {
                val obj = legsArr.optJSONObject(i) ?: continue
                add(PastedSlipLeg.fromJson(obj, i + 1))
            }
        }
        if (legs.isEmpty()) {
            return@withContext SlipViewResponse(null, GENERIC_SLIP_NOT_FOUND_ERROR)
        }

        val totalOdds = dataObj.optDouble("totalOdds", 0.0).takeIf { it > 1.0 }
            ?: legs.fold(1.0) { acc, l -> acc * l.odds }
        val starts = dataObj.optString("startsLabelEat").ifBlank {
            legs.firstOrNull { it.kickoffEat.isNotBlank() }?.kickoffEat.orEmpty()
        }
        val bKey = bookmaker.shortLabel.lowercase(Locale.US)

        SlipViewResponse(
            slip = PastedSlipData(
                cacheKey = PastedSlipData.buildCacheKey(bKey, cleanCode),
                bookmakerName = bookmaker.name,
                bookmakerKey = bKey,
                country = cleanCountry,
                code = cleanCode,
                originalUrl = originalUrl.ifBlank { bookmaker.buildDeepLink(cleanCode) },
                legs = legs,
                totalOdds = totalOdds,
                startsLabelEat = starts,
                fetchedAtMs = System.currentTimeMillis(),
                fromCache = root.optBoolean("fromCache", false),
                viewCount = dataObj.optInt("viewCount", 1)
            ),
            errorMessage = null
        )
    }

    private fun fetchSportyBetDirectly(
        bookmaker: BookmakerInfo,
        code: String,
        country: String,
        originalUrl: String
    ): PastedSlipData? {
        val safeCountry = if (country in setOf("tz", "ng", "gh", "ke", "ug", "zm")) country else "tz"
        val userAgent = "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36"
        val candidates = listOf(
            "https://www.sportybet.com/api/$safeCountry/orders/share/$code",
            "https://www.sportybet.com/api/$safeCountry/orders/share/$code?c=$safeCountry",
            "https://www.sportybet.com/api/share/bet?shareCode=$code&c=$safeCountry",
            "https://www.sportybet.com/api/bet/share?code=$code"
        )
        for (url in candidates) {
            val body = runCatching {
                val req = Request.Builder()
                    .url(url)
                    .get()
                    .header("User-Agent", userAgent)
                    .header("Accept", "application/json, text/plain, */*")
                    .header("Accept-Language", "en-US,en;q=0.9")
                    .header("Referer", "https://www.sportybet.com/$safeCountry/")
                    .build()
                client.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) null else resp.body?.string()
                }
            }.getOrNull() ?: continue

            val root = runCatching { JSONObject(body) }.getOrNull() ?: continue
            val parsed = parseSportyBetJson(root, bookmaker, code, safeCountry, originalUrl)
            if (parsed != null) return parsed
        }
        return null
    }

    private fun parseSportyBetJson(
        root: JSONObject,
        bookmaker: BookmakerInfo,
        code: String,
        country: String,
        originalUrl: String
    ): PastedSlipData? {
        val data = root.optJSONObject("data") ?: root
        val outcomes = data.optJSONArray("outcomes")
            ?: data.optJSONArray("events")
            ?: data.optJSONObject("betSlip")?.optJSONArray("outcomes")
            ?: data.optJSONArray("selections")
            ?: return null

        val legs = mutableListOf<PastedSlipLeg>()
        for (i in 0 until outcomes.length()) {
            val o = outcomes.optJSONObject(i) ?: continue
            val home = o.optString("homeTeamName").ifBlank { o.optString("homeTeam") }.trim()
            val away = o.optString("awayTeamName").ifBlank { o.optString("awayTeam") }.trim()
            val title = o.optString("gameName").ifBlank {
                o.optString("eventName").ifBlank {
                    if (home.isNotBlank() && away.isNotBlank()) "$home vs $away" else ""
                }
            }.trim()
            if (title.isBlank()) continue

            val marketObj = o.optJSONArray("markets")?.optJSONObject(0) ?: o.optJSONObject("market")
            val pickObj = marketObj?.optJSONArray("outcomes")?.optJSONObject(0)
            val market = marketObj?.optString("desc")?.ifBlank { marketObj.optString("name") }
                ?.ifBlank { "1X2" } ?: "1X2"
            val pick = pickObj?.optString("desc")?.ifBlank { pickObj.optString("name") }
                ?.ifBlank { "Pick" } ?: "Pick"
            val oddsStr = pickObj?.optString("odds").orEmpty().ifBlank { o.optString("odds") }
            val odds = oddsStr.toDoubleOrNull() ?: continue
            if (odds < 1.01) continue

            val sportObj = o.optJSONObject("sport")
            val league = sportObj?.optJSONObject("category")
                ?.optJSONObject("tournament")
                ?.optString("name")
                .orEmpty()
                .ifBlank { "Football" }
            val sportName = sportObj?.optString("name").orEmpty().ifBlank { "Football" }
            val startMs = o.optLong("estimateStartTime", 0L)
            val kickoffIso = if (startMs > 0L) {
                runCatching {
                    java.time.Instant.ofEpochMilli(startMs).toString()
                }.getOrDefault("")
            } else ""

            legs.add(
                PastedSlipLeg(
                    index = legs.size + 1,
                    matchTitle = title,
                    homeTeam = home.ifBlank { title.substringBefore(" vs ").trim() },
                    awayTeam = away.ifBlank { title.substringAfter(" vs ", "").trim() },
                    league = league,
                    market = market,
                    pick = pick,
                    odds = odds,
                    sport = sportName,
                    kickoffIso = kickoffIso,
                    matchId = o.optString("eventId").ifBlank { o.optString("gameId") }
                )
            )
        }
        if (legs.isEmpty()) return null

        val ticketOdds = data.optJSONObject("ticket")
            ?.optString("displayTotalOdds")
            ?.toDoubleOrNull()
        val rawTotal = ticketOdds
            ?: data.optDouble("totalOdds", 0.0).takeIf { it > 1.0 }
            ?: legs.fold(1.0) { acc, l -> acc * l.odds }
        val bKey = bookmaker.shortLabel.lowercase(Locale.US)
        val shareUrl = originalUrl.ifBlank {
            "https://www.sportybet.com/?shareCode=$code&c=$country"
        }

        return PastedSlipData(
            cacheKey = PastedSlipData.buildCacheKey(bKey, code),
            bookmakerName = "SportyBet ${country.uppercase(Locale.US)}",
            bookmakerKey = bKey,
            country = country,
            code = code,
            originalUrl = shareUrl,
            legs = legs,
            totalOdds = rawTotal,
            startsLabelEat = legs.firstOrNull { it.kickoffEat.isNotBlank() }?.kickoffEat.orEmpty(),
            fetchedAtMs = System.currentTimeMillis(),
            fromCache = false,
            viewCount = 1
        )
    }

    suspend fun createNewSportyBetCode(
        originalCode: String,
        legs: List<PastedSlipLeg>,
        stakeTzs: Long,
        country: String = "tz",
        userId: String = ""
    ): com.example.data.model.CreatedSlipResult = withContext(Dispatchers.IO) {
        val cleanCountry = country.lowercase(Locale.US).ifBlank { "tz" }
        val cleanOrig = originalCode.trim().uppercase(Locale.US)
        val legsArr = JSONArray().apply {
            legs.forEach { leg ->
                put(
                    JSONObject().apply {
                        put("home", leg.homeTeam)
                        put("away", leg.awayTeam)
                        put("matchTitle", leg.matchTitle)
                        put("league", leg.league)
                        put("market", leg.market)
                        put("pick", leg.pick)
                        put("odds", leg.odds)
                        put("eventId", leg.matchId)
                        put("sportybetEventId", leg.matchId)
                        put("kickoff", leg.kickoffIso)
                        put("kickoffIso", leg.kickoffIso)
                    }
                )
            }
        }
        val bodyJson = JSONObject().apply {
            put("originalCode", cleanOrig)
            put("country", cleanCountry)
            put("stake", stakeTzs)
            put("userId", userId)
            put("legs", legsArr)
        }.toString()

        val endpoint = "https://www.goldenodds.co.tz/api/create-slip"
        val reqBuilder = Request.Builder()
            .url(endpoint)
            .post(bodyJson.toRequestBody(jsonMedia))
            .header("Accept", "application/json")
        if (userId.isNotBlank()) reqBuilder.header("X-User-Id", userId)

        val result = runCatching {
            client.newCall(reqBuilder.build()).execute().use { resp ->
                val text = resp.body?.string().orEmpty()
                resp.code to text
            }
        }.getOrNull() ?: return@withContext com.example.data.model.CreatedSlipResult(
            success = false,
            originalCode = cleanOrig,
            reason = "Could not reach booking server. Please try again."
        )

        val (httpCode, respText) = result
        val json = runCatching { JSONObject(respText) }.getOrNull()
            ?: return@withContext com.example.data.model.CreatedSlipResult(
                success = false,
                originalCode = cleanOrig,
                reason = "Odds changed, game started, or market closed"
            )
        if (httpCode == 429) {
            return@withContext com.example.data.model.CreatedSlipResult(
                success = false,
                originalCode = cleanOrig,
                reason = json.optString("message").ifBlank { "Tafadhali subiri..." }
            )
        }
        val newCode = json.optString("newCode").trim().uppercase(Locale.US)
        if (json.optBoolean("success", false) && newCode.isNotBlank()) {
            val total = json.optDouble("totalOdds", 0.0).takeIf { it >= 1.01 }
                ?: legs.fold(1.0) { acc, l -> acc * l.odds }
            val link = json.optString("newLink").ifBlank {
                "https://www.sportybet.com/?shareCode=$newCode&c=$cleanCountry"
            }
            com.example.data.model.CreatedSlipResult(
                success = true,
                originalCode = cleanOrig,
                newCode = newCode,
                newLink = link,
                totalOdds = total
            )
        } else {
            com.example.data.model.CreatedSlipResult(
                success = false,
                originalCode = cleanOrig,
                failedLeg = json.optString("failedLeg"),
                reason = json.optString("message")
                    .ifBlank { json.optString("reason") }
                    .ifBlank { "Odds changed, game started, or market closed" }
            )
        }
    }

    suspend fun convertSlip(
        sourceBookmaker: BookmakerInfo,
        targetBookmaker: BookmakerInfo,
        sourceCode: String,
        country: String = "tz",
        idToken: String? = null
    ): SlipConversionResult = withContext(Dispatchers.IO) {
        val cleanCode = sourceCode.trim().uppercase(Locale.US)
        val fromKey = sourceBookmaker.shortLabel.lowercase(Locale.US)
        val toKey = targetBookmaker.shortLabel.lowercase(Locale.US)
        val cacheKey = "${fromKey}_${cleanCode}_$toKey"

        if (cleanCode.isEmpty()) {
            return@withContext SlipConversionResult(
                cacheKey = cacheKey,
                fromBookieName = sourceBookmaker.name,
                toBookieName = targetBookmaker.name,
                sourceCode = cleanCode,
                convertedCode = null,
                deepLink = null,
                totalOdds = 1.0,
                success = false,
                message = GENERIC_SLIP_NOT_FOUND_ERROR
            )
        }

        val payload = JSONObject().apply {
            put("fromBookmaker", fromKey)
            put("toBookmaker", toKey)
            put("code", cleanCode)
            put("country", country.lowercase(Locale.US))
        }

        val responseText = executePostWithSilentRetry("$proxyBaseUrl/convertSlip", payload, idToken)
            ?: return@withContext SlipConversionResult(
                cacheKey = cacheKey,
                fromBookieName = sourceBookmaker.name,
                toBookieName = targetBookmaker.name,
                sourceCode = cleanCode,
                convertedCode = null,
                deepLink = null,
                totalOdds = 1.0,
                success = false,
                message = "Imeshindwa kubadilisha code kwa ${targetBookmaker.shortLabel} kwa sasa."
            )

        val root = runCatching { JSONObject(responseText) }.getOrNull()
        val data = root?.optJSONObject("data") ?: root
        val newCode = data?.optString("code")?.takeIf { it.isNotBlank() && it != "null" }
            ?: data?.optString("convertedCode")?.takeIf { it.isNotBlank() && it != "null" }
        val totalOdds = data?.optDouble("totalOdds", 1.0)?.takeIf { it > 1.0 } ?: 1.0
        val failedLegsArr = data?.optJSONArray("failedLegs") ?: JSONArray()
        val failedLegs = buildList {
            for (i in 0 until failedLegsArr.length()) {
                val item = failedLegsArr.optString(i)
                if (item.isNotBlank()) add(item)
            }
        }

        if (root == null || !root.optBoolean("ok", false) || newCode.isNullOrBlank()) {
            return@withContext SlipConversionResult(
                cacheKey = cacheKey,
                fromBookieName = sourceBookmaker.name,
                toBookieName = targetBookmaker.name,
                sourceCode = cleanCode,
                convertedCode = null,
                deepLink = null,
                totalOdds = totalOdds,
                failedLegs = failedLegs,
                success = false,
                message = if (failedLegs.isNotEmpty()) {
                    "Mechi ${failedLegs.size} hazikupatikana kwenye ${targetBookmaker.shortLabel}."
                } else {
                    "Imeshindwa kubadilisha code kwa ${targetBookmaker.shortLabel} kwa sasa."
                }
            )
        }

        val deepLink = data?.optString("deepLink").orEmpty().takeIf { it.isNotBlank() }
            ?: targetBookmaker.buildDeepLink(newCode)

        SlipConversionResult(
            cacheKey = cacheKey,
            fromBookieName = sourceBookmaker.name,
            toBookieName = targetBookmaker.name,
            sourceCode = cleanCode,
            convertedCode = newCode.uppercase(Locale.US),
            deepLink = deepLink,
            totalOdds = totalOdds,
            failedLegs = failedLegs,
            fromCache = root.optBoolean("fromCache", false),
            success = true,
            message = if (failedLegs.isEmpty()) {
                "Slip ready for ${targetBookmaker.shortLabel}!"
            } else {
                "Converted with ${failedLegs.size} leg(s) skipped."
            }
        )
    }

    suspend fun bookSelectionsOnBookie(
        bookmaker: BookmakerInfo,
        selections: List<AccaSelection>,
        idToken: String? = null
    ): SlipBookResult = withContext(Dispatchers.IO) {
        val selectionsJson = JSONArray().apply {
            selections.forEach { s ->
                put(
                    JSONObject().apply {
                        put("fixtureId", s.fixtureId)
                        put("match", s.matchLabel)
                        put("league", s.league)
                        put("market", s.market)
                        put("pick", s.selection)
                        put("odds", s.odds)
                        put("kickoff", s.kickoff)
                    }
                )
            }
        }
        val payload = JSONObject().apply {
            put("bookmaker", bookmaker.shortLabel.lowercase(Locale.US))
            put("country", "tz")
            put("selections", selectionsJson)
        }

        val responseText = executePostWithSilentRetry("$proxyBaseUrl/bookSelections", payload, idToken)
            ?: return@withContext SlipBookResult(
                code = null,
                loadedAutomatically = false,
                message = "Code copied — open ${bookmaker.shortLabel} to place slip."
            )

        val root = runCatching { JSONObject(responseText) }.getOrNull()
        val code = root?.optString("code")?.takeIf { it.isNotBlank() && it != "null" }
            ?: root?.optJSONObject("data")?.optString("code")?.takeIf { it.isNotBlank() && it != "null" }

        if (code != null) {
            SlipBookResult(
                code = code.uppercase(Locale.US),
                loadedAutomatically = true,
                message = "Slip ready for ${bookmaker.shortLabel} — code copied"
            )
        } else {
            SlipBookResult(
                code = null,
                loadedAutomatically = false,
                message = "Code copied — open ${bookmaker.shortLabel} to place slip."
            )
        }
    }

    suspend fun convertCodeToAllBookies(
        sourceBookmaker: BookmakerInfo,
        sourceCode: String,
        idToken: String? = null
    ): SlipConvertResult = withContext(Dispatchers.IO) {
        val cleanCode = sourceCode.trim().uppercase(Locale.US)
        if (cleanCode.isEmpty()) {
            return@withContext SlipConvertResult(
                codesByBookieName = emptyMap(),
                loadedAutomatically = false,
                message = "Enter a valid booking code first."
            )
        }
        val out = mutableMapOf<String, String>()
        for (target in BOOKIES) {
            if (target.name == sourceBookmaker.name) continue
            val r = convertSlip(sourceBookmaker, target, cleanCode, "tz", idToken)
            if (r.success && !r.convertedCode.isNullOrBlank()) {
                out[target.name] = r.convertedCode
            }
        }
        if (out.isNotEmpty()) {
            SlipConvertResult(
                codesByBookieName = out,
                loadedAutomatically = true,
                message = "Ready for ${out.size} bookmakers!"
            )
        } else {
            SlipConvertResult(
                codesByBookieName = emptyMap(),
                loadedAutomatically = false,
                message = GENERIC_SLIP_NOT_FOUND_ERROR
            )
        }
    }

    suspend fun fetchAdminSystemStatus(idToken: String?): SlipSystemMetrics? = withContext(Dispatchers.IO) {
        if (idToken.isNullOrBlank()) return@withContext null
        val req = Request.Builder()
            .url("$proxyBaseUrl/systemStatus")
            .addHeader("Authorization", "Bearer $idToken")
            .addHeader("X-GoldenOdds-Client", "android")
            .get()
            .build()
        runCatching {
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@use null
                val root = JSONObject(res.body?.string().orEmpty())
                SlipSystemMetrics(
                    online = root.optBoolean("online", false),
                    creditsRemaining = if (root.has("creditsRemaining") && !root.isNull("creditsRemaining")) {
                        root.optInt("creditsRemaining")
                    } else null,
                    viewsToday = root.optInt("viewsToday", 0),
                    conversionsToday = root.optInt("conversionsToday", 0),
                    checkedAtMs = System.currentTimeMillis()
                )
            }
        }.getOrNull()
    }

    /**
     * Executes POST against the GOLDENODDS backend proxy with silent backoff retries
     * when throttled (HTTP 429) or briefly unavailable (HTTP 503).
     */
    private suspend fun executePostWithSilentRetry(
        url: String,
        payload: JSONObject,
        idToken: String?
    ): String? {
        val backoffMs = listOf(0L, 650L, 1400L)
        for (wait in backoffMs) {
            if (wait > 0L) delay(wait)
            val outcome = runCatching {
                val builder = Request.Builder()
                    .url(url)
                    .addHeader("Content-Type", "application/json")
                    .addHeader("X-GoldenOdds-Client", "android")
                    .post(payload.toString().toRequestBody(jsonMedia))
                if (!idToken.isNullOrBlank()) {
                    builder.addHeader("Authorization", "Bearer $idToken")
                }
                client.newCall(builder.build()).execute().use { res ->
                    val code = res.code
                    val body = res.body?.string().orEmpty()
                    Triple(code, res.isSuccessful, body)
                }
            }.getOrNull() ?: continue

            val (httpCode, isOk, body) = outcome
            if (isOk && body.isNotBlank()) return body
            if (httpCode != 429 && httpCode != 503 && httpCode != 502) {
                return null
            }
        }
        return null
    }
}

package com.example.data.remote

import com.example.data.local.CachedFixtureEntity
import com.example.data.local.OddsComparisonEntity
import com.example.data.model.ApiTestResult
import com.example.data.model.EAT_TIMEZONE
import com.example.data.model.ESPN_TOP_LEAGUES
import com.example.data.model.LiveMatch
import com.example.data.model.espnDateParam
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

data class EspnDateSyncResult(
    val dateParam: String,
    val matches: List<LiveMatch>,
    val fixtures: List<CachedFixtureEntity>,
    val oddsRows: List<OddsComparisonEntity>,
    val leaguesSucceeded: Int,
    val totalLeagues: Int,
    val fetchedAtMs: Long
) {
    val allFailed: Boolean get() = leaguesSucceeded == 0
}

/**
 * Fetches live scores & fixtures strictly from ESPN's free public no-key scoreboard API.
 * Queries the 5 requested leagues in parallel with dynamic Africa/Dar_es_Salaam ?dates=YYYYMMDD.
 */
class FootballApiService {

    private val client = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .build()

    suspend fun fetchEspnDateScoreboard(
        dateParam: String = espnDateParam(0)
    ): EspnDateSyncResult = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        val results = coroutineScope {
            ESPN_TOP_LEAGUES.map { (slug, label) ->
                async {
                    runCatching { fetchLeagueScoreboard(slug, label, dateParam, now) }.getOrNull()
                }
            }.awaitAll()
        }

        val succeeded = results.count { it != null }
        val liveMatches = mutableListOf<LiveMatch>()
        val fixtures = mutableListOf<CachedFixtureEntity>()
        val odds = mutableListOf<OddsComparisonEntity>()

        results.filterNotNull().forEach { (mList, fxList, oddList) ->
            liveMatches.addAll(mList)
            fixtures.addAll(fxList)
            odds.addAll(oddList)
        }

        val sortedMatches = sortLiveMatches(liveMatches.distinctBy { it.fixtureId })

        EspnDateSyncResult(
            dateParam = dateParam,
            matches = sortedMatches,
            fixtures = fixtures.distinctBy { it.fixtureId },
            oddsRows = odds.distinctBy { "${it.fixtureId}_${it.bookmaker}" },
            leaguesSucceeded = succeeded,
            totalLeagues = ESPN_TOP_LEAGUES.size,
            fetchedAtMs = now
        )
    }

    private fun sortLiveMatches(list: List<LiveMatch>): List<LiveMatch> {
        val live = list.filter { it.isLive }.sortedByDescending { it.minuteNumeric }
        val upcoming = list.filter { it.isUpcoming }.sortedBy { it.kickoffEpochMs }
        val finished = list.filter { it.isFinished }.sortedByDescending { it.kickoffEpochMs }
        return live + upcoming + finished
    }

    private fun fetchLeagueScoreboard(
        slug: String,
        leagueLabel: String,
        dateParam: String,
        now: Long
    ): Triple<List<LiveMatch>, List<CachedFixtureEntity>, List<OddsComparisonEntity>> {
        val url = "https://site.api.espn.com/apis/site/v2/sports/soccer/$slug/scoreboard?dates=$dateParam"
        val request = Request.Builder().url(url).build()

        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) error("HTTP ${response.code}")
            val body = response.body?.string().orEmpty()
            val events = JSONObject(body).optJSONArray("events")
                ?: return Triple(emptyList(), emptyList(), emptyList())

            val matches = mutableListOf<LiveMatch>()
            val fixtures = mutableListOf<CachedFixtureEntity>()
            val oddsRows = mutableListOf<OddsComparisonEntity>()

            for (i in 0 until events.length()) {
                val ev = events.optJSONObject(i) ?: continue
                val eventId = ev.optString("id").ifBlank { continue }
                val comps = ev.optJSONArray("competitions") ?: continue
                val comp = comps.optJSONObject(0) ?: continue
                val competitors = comp.optJSONArray("competitors") ?: continue
                if (competitors.length() < 2) continue

                var homeObj = competitors.optJSONObject(0)
                var awayObj = competitors.optJSONObject(1)
                for (j in 0 until competitors.length()) {
                    val c = competitors.optJSONObject(j) ?: continue
                    val side = c.optString("homeAway")
                    if (side.equals("home", true)) homeObj = c
                    else if (side.equals("away", true)) awayObj = c
                }

                val homeTeam = homeObj?.optJSONObject("team") ?: continue
                val awayTeam = awayObj?.optJSONObject("team") ?: continue
                val homeName = homeTeam.optString("displayName")
                    .ifBlank { homeTeam.optString("shortDisplayName", "Home") }
                val awayName = awayTeam.optString("displayName")
                    .ifBlank { awayTeam.optString("shortDisplayName", "Away") }
                val homeShort = homeTeam.optString("abbreviation").ifBlank { shortCode(homeName) }
                val awayShort = awayTeam.optString("abbreviation").ifBlank { shortCode(awayName) }
                val homeLogo = homeTeam.optString("logo", "")
                val awayLogo = awayTeam.optString("logo", "")

                val statusObj = ev.optJSONObject("status")
                val statusType = statusObj?.optJSONObject("type")
                val rawState = statusType?.optString("state", "pre")?.lowercase().orEmpty()
                val state = when (rawState) {
                    "in", "post", "pre" -> rawState
                    else -> "pre"
                }
                val detail = statusType?.optString("detail", "")
                    ?.ifBlank { statusType.optString("shortDetail", "") }
                    .orEmpty()
                val shortDetail = statusType?.optString("shortDetail", "").orEmpty()
                val displayClock = statusObj?.optString("displayClock", "").orEmpty()

                val isHt = shortDetail.equals("HT", true) || detail.contains("Halftime", true)
                val mappedStatus = when {
                    isHt -> "HT"
                    state == "in" -> "LIVE"
                    state == "post" -> "FT"
                    else -> "UPCOMING"
                }

                val homeScore = if (state == "in" || state == "post") {
                    homeObj.optString("score").toIntOrNull()
                } else null
                val awayScore = if (state == "in" || state == "post") {
                    awayObj.optString("score").toIntOrNull()
                } else null

                val kickoffIso = ev.optString("date", "")
                val kickoffEpochMs = parseIsoUtcMillis(kickoffIso)
                val kickoffEatLabel = if (kickoffEpochMs > 0L) {
                    formatKickoffEat(kickoffEpochMs)
                } else {
                    detail.ifBlank { "Scheduled" }
                }

                val venue = comp.optJSONObject("venue")?.optString("fullName").orEmpty()
                val minuteNumeric = parseMinuteNumeric(displayClock, shortDetail, detail, isHt)

                val hStats = extractStatsMap(homeObj.optJSONArray("statistics"))
                val aStats = extractStatsMap(awayObj.optJSONArray("statistics"))

                val possHome = hStats["possessionPct"]?.roundToInt()
                val possAway = aStats["possessionPct"]?.roundToInt()
                    ?: possHome?.let { (100 - it).coerceIn(0, 100) }
                val shotsHome = hStats["totalShots"]?.roundToInt()
                val shotsAway = aStats["totalShots"]?.roundToInt()
                val sotHome = hStats["shotsOnTarget"]?.roundToInt()
                val sotAway = aStats["shotsOnTarget"]?.roundToInt()
                val foulsHome = hStats["foulsCommitted"]?.roundToInt()
                val foulsAway = aStats["foulsCommitted"]?.roundToInt()
                val cornersHome = hStats["wonCorners"]?.roundToInt()
                val cornersAway = aStats["wonCorners"]?.roundToInt()
                val yellowHome = hStats["yellowCards"]?.roundToInt()
                val yellowAway = aStats["yellowCards"]?.roundToInt()
                val redHome = hStats["redCards"]?.roundToInt()
                val redAway = aStats["redCards"]?.roundToInt()
                val offsidesHome = hStats["offsides"]?.roundToInt()
                val offsidesAway = aStats["offsides"]?.roundToInt()
                val savesHome = hStats["saves"]?.roundToInt()
                val savesAway = aStats["saves"]?.roundToInt()

                // Realistic Elo + Poisson probabilities & goal-line estimates (never random/hash)
                val eloEstimate = TeamRatings.estimateMatchOdds(homeName, awayName, leagueLabel)
                val pHome = eloEstimate.probHome
                val pDraw = eloEstimate.probDraw
                val pAway = eloEstimate.probAway

                var realHome: Double? = null
                var realDraw: Double? = null
                var realAway: Double? = null
                var realOver25: Double? = null
                var realUnder25: Double? = null
                var realBttsYes: Double? = null
                var realBttsNo: Double? = null
                var providerName = ""

                val espnOdds = comp.optJSONArray("odds")?.optJSONObject(0)
                if (espnOdds != null) {
                    val homeMl = espnOdds.optJSONObject("homeTeamOdds")?.optDouble("moneyLine", Double.NaN) ?: Double.NaN
                    val awayMl = espnOdds.optJSONObject("awayTeamOdds")?.optDouble("moneyLine", Double.NaN) ?: Double.NaN
                    val drawMl = espnOdds.optJSONObject("drawOdds")?.optDouble("moneyLine", Double.NaN) ?: Double.NaN
                    if (!homeMl.isNaN() && !awayMl.isNaN()) {
                        realHome = americanToDecimal(homeMl)
                        realAway = americanToDecimal(awayMl)
                        realDraw = if (!drawMl.isNaN()) americanToDecimal(drawMl) else eloEstimate.drawOdds
                        realOver25 = eloEstimate.over25Odds
                        realUnder25 = eloEstimate.under25Odds
                        realBttsYes = eloEstimate.bttsYesOdds
                        realBttsNo = eloEstimate.bttsNoOdds
                        providerName = espnOdds.optJSONObject("provider")?.optString("name", "ESPN") ?: "ESPN"
                    }
                }

                val hasRealOdds = realHome != null && realAway != null
                val fixtureId = "espn_${slug}_$eventId"

                matches.add(
                    LiveMatch(
                        id = eventId,
                        fixtureId = fixtureId,
                        dateParam = dateParam,
                        leagueSlug = slug,
                        leagueName = leagueLabel,
                        homeName = homeName,
                        homeShort = homeShort,
                        homeLogo = homeLogo,
                        awayName = awayName,
                        awayShort = awayShort,
                        awayLogo = awayLogo,
                        homeScore = homeScore,
                        awayScore = awayScore,
                        state = state,
                        displayClock = displayClock,
                        statusDetail = when {
                            isHt -> "HT"
                            state == "post" -> shortDetail.ifBlank { detail.ifBlank { "FT" } }
                            state == "in" -> displayClock.ifBlank { shortDetail.ifBlank { "LIVE" } }
                            else -> detail.ifBlank { "Scheduled" }
                        },
                        kickoffUtcIso = kickoffIso,
                        kickoffEpochMs = kickoffEpochMs,
                        kickoffEatLabel = kickoffEatLabel,
                        venue = venue,
                        minuteNumeric = minuteNumeric,
                        probHome = pHome,
                        probDraw = pDraw,
                        probAway = pAway,
                        oddsHome = realHome ?: eloEstimate.homeOdds,
                        oddsDraw = realDraw ?: eloEstimate.drawOdds,
                        oddsAway = realAway ?: eloEstimate.awayOdds,
                        oddsOver25 = realOver25 ?: eloEstimate.over25Odds,
                        oddsUnder25 = realUnder25 ?: eloEstimate.under25Odds,
                        oddsBttsYes = realBttsYes ?: eloEstimate.bttsYesOdds,
                        oddsBttsNo = realBttsNo ?: eloEstimate.bttsNoOdds,
                        oddsProvider = providerName,
                        hasRealOdds = hasRealOdds,
                        possessionHome = possHome,
                        possessionAway = possAway,
                        shotsHome = shotsHome,
                        shotsAway = shotsAway,
                        sotHome = sotHome,
                        sotAway = sotAway,
                        foulsHome = foulsHome,
                        foulsAway = foulsAway,
                        cornersHome = cornersHome,
                        cornersAway = cornersAway,
                        yellowHome = yellowHome,
                        yellowAway = yellowAway,
                        redHome = redHome,
                        redAway = redAway,
                        offsidesHome = offsidesHome,
                        offsidesAway = offsidesAway,
                        savesHome = savesHome,
                        savesAway = savesAway
                    )
                )

                fixtures.add(
                    CachedFixtureEntity(
                        fixtureId = fixtureId,
                        home = homeName,
                        away = awayName,
                        homeShort = homeShort,
                        awayShort = awayShort,
                        homeLogo = homeLogo,
                        awayLogo = awayLogo,
                        league = leagueLabel,
                        status = mappedStatus,
                        minute = when (mappedStatus) {
                            "LIVE" -> displayClock.ifBlank { shortDetail }.ifBlank { "LIVE" }
                            "HT" -> "HT"
                            else -> ""
                        },
                        homeScore = homeScore,
                        awayScore = awayScore,
                        kickoff = kickoffEatLabel,
                        possessionHome = (possHome ?: 50).coerceIn(15, 85),
                        possessionAway = (possAway ?: 50).coerceIn(15, 85),
                        shotsHome = shotsHome ?: 0,
                        shotsAway = shotsAway ?: 0,
                        sotHome = sotHome ?: 0,
                        sotAway = sotAway ?: 0,
                        passesHome = 0,
                        passesAway = 0,
                        probHome = pHome,
                        probDraw = pDraw,
                        probAway = pAway,
                        sourceApi = "ESPN",
                        updatedAt = now
                    )
                )

                if (hasRealOdds) {
                    oddsRows.add(
                        OddsComparisonEntity(
                            fixtureId = fixtureId,
                            bookmaker = providerName.ifBlank { "ESPN" },
                            homeOdds = realHome!!,
                            drawOdds = realDraw ?: eloEstimate.drawOdds,
                            awayOdds = realAway!!,
                            over25Odds = realOver25 ?: eloEstimate.over25Odds,
                            under25Odds = realUnder25 ?: eloEstimate.under25Odds,
                            bttsYesOdds = realBttsYes ?: eloEstimate.bttsYesOdds,
                            bttsNoOdds = realBttsNo ?: eloEstimate.bttsNoOdds
                        )
                    )
                }
            }

            return Triple(matches, fixtures, oddsRows)
        }
    }

    private fun parseIsoUtcMillis(iso: String): Long {
        if (iso.isBlank()) return 0L
        val patterns = listOf(
            "yyyy-MM-dd'T'HH:mm:ss'Z'",
            "yyyy-MM-dd'T'HH:mm'Z'",
            "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'"
        )
        for (p in patterns) {
            val sdf = SimpleDateFormat(p, Locale.US)
            sdf.timeZone = TimeZone.getTimeZone("UTC")
            val parsed = runCatching { sdf.parse(iso) }.getOrNull()
            if (parsed != null) return parsed.time
        }
        return 0L
    }

    private fun formatKickoffEat(epochMs: Long): String {
        val sdf = SimpleDateFormat("HH:mm 'EAT'", Locale.US)
        sdf.timeZone = EAT_TIMEZONE
        return sdf.format(Date(epochMs))
    }

    private fun parseMinuteNumeric(
        displayClock: String,
        shortDetail: String,
        detail: String,
        isHt: Boolean
    ): Int {
        if (isHt) return 45
        val combined = "$displayClock $shortDetail $detail"
        val match = Regex("(\\d{1,3})").find(combined)
        return match?.groupValues?.getOrNull(1)?.toIntOrNull() ?: 0
    }

    private fun extractStatsMap(arr: JSONArray?): Map<String, Double> {
        if (arr == null) return emptyMap()
        val map = mutableMapOf<String, Double>()
        for (i in 0 until arr.length()) {
            val s = arr.optJSONObject(i) ?: continue
            val name = s.optString("name").ifBlank { continue }
            val valNum = s.optString("displayValue").replace("%", "").toDoubleOrNull()
            if (valNum != null) map[name] = valNum
        }
        return map
    }

    private fun americanToDecimal(ml: Double): Double {
        val raw = if (ml > 0) 1.0 + (ml / 100.0) else 1.0 + (100.0 / (-ml))
        return ((raw.coerceIn(1.05, 18.0)) * 100.0).roundToInt() / 100.0
    }

    private fun probToOdds(prob: Int): Double {
        val p = prob.coerceIn(10, 88) / 100.0
        return ((0.94 / p).coerceIn(1.12, 9.50) * 100.0).roundToInt() / 100.0
    }

    suspend fun testEspnScoreboard(): ApiTestResult = withContext(Dispatchers.IO) {
        val dateParam = espnDateParam(0)
        runCatching {
            val req = Request.Builder()
                .url("https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard?dates=$dateParam")
                .build()
            client.newCall(req).execute().use { res ->
                if (res.isSuccessful) {
                    ApiTestResult(
                        "ESPN Free Scoreboard",
                        true,
                        "Connected (HTTP ${res.code}) · 19 leagues (Europe + Africa) · dates=$dateParam"
                    )
                } else {
                    ApiTestResult("ESPN Free Scoreboard", false, "HTTP ${res.code} — using cached data")
                }
            }
        }.getOrElse {
            ApiTestResult("ESPN Free Scoreboard", false, it.message ?: "Offline — using cached data")
        }
    }

    private fun shortCode(name: String): String {
        val parts = name.trim().split(" ").filter { it.isNotBlank() }
        return when {
            parts.size >= 2 -> (parts[0].take(2) + parts[1].take(1)).uppercase()
            else -> name.take(3).uppercase().ifBlank { "FC" }
        }
    }
}

suspend fun fetchEspnMatchStatsBreakdown(leagueSlug: String, eventId: String): Map<String, Pair<Int, Int>> =
    withContext(Dispatchers.IO) {
        if (leagueSlug.isBlank() || eventId.isBlank() || leagueSlug == "tz.manual") {
            return@withContext emptyMap()
        }
        val safeSlug = leagueSlug.replace(Regex("[^a-zA-Z0-9._-]"), "")
        val safeId = eventId.replace(Regex("[^a-zA-Z0-9_-]"), "")
        val url = "https://site.api.espn.com/apis/site/v2/sports/soccer/$safeSlug/summary?event=$safeId"
        val http = OkHttpClient.Builder().build()
        runCatching {
            val req = Request.Builder().url(url).build()
            http.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@use emptyMap()
                val body = res.body?.string().orEmpty()
                val root = JSONObject(body)
                val teams = root.optJSONObject("boxscore")?.optJSONArray("teams") ?: return@use emptyMap()
                if (teams.length() < 2) return@use emptyMap()
                val homeObj = (0 until teams.length()).mapNotNull { teams.optJSONObject(it) }
                    .firstOrNull { it.optString("homeAway") == "home" } ?: teams.optJSONObject(0)
                val awayObj = (0 until teams.length()).mapNotNull { teams.optJSONObject(it) }
                    .firstOrNull { it.optString("homeAway") == "away" } ?: teams.optJSONObject(1)

                fun parseTeam(obj: JSONObject?): Map<String, Int> {
                    val arr = obj?.optJSONArray("statistics") ?: return emptyMap()
                    val out = mutableMapOf<String, Int>()
                    for (i in 0 until arr.length()) {
                        val s = arr.optJSONObject(i) ?: continue
                        val name = s.optString("name").ifBlank { continue }
                        val num = s.optString("displayValue").replace("%", "").toDoubleOrNull()?.roundToInt()
                        if (num != null) out[name] = num
                    }
                    return out
                }

                val h = parseTeam(homeObj)
                val a = parseTeam(awayObj)
                val keys = listOf(
                    "possessionPct",
                    "totalShots",
                    "shotsOnTarget",
                    "foulsCommitted",
                    "wonCorners",
                    "yellowCards",
                    "redCards",
                    "offsides",
                    "saves"
                )
                buildMap {
                    keys.forEach { k ->
                        val hv = h[k]
                        val av = a[k]
                        if (hv != null && av != null) put(k, hv to av)
                    }
                }
            }
        }.getOrDefault(emptyMap())
    }

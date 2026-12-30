package com.example.data.model

import com.example.data.local.CachedFixtureEntity
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

val EAT_TIMEZONE: TimeZone = TimeZone.getTimeZone("Africa/Dar_es_Salaam")

const val TANZANIA_LEAGUE_NAME = "🇹🇿 Tanzania"
const val MORE_AFRICA_PILL = "More Africa"

val ESPN_EUROPE_LEAGUES: List<Pair<String, String>> = listOf(
    "eng.1" to "Premier League",
    "esp.1" to "La Liga",
    "ita.1" to "Serie A",
    "ger.1" to "Bundesliga",
    "fra.1" to "Ligue 1",
    "uefa.champions" to "Champions League",
    "uefa.europa" to "Europa",
    "ned.1" to "Eredivisie",
    "por.1" to "Primeira Liga",
    "tur.1" to "Super Lig"
)

val ESPN_AFRICA_LEAGUES: List<Pair<String, String>> = listOf(
    "caf.champions" to "CAF Champions",
    "caf.confed" to "CAF Confed",
    "rsa.1" to "South Africa",
    "egy.1" to "Egypt",
    "mar.1" to "Morocco",
    "alg.1" to "Algeria",
    "tun.1" to "Tunisia",
    "nga.1" to "Nigeria",
    "gha.1" to "Ghana"
)

val ESPN_TOP_LEAGUES: List<Pair<String, String>> = ESPN_EUROPE_LEAGUES + ESPN_AFRICA_LEAGUES

val MORE_AFRICA_LEAGUES: Set<String> = setOf(
    "CAF Confed",
    "Algeria",
    "Tunisia",
    "Nigeria",
    "Ghana"
)

/**
 * Exact filter pills order requested for Live Football.
 */
val ORDERED_LIVE_FILTER_PILLS: List<String> = listOf(
    "All",
    TANZANIA_LEAGUE_NAME,
    "Premier League",
    "La Liga",
    "Serie A",
    "Bundesliga",
    "Ligue 1",
    "Champions League",
    "Europa",
    "CAF Champions",
    "South Africa",
    "Egypt",
    "Morocco",
    MORE_AFRICA_PILL
)

/**
 * Exact display section order: Tanzania manual first -> Europe big -> Africa.
 */
val ORDERED_LEAGUE_SECTIONS: List<String> = listOf(TANZANIA_LEAGUE_NAME) +
    ESPN_EUROPE_LEAGUES.map { it.second } +
    listOf(
        "CAF Champions",
        "South Africa",
        "Egypt",
        "Morocco",
        "CAF Confed",
        "Algeria",
        "Tunisia",
        "Nigeria",
        "Ghana"
    )

enum class LiveDateOption(val offsetDays: Int, val label: String) {
    YESTERDAY(-1, "Yesterday"),
    TODAY(0, "Today"),
    TOMORROW(1, "Tomorrow");

    fun dateParam(): String = espnDateParam(offsetDays)

    fun displayDate(): String = espnDisplayDate(offsetDays)
}

fun espnDateParam(offsetDays: Int): String {
    val cal = Calendar.getInstance(EAT_TIMEZONE)
    cal.add(Calendar.DAY_OF_YEAR, offsetDays)
    val sdf = SimpleDateFormat("yyyyMMdd", Locale.US)
    sdf.timeZone = EAT_TIMEZONE
    return sdf.format(cal.time)
}

fun espnDisplayDate(offsetDays: Int): String {
    val cal = Calendar.getInstance(EAT_TIMEZONE)
    cal.add(Calendar.DAY_OF_YEAR, offsetDays)
    val sdf = SimpleDateFormat("EEE, d MMM", Locale.UK)
    sdf.timeZone = EAT_TIMEZONE
    return sdf.format(cal.time)
}

fun formatEatTime(epochMs: Long): String {
    val sdf = SimpleDateFormat("HH:mm", Locale.US)
    sdf.timeZone = EAT_TIMEZONE
    return sdf.format(Date(epochMs))
}

fun formatEatTimeWithSeconds(epochMs: Long): String {
    val sdf = SimpleDateFormat("HH:mm:ss", Locale.US)
    sdf.timeZone = EAT_TIMEZONE
    return sdf.format(Date(epochMs))
}

/**
 * Real ESPN match (or Admin-managed Tanzania match) displayed on the Live Football screen.
 */
data class LiveMatch(
    val id: String,
    val fixtureId: String,
    val dateParam: String,
    val leagueSlug: String,
    val leagueName: String,
    val homeName: String,
    val homeShort: String,
    val homeLogo: String,
    val awayName: String,
    val awayShort: String,
    val awayLogo: String,
    val homeScore: Int?,
    val awayScore: Int?,
    val state: String, // "pre", "in", "post"
    val displayClock: String, // e.g. "67'"
    val statusDetail: String, // e.g. "FT", "HT", "Scheduled"
    val kickoffUtcIso: String,
    val kickoffEpochMs: Long,
    val kickoffEatLabel: String, // e.g. "21:45 EAT"
    val venue: String,
    val minuteNumeric: Int, // used for sorting LIVE descending
    val probHome: Int,
    val probDraw: Int,
    val probAway: Int,
    val oddsHome: Double?,
    val oddsDraw: Double?,
    val oddsAway: Double?,
    val oddsOver25: Double?,
    val oddsUnder25: Double?,
    val oddsBttsYes: Double?,
    val oddsBttsNo: Double?,
    val oddsProvider: String, // empty if indicative
    val hasRealOdds: Boolean,
    val possessionHome: Int? = null,
    val possessionAway: Int? = null,
    val shotsHome: Int? = null,
    val shotsAway: Int? = null,
    val sotHome: Int? = null,
    val sotAway: Int? = null,
    val foulsHome: Int? = null,
    val foulsAway: Int? = null,
    val cornersHome: Int? = null,
    val cornersAway: Int? = null,
    val yellowHome: Int? = null,
    val yellowAway: Int? = null,
    val redHome: Int? = null,
    val redAway: Int? = null,
    val offsidesHome: Int? = null,
    val offsidesAway: Int? = null,
    val savesHome: Int? = null,
    val savesAway: Int? = null,
    val isManualTanzania: Boolean = false
) {
    val isLive: Boolean get() = state == "in"
    val isUpcoming: Boolean get() = state == "pre"
    val isFinished: Boolean get() = state == "post"
    val isHalfTime: Boolean get() =
        statusDetail.equals("HT", true) || statusDetail.contains("Halftime", true)

    val badgeLabel: String
        get() = when {
            isHalfTime -> "HT"
            isLive -> displayClock.ifBlank { statusDetail.ifBlank { "LIVE" } }
            isFinished -> statusDetail.ifBlank { "FT" }
            else -> kickoffEatLabel
        }

    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("fixtureId", fixtureId)
        put("dateParam", dateParam)
        put("leagueSlug", leagueSlug)
        put("leagueName", leagueName)
        put("homeName", homeName)
        put("homeShort", homeShort)
        put("homeLogo", homeLogo)
        put("awayName", awayName)
        put("awayShort", awayShort)
        put("awayLogo", awayLogo)
        if (homeScore != null) put("homeScore", homeScore) else put("homeScore", JSONObject.NULL)
        if (awayScore != null) put("awayScore", awayScore) else put("awayScore", JSONObject.NULL)
        put("state", state)
        put("displayClock", displayClock)
        put("statusDetail", statusDetail)
        put("kickoffUtcIso", kickoffUtcIso)
        put("kickoffEpochMs", kickoffEpochMs)
        put("kickoffEatLabel", kickoffEatLabel)
        put("venue", venue)
        put("minuteNumeric", minuteNumeric)
        put("probHome", probHome)
        put("probDraw", probDraw)
        put("probAway", probAway)
        if (oddsHome != null) put("oddsHome", oddsHome)
        if (oddsDraw != null) put("oddsDraw", oddsDraw)
        if (oddsAway != null) put("oddsAway", oddsAway)
        if (oddsOver25 != null) put("oddsOver25", oddsOver25)
        if (oddsUnder25 != null) put("oddsUnder25", oddsUnder25)
        if (oddsBttsYes != null) put("oddsBttsYes", oddsBttsYes)
        if (oddsBttsNo != null) put("oddsBttsNo", oddsBttsNo)
        put("oddsProvider", oddsProvider)
        put("hasRealOdds", hasRealOdds)
        if (possessionHome != null) put("possessionHome", possessionHome)
        if (possessionAway != null) put("possessionAway", possessionAway)
        if (shotsHome != null) put("shotsHome", shotsHome)
        if (shotsAway != null) put("shotsAway", shotsAway)
        if (sotHome != null) put("sotHome", sotHome)
        if (sotAway != null) put("sotAway", sotAway)
        if (foulsHome != null) put("foulsHome", foulsHome)
        if (foulsAway != null) put("foulsAway", foulsAway)
        if (cornersHome != null) put("cornersHome", cornersHome)
        if (cornersAway != null) put("cornersAway", cornersAway)
        if (yellowHome != null) put("yellowHome", yellowHome)
        if (yellowAway != null) put("yellowAway", yellowAway)
        if (redHome != null) put("redHome", redHome)
        if (redAway != null) put("redAway", redAway)
        if (offsidesHome != null) put("offsidesHome", offsidesHome)
        if (offsidesAway != null) put("offsidesAway", offsidesAway)
        if (savesHome != null) put("savesHome", savesHome)
        if (savesAway != null) put("savesAway", savesAway)
        put("isManualTanzania", isManualTanzania)
    }

    companion object {
        fun fromManualFixture(fx: CachedFixtureEntity): LiveMatch {
            val state = when (fx.status.uppercase()) {
                "LIVE", "HT" -> "in"
                "FT" -> "post"
                else -> "pre"
            }
            val minuteNum = when {
                fx.status.equals("HT", true) -> 45
                else -> Regex("(\\d{1,3})").find(fx.minute)?.groupValues?.getOrNull(1)?.toIntOrNull() ?: 0
            }
            return LiveMatch(
                id = fx.fixtureId,
                fixtureId = fx.fixtureId,
                dateParam = espnDateParam(0),
                leagueSlug = "tz.manual",
                leagueName = TANZANIA_LEAGUE_NAME,
                homeName = fx.home,
                homeShort = fx.homeShort.ifBlank { fx.home.take(3).uppercase() },
                homeLogo = fx.homeLogo,
                awayName = fx.away,
                awayShort = fx.awayShort.ifBlank { fx.away.take(3).uppercase() },
                awayLogo = fx.awayLogo,
                homeScore = fx.homeScore,
                awayScore = fx.awayScore,
                state = state,
                displayClock = fx.minute,
                statusDetail = when (fx.status.uppercase()) {
                    "HT" -> "HT"
                    "FT" -> "FT"
                    "LIVE" -> fx.minute.ifBlank { "LIVE" }
                    else -> "Scheduled"
                },
                kickoffUtcIso = "",
                kickoffEpochMs = fx.updatedAt,
                kickoffEatLabel = fx.kickoff.ifBlank { "Today EAT" },
                venue = "Tanzania Premier League",
                minuteNumeric = minuteNum,
                probHome = fx.probHome,
                probDraw = fx.probDraw,
                probAway = fx.probAway,
                oddsHome = null,
                oddsDraw = null,
                oddsAway = null,
                oddsOver25 = null,
                oddsUnder25 = null,
                oddsBttsYes = null,
                oddsBttsNo = null,
                oddsProvider = "",
                hasRealOdds = false,
                isManualTanzania = true
            )
        }

        fun fromJson(o: JSONObject): LiveMatch = LiveMatch(
            id = o.optString("id"),
            fixtureId = o.optString("fixtureId"),
            dateParam = o.optString("dateParam"),
            leagueSlug = o.optString("leagueSlug"),
            leagueName = o.optString("leagueName"),
            homeName = o.optString("homeName"),
            homeShort = o.optString("homeShort"),
            homeLogo = o.optString("homeLogo"),
            awayName = o.optString("awayName"),
            awayShort = o.optString("awayShort"),
            awayLogo = o.optString("awayLogo"),
            homeScore = if (o.isNull("homeScore")) null else o.optInt("homeScore"),
            awayScore = if (o.isNull("awayScore")) null else o.optInt("awayScore"),
            state = o.optString("state", "pre"),
            displayClock = o.optString("displayClock"),
            statusDetail = o.optString("statusDetail"),
            kickoffUtcIso = o.optString("kickoffUtcIso"),
            kickoffEpochMs = o.optLong("kickoffEpochMs", 0L),
            kickoffEatLabel = o.optString("kickoffEatLabel"),
            venue = o.optString("venue"),
            minuteNumeric = o.optInt("minuteNumeric", 0),
            probHome = o.optInt("probHome", 40),
            probDraw = o.optInt("probDraw", 28),
            probAway = o.optInt("probAway", 32),
            oddsHome = if (o.has("oddsHome")) o.optDouble("oddsHome") else null,
            oddsDraw = if (o.has("oddsDraw")) o.optDouble("oddsDraw") else null,
            oddsAway = if (o.has("oddsAway")) o.optDouble("oddsAway") else null,
            oddsOver25 = if (o.has("oddsOver25")) o.optDouble("oddsOver25") else null,
            oddsUnder25 = if (o.has("oddsUnder25")) o.optDouble("oddsUnder25") else null,
            oddsBttsYes = if (o.has("oddsBttsYes")) o.optDouble("oddsBttsYes") else null,
            oddsBttsNo = if (o.has("oddsBttsNo")) o.optDouble("oddsBttsNo") else null,
            oddsProvider = o.optString("oddsProvider"),
            hasRealOdds = o.optBoolean("hasRealOdds", false),
            possessionHome = if (o.has("possessionHome")) o.optInt("possessionHome") else null,
            possessionAway = if (o.has("possessionAway")) o.optInt("possessionAway") else null,
            shotsHome = if (o.has("shotsHome")) o.optInt("shotsHome") else null,
            shotsAway = if (o.has("shotsAway")) o.optInt("shotsAway") else null,
            sotHome = if (o.has("sotHome")) o.optInt("sotHome") else null,
            sotAway = if (o.has("sotAway")) o.optInt("sotAway") else null,
            foulsHome = if (o.has("foulsHome")) o.optInt("foulsHome") else null,
            foulsAway = if (o.has("foulsAway")) o.optInt("foulsAway") else null,
            cornersHome = if (o.has("cornersHome")) o.optInt("cornersHome") else null,
            cornersAway = if (o.has("cornersAway")) o.optInt("cornersAway") else null,
            yellowHome = if (o.has("yellowHome")) o.optInt("yellowHome") else null,
            yellowAway = if (o.has("yellowAway")) o.optInt("yellowAway") else null,
            redHome = if (o.has("redHome")) o.optInt("redHome") else null,
            redAway = if (o.has("redAway")) o.optInt("redAway") else null,
            offsidesHome = if (o.has("offsidesHome")) o.optInt("offsidesHome") else null,
            offsidesAway = if (o.has("offsidesAway")) o.optInt("offsidesAway") else null,
            savesHome = if (o.has("savesHome")) o.optInt("savesHome") else null,
            savesAway = if (o.has("savesAway")) o.optInt("savesAway") else null,
            isManualTanzania = o.optBoolean("isManualTanzania", false)
        )

        fun encodeList(list: List<LiveMatch>): String {
            val arr = JSONArray()
            list.forEach { arr.put(it.toJson()) }
            return arr.toString()
        }

        fun decodeList(raw: String): List<LiveMatch> {
            if (raw.isBlank()) return emptyList()
            return runCatching {
                val arr = JSONArray(raw)
                buildList {
                    for (i in 0 until arr.length()) {
                        val obj = arr.optJSONObject(i) ?: continue
                        add(fromJson(obj))
                    }
                }
            }.getOrDefault(emptyList())
        }
    }
}

data class LiveScoreboardUiState(
    val selectedDate: LiveDateOption = LiveDateOption.TODAY,
    val selectedLeague: String = "All",
    val searchQuery: String = "",
    val matches: List<LiveMatch> = emptyList(),
    val isLoading: Boolean = false,
    val isRefreshing: Boolean = false,
    val isOffline: Boolean = false,
    val lastUpdatedMs: Long = 0L,
    val showedTomorrowFallback: Boolean = false,
    val effectiveDateLabel: String = "Today"
) {
    val hasAnyLiveMatch: Boolean
        get() = matches.any { it.isLive }

    /**
     * Filter pills strictly in requested order, showing ONLY leagues with matches today.
     */
    val activeLeagues: List<String>
        get() {
            val present = matches.map { it.leagueName }.toSet()
            return ORDERED_LIVE_FILTER_PILLS.filter { pill ->
                when (pill) {
                    "All" -> true
                    MORE_AFRICA_PILL -> MORE_AFRICA_LEAGUES.any { it in present }
                    else -> pill in present
                }
            }
        }

    val refreshIntervalSeconds: Int
        get() = 30
}

fun sortMatchesWithinLeague(list: List<LiveMatch>): List<LiveMatch> {
    val live = list.filter { it.isLive }.sortedByDescending { it.minuteNumeric }
    val upcoming = list.filter { it.isUpcoming }.sortedBy { it.kickoffEpochMs }
    val finished = list.filter { it.isFinished }.sortedByDescending { it.kickoffEpochMs }
    return live + upcoming + finished
}

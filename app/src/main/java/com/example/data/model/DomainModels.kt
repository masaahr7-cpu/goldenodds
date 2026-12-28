package com.example.data.model

import com.example.data.local.BookingCodeEntity
import com.example.data.local.CommentEntity
import com.example.data.local.MyAccaLegEntity
import com.example.data.local.SlipEntity
import com.example.data.local.SlipLegEntity
import java.net.URLEncoder

data class BookmakerInfo(
    val name: String,
    val url: String,
    val param: String,
    val shortPrefix: String,
    val shortLabel: String,
    val codeKey: String,
    val badgeLabel: String, // "Direct Link" or "Auto Load"
    val supportsDirectShareLink: Boolean = false
) {
    fun buildDeepLink(code: String): String {
        val separator = if (url.contains("?")) "&" else "?"
        val encoded = try {
            URLEncoder.encode(code, "UTF-8")
        } catch (_: Exception) {
            code
        }
        return "$url$separator$param=$encoded"
    }
}

/**
 * Strictly the 6 supported bookmakers with Direct Link or Auto Load support.
 */
val BOOKIES = listOf(
    BookmakerInfo(
        name = "SportyBet TZ",
        url = "https://www.sportybet.com/tz/",
        param = "shareCode",
        shortPrefix = "SB",
        shortLabel = "SportyBet",
        codeKey = "sportybet_code",
        badgeLabel = "Direct Link",
        supportsDirectShareLink = true
    ),
    BookmakerInfo(
        name = "1xBet TZ",
        url = "https://1xbet.co.tz/",
        param = "code",
        shortPrefix = "1X",
        shortLabel = "1xBet",
        codeKey = "onexbet_code",
        badgeLabel = "Auto Load"
    ),
    BookmakerInfo(
        name = "Melbet",
        url = "https://melbet.com/en",
        param = "code",
        shortPrefix = "MB",
        shortLabel = "Melbet",
        codeKey = "melbet_code",
        badgeLabel = "Auto Load"
    ),
    BookmakerInfo(
        name = "BetWinner",
        url = "https://betwinner.com/en",
        param = "code",
        shortPrefix = "BW",
        shortLabel = "BetWinner",
        codeKey = "betwinner_code",
        badgeLabel = "Auto Load"
    ),
    BookmakerInfo(
        name = "MSport",
        url = "https://www.msport.com/tz/",
        param = "shareCode",
        shortPrefix = "MS",
        shortLabel = "MSport",
        codeKey = "msport_code",
        badgeLabel = "Auto Load"
    ),
    BookmakerInfo(
        name = "Betway",
        url = "https://www.betway.co.tz/sport/soccer",
        param = "bookingCode",
        shortPrefix = "BT",
        shortLabel = "Betway",
        codeKey = "betway_code",
        badgeLabel = "Auto Load"
    )
)

const val DEFAULT_BOOKIE_NAME = "SportyBet TZ"

val BOOKMAKER_FILTERS = listOf("All") + BOOKIES.map { it.shortLabel }

val LEAGUES_LIST = listOf(
    "All Football Leagues",
    "Tanzania Premier League",
    "Premier League",
    "La Liga",
    "Serie A",
    "Bundesliga",
    "Ligue 1",
    "Champions League",
    "Europa League",
    "CAF Champions League",
    "Championship",
    "Eredivisie",
    "Primeira Liga",
    "Super Lig",
    "Saudi Pro League",
    "MLS"
)

val MARKET_OPTIONS = listOf(
    "Home Win",
    "Draw",
    "Away Win",
    "Over 2.5 Goals",
    "Under 2.5 Goals",
    "Over 1.5 Goals",
    "Under 3.5 Goals",
    "BTTS Yes",
    "BTTS No",
    "Double Chance 1X",
    "Double Chance X2",
    "Double Chance 12"
)

enum class AppScreen {
    HOME,
    LIVE,
    PASTE_SLIP,
    RANKS,
    ACCOUNT,
    COMPOSE,
    SLIP_DETAILS,
    ADMIN,
    NOTIFICATIONS,
    PRIVACY,
    TERMS,
    RESPONSIBLE_GAMING,
    TIPSTER_PROFILE,
    SAVED_ACCAS
}

enum class UserRole(val key: String, val label: String) {
    USER("user", "Member"),
    CHALLENGER("challenger", "Challenger Tipster"),
    FOUNDER("founder", "Founder Tipster"),
    ADMIN("admin", "Admin"),
    AI("ai", "Statistical Model (Read-Only)");

    companion object {
        fun fromKey(key: String): UserRole = entries.firstOrNull { it.key == key } ?: USER
    }
}

data class AccaSelection(
    val id: String,
    val fixtureId: String,
    val matchLabel: String,
    val league: String,
    val market: String,
    val selection: String,
    val odds: Double,
    val kickoff: String = "Today"
) {
    companion object {
        fun key(fixtureId: String, market: String, selection: String): String =
            "${fixtureId.trim()}|${market.trim()}|${selection.trim()}"
    }
}

data class QuickOddsOption(
    val market: String,
    val shortLabel: String,
    val selection: String,
    val odds: Double
)

data class SavedAccaWithLegs(
    val id: Long,
    val title: String,
    val stakeTzs: Long,
    val totalOdds: Double,
    val potentialReturnTzs: Long,
    val bookmaker: String,
    val createdAt: Long,
    val legs: List<MyAccaLegEntity>
) {
    fun formatForShare(): String {
        val sb = StringBuilder()
        sb.appendLine("GOLDENODDS — MY ACCA")
        sb.appendLine(title)
        sb.appendLine()
        legs.forEachIndexed { idx, leg ->
            sb.appendLine("${idx + 1}. ${leg.matchLabel} · ${leg.selection} @ ${"%.2f".format(leg.odds)}")
        }
        sb.appendLine()
        sb.appendLine("Total Odds: ${"%.2f".format(totalOdds)}")
        sb.appendLine("Stake: TZS ${"%,d".format(stakeTzs)} -> Est. Return TZS ${"%,d".format(potentialReturnTzs)}")
        sb.appendLine("Bookie: $bookmaker")
        sb.append("Informational predictions only. 18+ | GBT Tanzania: 0800 110 051")
        return sb.toString()
    }
}

data class BookieLaunchDialogState(
    val bookmaker: BookmakerInfo,
    val code: String?,
    val odds: Double,
    val availableBookies: List<Pair<BookmakerInfo, String>>,
    val accaSummaryCopied: Boolean = false,
    val autoLoaded: Boolean = false
)

data class SlipWithDetails(
    val slip: SlipEntity,
    val legs: List<SlipLegEntity>,
    val bookingCodes: List<BookingCodeEntity>,
    val commentCount: Int,
    val likeCount: Int,
    val isLikedByMe: Boolean
) {
    val primaryCode: String
        get() = bookingCodes.firstOrNull { it.bookmaker.equals(DEFAULT_BOOKIE_NAME, ignoreCase = true) }?.code
            ?: bookingCodes.firstOrNull { it.bookmaker.equals("SportyBet", ignoreCase = true) }?.code
            ?: bookingCodes.firstOrNull()?.code
            ?: ""

    fun explicitCodeForBookmaker(bookmaker: String): String? {
        val shortMatch = BOOKIES.firstOrNull {
            it.name.equals(bookmaker, ignoreCase = true) ||
                it.shortLabel.equals(bookmaker, ignoreCase = true) ||
                it.codeKey.equals(bookmaker, ignoreCase = true)
        }
        return bookingCodes.firstOrNull { bc ->
            bc.bookmaker.equals(bookmaker, ignoreCase = true) ||
                (shortMatch != null && (
                    bc.bookmaker.equals(shortMatch.name, ignoreCase = true) ||
                        bc.bookmaker.equals(shortMatch.shortLabel, ignoreCase = true) ||
                        bc.bookmaker.equals(shortMatch.codeKey, ignoreCase = true)
                    ))
        }?.code?.trim()?.takeIf { it.isNotEmpty() }
    }

    fun availableBookmakerCodes(): List<Pair<BookmakerInfo, String>> =
        BOOKIES.mapNotNull { info ->
            val code = explicitCodeForBookmaker(info.name)
            if (code != null) info to code else null
        }

    fun codeForBookmaker(bookmaker: String): String =
        explicitCodeForBookmaker(bookmaker) ?: ""

    fun formatForShare(): String {
        val sb = StringBuilder()
        if (slip.isSlipOfDay) {
            sb.appendLine("GOLDENODDS SLIP OF THE DAY")
        } else {
            sb.appendLine("GOLDENODDS — ${slip.title}")
        }
        sb.appendLine("By ${slip.tipsterName}")
        sb.appendLine()
        legs.forEachIndexed { idx, leg ->
            sb.appendLine("${idx + 1}. ${leg.home} vs ${leg.away} - ${leg.selection} @ ${"%.2f".format(leg.odds)}")
        }
        sb.appendLine()
        sb.appendLine("Total Odds: ${"%.2f".format(slip.totalOdds)}")
        val returnTzs = Math.round(2000.0 * slip.totalOdds)
        sb.appendLine("Stake TZS 2,000 -> Est. Return TZS ${"%,d".format(returnTzs)}")
        availableBookmakerCodes().take(6).forEach { (b, code) ->
            sb.appendLine("${b.name}: $code")
        }
        sb.append("Informational predictions only. 18+ | GBT Tanzania: 0800 110 051")
        return sb.toString()
    }
}

data class ServiceConfig(
    val lastFixturesSyncMs: Long = 0L,
    val lastLiveSyncMs: Long = 0L,
    val lastSyncWasOnline: Boolean = false,
    val lastSyncSource: String = "Offline Cache"
)

data class ApiTestResult(
    val service: String,
    val ok: Boolean,
    val message: String,
    val checkedAtMs: Long = System.currentTimeMillis()
)

data class ComposeLegDraft(
    val id: Long,
    val fixtureId: String = "",
    val home: String = "",
    val away: String = "",
    val league: String = "Premier League",
    val market: String = "Home Win",
    val selection: String = "Home Win",
    val oddsText: String = "1.95",
    val kickoff: String = "Today"
) {
    val oddsValue: Double
        get() = oddsText.toDoubleOrNull()?.coerceAtLeast(1.01) ?: 1.0
}

data class CommentWithMeta(
    val comment: CommentEntity
)

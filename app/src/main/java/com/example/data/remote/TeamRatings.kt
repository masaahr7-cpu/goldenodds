package com.example.data.remote

import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * Realistic football Elo ratings & Poisson goal model (5% bookmaker margin).
 * Used as fallback whenever live bookmaker odds from API-Football aren't available.
 */
object TeamRatings {
    private const val HOME_ADVANTAGE_ELO = 65.0
    private const val BOOKMAKER_MARGIN = 0.95

    data class TeamStrength(val elo: Int, val atk: Double, val def: Double)

    data class EstimatedOdds(
        val homeOdds: Double,
        val drawOdds: Double,
        val awayOdds: Double,
        val over25Odds: Double,
        val under25Odds: Double,
        val bttsYesOdds: Double,
        val bttsNoOdds: Double,
        val probHome: Int,
        val probDraw: Int,
        val probAway: Int,
        val eloDiff: Int
    )

    private val leagueAvgGoals = mapOf(
        "premier league" to 2.85,
        "epl" to 2.85,
        "la liga" to 2.62,
        "serie a" to 2.58,
        "bundesliga" to 3.12,
        "ligue 1" to 2.68,
        "champions league" to 3.05,
        "europa league" to 2.88,
        "eredivisie" to 3.15,
        "primeira liga" to 2.65,
        "super lig" to 2.82,
        "championship" to 2.55,
        "tanzania" to 2.28,
        "tanzania premier league" to 2.28,
        "kenya" to 2.15,
        "south africa" to 2.22,
        "egypt" to 2.30,
        "morocco" to 2.12,
        "caf champions" to 2.20,
        "caf confederation" to 2.18
    )

    private val ratings = mapOf(
        // Premier League / Championship
        "arsenal" to TeamStrength(1950, 1.22, 0.72),
        "manchester city" to TeamStrength(1940, 1.24, 0.78),
        "man city" to TeamStrength(1940, 1.24, 0.78),
        "liverpool" to TeamStrength(1920, 1.25, 0.80),
        "chelsea" to TeamStrength(1850, 1.12, 0.90),
        "manchester united" to TeamStrength(1830, 1.08, 0.94),
        "man utd" to TeamStrength(1830, 1.08, 0.94),
        "man united" to TeamStrength(1830, 1.08, 0.94),
        "tottenham" to TeamStrength(1820, 1.16, 1.02),
        "tottenham hotspur" to TeamStrength(1820, 1.16, 1.02),
        "spurs" to TeamStrength(1820, 1.16, 1.02),
        "newcastle" to TeamStrength(1800, 1.08, 0.92),
        "newcastle united" to TeamStrength(1800, 1.08, 0.92),
        "aston villa" to TeamStrength(1815, 1.10, 0.92),
        "brighton" to TeamStrength(1780, 1.08, 0.98),
        "west ham" to TeamStrength(1740, 0.98, 1.04),
        "west ham united" to TeamStrength(1740, 0.98, 1.04),
        "fulham" to TeamStrength(1720, 0.96, 1.02),
        "crystal palace" to TeamStrength(1720, 0.94, 0.96),
        "brentford" to TeamStrength(1700, 1.02, 1.06),
        "afc bournemouth" to TeamStrength(1710, 1.00, 1.05),
        "bournemouth" to TeamStrength(1710, 1.00, 1.05),
        "nottingham forest" to TeamStrength(1735, 0.95, 0.90),
        "everton" to TeamStrength(1695, 0.84, 0.95),
        "wolves" to TeamStrength(1690, 0.90, 1.05),
        "wolverhampton" to TeamStrength(1690, 0.90, 1.05),
        "leicester" to TeamStrength(1665, 0.92, 1.12),
        "leicester city" to TeamStrength(1665, 0.92, 1.12),
        "ipswich" to TeamStrength(1630, 0.86, 1.18),
        "southampton" to TeamStrength(1625, 0.84, 1.20),
        "sunderland" to TeamStrength(1650, 0.88, 1.04),
        "coventry" to TeamStrength(1600, 0.92, 1.08),
        "coventry city" to TeamStrength(1600, 0.92, 1.08),
        "leeds" to TeamStrength(1670, 0.98, 1.00),
        "leeds united" to TeamStrength(1670, 0.98, 1.00),
        "burnley" to TeamStrength(1655, 0.85, 0.92),
        "sheffield united" to TeamStrength(1645, 0.86, 0.98),

        // La Liga
        "real madrid" to TeamStrength(1970, 1.28, 0.76),
        "barcelona" to TeamStrength(1950, 1.30, 0.82),
        "atletico madrid" to TeamStrength(1880, 1.06, 0.74),
        "athletic club" to TeamStrength(1795, 1.00, 0.86),
        "athletic bilbao" to TeamStrength(1795, 1.00, 0.86),
        "real sociedad" to TeamStrength(1780, 0.95, 0.88),
        "villarreal" to TeamStrength(1790, 1.08, 1.02),
        "real betis" to TeamStrength(1765, 0.98, 0.96),
        "sevilla" to TeamStrength(1740, 0.94, 1.00),
        "girona" to TeamStrength(1770, 1.04, 1.02),
        "valencia" to TeamStrength(1705, 0.88, 1.02),
        "celta vigo" to TeamStrength(1710, 0.96, 1.08),
        "getafe" to TeamStrength(1695, 0.78, 0.84),
        "osasuna" to TeamStrength(1715, 0.92, 0.98),
        "mallorca" to TeamStrength(1720, 0.84, 0.88),

        // Serie A
        "inter" to TeamStrength(1930, 1.22, 0.74),
        "inter milan" to TeamStrength(1930, 1.22, 0.74),
        "napoli" to TeamStrength(1885, 1.12, 0.82),
        "juventus" to TeamStrength(1870, 1.04, 0.76),
        "ac milan" to TeamStrength(1855, 1.10, 0.90),
        "milan" to TeamStrength(1855, 1.10, 0.90),
        "atalanta" to TeamStrength(1865, 1.24, 0.92),
        "lazio" to TeamStrength(1805, 1.06, 0.94),
        "roma" to TeamStrength(1800, 1.02, 0.92),
        "as roma" to TeamStrength(1800, 1.02, 0.92),
        "fiorentina" to TeamStrength(1785, 1.02, 0.94),
        "bologna" to TeamStrength(1775, 0.96, 0.90),
        "torino" to TeamStrength(1715, 0.86, 0.92),

        // Bundesliga
        "bayern munich" to TeamStrength(1955, 1.32, 0.80),
        "bayern" to TeamStrength(1955, 1.32, 0.80),
        "bayer leverkusen" to TeamStrength(1915, 1.24, 0.84),
        "leverkusen" to TeamStrength(1915, 1.24, 0.84),
        "borussia dortmund" to TeamStrength(1860, 1.18, 0.98),
        "dortmund" to TeamStrength(1860, 1.18, 0.98),
        "rb leipzig" to TeamStrength(1855, 1.16, 0.88),
        "stuttgart" to TeamStrength(1815, 1.14, 0.98),
        "eintracht frankfurt" to TeamStrength(1805, 1.12, 0.98),
        "frankfurt" to TeamStrength(1805, 1.12, 0.98),
        "freiburg" to TeamStrength(1760, 0.98, 0.96),
        "wolfsburg" to TeamStrength(1735, 0.96, 1.04),

        // Ligue 1
        "psg" to TeamStrength(1935, 1.28, 0.80),
        "paris saint-germain" to TeamStrength(1935, 1.28, 0.80),
        "monaco" to TeamStrength(1830, 1.14, 0.94),
        "marseille" to TeamStrength(1815, 1.12, 0.98),
        "lille" to TeamStrength(1805, 1.04, 0.86),
        "lyon" to TeamStrength(1790, 1.08, 0.98),
        "nice" to TeamStrength(1770, 0.96, 0.88),
        "lens" to TeamStrength(1760, 0.94, 0.90),

        // Tanzania & Africa
        "simba" to TeamStrength(1645, 1.18, 0.78),
        "simba sc" to TeamStrength(1645, 1.18, 0.78),
        "yanga" to TeamStrength(1665, 1.22, 0.72),
        "young africans" to TeamStrength(1665, 1.22, 0.72),
        "azam" to TeamStrength(1585, 1.05, 0.88),
        "azam fc" to TeamStrength(1585, 1.05, 0.88),
        "singida black stars" to TeamStrength(1520, 0.94, 0.96),
        "gor mahia" to TeamStrength(1590, 1.12, 0.82),
        "mamelodi sundowns" to TeamStrength(1740, 1.22, 0.70),
        "orlando pirates" to TeamStrength(1670, 1.08, 0.82),
        "kaizer chiefs" to TeamStrength(1605, 0.96, 0.94),
        "al ahly" to TeamStrength(1760, 1.20, 0.72),
        "zamalek" to TeamStrength(1680, 1.04, 0.86)
    )

    private fun norm(raw: String): String =
        raw.lowercase()
            .replace(Regex("[^a-z0-9\\s'-]"), "")
            .replace(Regex("\\s+"), " ")
            .trim()

    private fun stableHash(raw: String): Int {
        var h = 2166136261L
        for (ch in norm(raw)) {
            h = h xor ch.code.toLong()
            h = (h * 16777619L) and 0xFFFFFFFFL
        }
        return (h and 0x7FFFFFFFL).toInt()
    }

    fun getStrength(teamName: String, leagueName: String): TeamStrength {
        val key = norm(teamName)
        ratings[key]?.let { return it }
        ratings.entries.firstOrNull { key.isNotEmpty() && (key.contains(it.key) || it.key.contains(key)) }?.let {
            return it.value
        }
        val lg = leagueName.lowercase()
        val base = when {
            lg.contains("premier") || lg == "epl" || lg.contains("champions") -> 1690
            lg.contains("la liga") || lg.contains("serie a") || lg.contains("bundesliga") || lg.contains("ligue 1") -> 1665
            lg.contains("tanzania") || lg.contains("kenya") -> 1480
            lg.contains("south africa") || lg.contains("egypt") || lg.contains("morocco") -> 1560
            else -> 1610
        }
        val h = stableHash(teamName)
        val jitter = (h % 91) - 45
        val atk = 0.90 + (((h ushr 4) % 24) / 100.0)
        val def = 0.90 + (((h ushr 9) % 24) / 100.0)
        return TeamStrength(base + jitter, atk, def)
    }

    private fun poisson(lambda: Double, k: Int): Double {
        var fact = 1.0
        for (i in 2..k) fact *= i
        return (lambda.pow(k) * exp(-lambda)) / fact
    }

    private fun round2(v: Double): Double = (v * 100.0).roundToInt() / 100.0

    private fun probToOdds(prob: Double): Double {
        val safe = prob.coerceIn(0.04, 0.92)
        return round2(max(1.06, BOOKMAKER_MARGIN / safe))
    }

    fun estimateMatchOdds(homeName: String, awayName: String, leagueName: String = "Premier League"): EstimatedOdds {
        val home = getStrength(homeName, leagueName)
        val away = getStrength(awayName, leagueName)
        val avgGoals = leagueAvgGoals[leagueName.lowercase()] ?: 2.65
        val eloDiff = (home.elo + HOME_ADVANTAGE_ELO) - away.elo

        val hAtk = 0.55 + 0.45 * home.atk
        val hDef = 0.55 + 0.45 * home.def
        val aAtk = 0.55 + 0.45 * away.atk
        val aDef = 0.55 + 0.45 * away.def
        val halfAvg = avgGoals / 2.0
        val eloRatio = 10.0.pow(eloDiff / 820.0)
        val lamH = (halfAvg * hAtk * aDef * eloRatio.pow(0.72)).coerceIn(0.42, 3.4)
        val lamA = (halfAvg * aAtk * hDef / eloRatio.pow(0.72)).coerceIn(0.38, 3.2)

        var pHome = 0.0
        var pDraw = 0.0
        var pAway = 0.0
        var pOver25 = 0.0
        var pBtts = 0.0

        for (h in 0..8) {
            val ph = poisson(lamH, h)
            for (a in 0..8) {
                val p = ph * poisson(lamA, a)
                when {
                    h > a -> pHome += p
                    h == a -> pDraw += p
                    else -> pAway += p
                }
                if (h + a >= 3) pOver25 += p
                if (h >= 1 && a >= 1) pBtts += p
            }
        }

        val total3 = max(0.001, pHome + pDraw + pAway)
        pHome /= total3
        pDraw /= total3
        pAway /= total3

        var over25 = probToOdds(pOver25)
        var under25 = probToOdds(max(0.05, 1.0 - pOver25))
        if (over25 == 1.90 && under25 == 1.90) {
            over25 = 1.88
            under25 = 1.93
        }

        val pHInt = (pHome * 100.0).roundToInt()
        val pDInt = (pDraw * 100.0).roundToInt()
        val pAInt = min(99, max(1, 100 - pHInt - pDInt))

        return EstimatedOdds(
            homeOdds = probToOdds(pHome),
            drawOdds = probToOdds(pDraw),
            awayOdds = probToOdds(pAway),
            over25Odds = over25,
            under25Odds = under25,
            bttsYesOdds = probToOdds(pBtts),
            bttsNoOdds = probToOdds(max(0.05, 1.0 - pBtts)),
            probHome = pHInt,
            probDraw = pDInt,
            probAway = pAInt,
            eloDiff = eloDiff.roundToInt()
        )
    }

    fun splitMatchLabel(matchLabel: String): Pair<String, String> {
        val parts = matchLabel.split(Regex("\\s+vs\\.?\\s+", RegexOption.IGNORE_CASE), limit = 2)
        return if (parts.size == 2) parts[0].trim() to parts[1].trim() else matchLabel to "Opponent"
    }
}

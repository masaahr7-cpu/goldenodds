package com.example.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@Database(
    entities = [
        ProfileEntity::class,
        TipsterEntity::class,
        SlipEntity::class,
        SlipLegEntity::class,
        BookingCodeEntity::class,
        CommentEntity::class,
        LikeEntity::class,
        FollowEntity::class,
        NotificationEntity::class,
        CachedFixtureEntity::class,
        MyAccaEntity::class,
        MyAccaLegEntity::class,
        NapPickEntity::class,
        OddsComparisonEntity::class
    ],
    version = 3,
    exportSchema = false
)
abstract class GoldenOddsDatabase : RoomDatabase() {
    abstract fun dao(): GoldenOddsDao

    companion object {
        @Volatile
        private var INSTANCE: GoldenOddsDatabase? = null

        fun getInstance(context: Context): GoldenOddsDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    GoldenOddsDatabase::class.java,
                    "goldenodds.db"
                ).fallbackToDestructiveMigration(true)
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}

object GoldenOddsSeeder {
    suspend fun seedIfEmpty(dao: GoldenOddsDao) = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()

        if (dao.countSlips() == 0) {
            seedCore(dao, now)
        }
        if (dao.countNapPicks() == 0) {
            dao.upsertNapPicks(defaultNapPicks(now))
        }
        if (dao.countOddsComparisons() == 0) {
            dao.upsertOddsComparisons(defaultOddsComparisons())
        }
    }

    private suspend fun seedCore(dao: GoldenOddsDao, now: Long) {
        val tipsters = listOf(
            TipsterEntity(
                id = "tipster_magazi",
                name = "Coach Magazi Tipster",
                title = "Founding Tipster",
                roi = 24.8,
                hitRate = 68,
                settled = 142,
                won = 96,
                isAi = false,
                isFounder = true,
                badge = "FOUNDER",
                weeklyProfit = 12.5,
                streak = "W-W-W-L-W",
                napProfit = 18.4,
                napRecord = "16/22",
                accaProfit = 26.8,
                accaRecord = "14/31",
                followersCount = 1480,
                sparklineCsv = "0.0,2.1,4.6,3.9,7.2,10.1,12.5"
            ),
            TipsterEntity(
                id = "tipster_nelly",
                name = "Coach Nelly Tipster",
                title = "Founding Tipster",
                roi = 21.4,
                hitRate = 64,
                settled = 128,
                won = 82,
                isAi = false,
                isFounder = true,
                badge = "FOUNDER",
                weeklyProfit = 9.8,
                streak = "W-W-L-W-W",
                napProfit = 15.2,
                napRecord = "14/20",
                accaProfit = 21.0,
                accaRecord = "11/28",
                followersCount = 1190,
                sparklineCsv = "0.0,1.6,3.4,2.8,5.9,7.7,9.8"
            ),
            TipsterEntity(
                id = "tipster_ai",
                name = "GOLDENODDS AI Tipster",
                title = "Statistical Model (Read-Only)",
                roi = 18.2,
                hitRate = 62,
                settled = 310,
                won = 192,
                isAi = true,
                isFounder = false,
                badge = "AI BOT",
                weeklyProfit = 8.4,
                streak = "W-L-W-W-W",
                napProfit = 12.1,
                napRecord = "19/30",
                accaProfit = 19.5,
                accaRecord = "18/48",
                followersCount = 2340,
                sparklineCsv = "0.0,1.2,0.5,3.1,4.9,6.8,8.4"
            ),
            TipsterEntity(
                id = "tipster_juma",
                name = "Juma The Analyst",
                title = "Human Challenger",
                roi = 15.6,
                hitRate = 58,
                settled = 48,
                won = 28,
                isAi = false,
                isFounder = false,
                badge = "CHALLENGER",
                weeklyProfit = 6.2,
                streak = "W-W-L-L-W",
                napProfit = 7.6,
                napRecord = "8/14",
                accaProfit = 11.4,
                accaRecord = "6/17",
                followersCount = 412,
                sparklineCsv = "0.0,1.8,3.2,2.0,1.2,4.4,6.2"
            ),
            TipsterEntity(
                id = "tipster_zuberi",
                name = "Zuberi Form Guide",
                title = "Human Challenger",
                roi = 9.8,
                hitRate = 54,
                settled = 34,
                won = 18,
                isAi = false,
                isFounder = false,
                badge = "CHALLENGER",
                weeklyProfit = 3.1,
                streak = "L-W-W-L-W",
                napProfit = 4.2,
                napRecord = "6/12",
                accaProfit = 5.3,
                accaRecord = "4/14",
                followersCount = 286,
                sparklineCsv = "-0.5,0.4,1.9,2.4,1.7,2.3,3.1"
            ),
            TipsterEntity(
                id = "tipster_baraka",
                name = "Baraka Tactical",
                title = "Human Challenger",
                roi = -4.2,
                hitRate = 44,
                settled = 25,
                won = 11,
                isAi = false,
                isFounder = false,
                badge = "CHALLENGER",
                weeklyProfit = -1.8,
                streak = "L-L-W-L-L",
                napProfit = -0.9,
                napRecord = "4/11",
                accaProfit = -2.4,
                accaRecord = "2/12",
                followersCount = 138,
                sparklineCsv = "0.0,-0.8,-1.5,-0.2,-0.9,-1.3,-1.8"
            )
        )
        dao.upsertTipsters(tipsters)

        dao.upsertProfile(
            ProfileEntity(
                id = "tipster_ai",
                name = "GOLDENODDS AI Tipster",
                email = "ai@goldenodds.tz",
                role = "ai",
                avatar = "AI",
                is18Confirmed = true
            )
        )

        // 1. GOLDENODDS Slip of the Day (all 9 bookmakers populated)
        val dayId = dao.insertSlip(
            SlipEntity(
                userId = "tipster_magazi",
                tipsterId = "tipster_magazi",
                tipsterName = "Coach Magazi Tipster",
                tipsterRole = "Founding Tipster",
                title = "GOLDENODDS Slip of the Day",
                totalOdds = 1.65 * 2.10 * 1.85,
                status = "PENDING",
                isSlipOfDay = true,
                isAi = false,
                approved = true,
                timeLabel = "TODAY",
                createdAt = now
            )
        )
        dao.insertLegs(
            listOf(
                SlipLegEntity(
                    slipId = dayId,
                    fixtureId = "seed_derby_1",
                    home = "Simba SC",
                    away = "Young Africans",
                    league = "Tanzania Premier League",
                    market = "Goals 2.5",
                    selection = "Under 2.5",
                    odds = 1.65,
                    kickoff = "Today 16:00 EAT"
                ),
                SlipLegEntity(
                    slipId = dayId,
                    fixtureId = "seed_epl_1",
                    home = "Arsenal",
                    away = "Chelsea",
                    league = "Premier League",
                    market = "1X2",
                    selection = "1",
                    odds = 2.10,
                    kickoff = "Today 19:30 EAT"
                ),
                SlipLegEntity(
                    slipId = dayId,
                    fixtureId = "seed_laliga_1",
                    home = "Real Madrid",
                    away = "Sevilla",
                    league = "La Liga",
                    market = "Goals 2.5",
                    selection = "Over 2.5",
                    odds = 1.85,
                    kickoff = "Today 22:00 EAT"
                )
            )
        )
        dao.insertBookingCodes(
            listOf(
                BookingCodeEntity(slipId = dayId, bookmaker = "SportyBet TZ", code = "SB-GOLD1"),
                BookingCodeEntity(slipId = dayId, bookmaker = "1xBet TZ", code = "1X-GOLD1"),
                BookingCodeEntity(slipId = dayId, bookmaker = "Melbet", code = "MB-GOLD1"),
                BookingCodeEntity(slipId = dayId, bookmaker = "BetWinner", code = "BW-GOLD1"),
                BookingCodeEntity(slipId = dayId, bookmaker = "MSport", code = "MS-GOLD1"),
                BookingCodeEntity(slipId = dayId, bookmaker = "Betway", code = "BT-GOLD1")
            )
        )

        // 2. Coach Nelly Tipster — Coastal Fortress Under 2.5 Multi (sample codes — replace in Admin)
        val nellyId = dao.insertSlip(
            SlipEntity(
                userId = "tipster_nelly",
                tipsterId = "tipster_nelly",
                tipsterName = "Coach Nelly Tipster",
                tipsterRole = "Founder Tipster",
                title = "Coastal Fortress Under 2.5 Multi",
                totalOdds = 3.10,
                status = "PENDING",
                isSlipOfDay = false,
                isAi = false,
                approved = true,
                timeLabel = "In 17h 43m",
                createdAt = now - 10_000
            )
        )
        dao.insertLegs(
            listOf(
                SlipLegEntity(
                    slipId = nellyId,
                    fixtureId = "seed_tpl_2",
                    home = "Coastal Union",
                    away = "Namungo FC",
                    league = "Tanzania Premier League",
                    market = "Goals 2.5",
                    selection = "Under 2.5",
                    odds = 1.48,
                    kickoff = "Tomorrow 16:00 EAT"
                ),
                SlipLegEntity(
                    slipId = nellyId,
                    fixtureId = "seed_seriea_1",
                    home = "Inter Milan",
                    away = "Juventus",
                    league = "Serie A",
                    market = "Goals 2.5",
                    selection = "Under 2.5",
                    odds = 1.52,
                    kickoff = "Tomorrow 21:45 EAT"
                ),
                SlipLegEntity(
                    slipId = nellyId,
                    fixtureId = "seed_tpl_3",
                    home = "Azam FC",
                    away = "Singida Black Stars",
                    league = "Tanzania Premier League",
                    market = "Double Chance 1X",
                    selection = "1X",
                    odds = 1.38,
                    kickoff = "Tomorrow 19:00 EAT"
                )
            )
        )
        dao.insertBookingCodes(
            listOf(
                BookingCodeEntity(slipId = nellyId, bookmaker = "SportyBet TZ", code = "SB-8831"),
                BookingCodeEntity(slipId = nellyId, bookmaker = "1xBet TZ", code = "1X-8831"),
                BookingCodeEntity(slipId = nellyId, bookmaker = "Melbet", code = "MB-8831"),
                BookingCodeEntity(slipId = nellyId, bookmaker = "Betway", code = "BT-8831")
            )
        )

        // 3. GOLDENODDS AI Tipster — AI High-Confidence Home Wins
        val aiHomeId = dao.insertSlip(
            SlipEntity(
                userId = "tipster_ai",
                tipsterId = "tipster_ai",
                tipsterName = "GOLDENODDS AI Tipster",
                tipsterRole = "Statistical Model (Read-Only)",
                title = "AI High-Confidence Home Wins",
                totalOdds = 3.85,
                status = "PENDING",
                isSlipOfDay = false,
                isAi = true,
                approved = true,
                timeLabel = "In 23h 13m",
                createdAt = now - 20_000
            )
        )
        dao.insertLegs(
            listOf(
                SlipLegEntity(
                    slipId = aiHomeId,
                    fixtureId = "seed_epl_2",
                    home = "Liverpool",
                    away = "Newcastle",
                    league = "Premier League",
                    market = "1X2",
                    selection = "1",
                    odds = 1.55,
                    kickoff = "Tomorrow 19:30 EAT"
                ),
                SlipLegEntity(
                    slipId = aiHomeId,
                    fixtureId = "seed_bundes_1",
                    home = "Bayern Munich",
                    away = "RB Leipzig",
                    league = "Bundesliga",
                    market = "1X2",
                    selection = "1",
                    odds = 1.50,
                    kickoff = "Tomorrow 20:30 EAT"
                ),
                SlipLegEntity(
                    slipId = aiHomeId,
                    fixtureId = "seed_ucl_1",
                    home = "Barcelona",
                    away = "Atletico Madrid",
                    league = "Champions League",
                    market = "1X2",
                    selection = "1",
                    odds = 1.66,
                    kickoff = "In 2d 22:00 EAT"
                )
            )
        )
        dao.insertBookingCodes(
            listOf(
                BookingCodeEntity(slipId = aiHomeId, bookmaker = "SportyBet TZ", code = "SB-2234"),
                BookingCodeEntity(slipId = aiHomeId, bookmaker = "1xBet TZ", code = "1X-2234"),
                BookingCodeEntity(slipId = aiHomeId, bookmaker = "BetWinner", code = "BW-2234"),
                BookingCodeEntity(slipId = aiHomeId, bookmaker = "MSport", code = "MS-2234"),
                BookingCodeEntity(slipId = aiHomeId, bookmaker = "Betway", code = "BT-2234")
            )
        )

        // 4. GOLDENODDS AI Tipster — Algorithmic BTTS Weekend Slate
        val aiBttsId = dao.insertSlip(
            SlipEntity(
                userId = "tipster_ai",
                tipsterId = "tipster_ai",
                tipsterName = "GOLDENODDS AI Tipster",
                tipsterRole = "Statistical Model (Read-Only)",
                title = "Algorithmic BTTS Weekend Slate",
                totalOdds = 4.15,
                status = "PENDING",
                isSlipOfDay = false,
                isAi = true,
                approved = true,
                timeLabel = "In 2d 0h",
                createdAt = now - 30_000
            )
        )
        dao.insertLegs(
            listOf(
                SlipLegEntity(
                    slipId = aiBttsId,
                    fixtureId = "seed_epl_3",
                    home = "Manchester City",
                    away = "Tottenham",
                    league = "Premier League",
                    market = "BTTS",
                    selection = "BTTS Yes",
                    odds = 1.54,
                    kickoff = "Sat 18:00 EAT"
                ),
                SlipLegEntity(
                    slipId = aiBttsId,
                    fixtureId = "seed_ligue1_1",
                    home = "PSG",
                    away = "Marseille",
                    league = "Ligue 1",
                    market = "BTTS",
                    selection = "BTTS Yes",
                    odds = 1.50,
                    kickoff = "Sat 21:45 EAT"
                ),
                SlipLegEntity(
                    slipId = aiBttsId,
                    fixtureId = "seed_ered_1",
                    home = "Ajax",
                    away = "PSV Eindhoven",
                    league = "Eredivisie",
                    market = "BTTS",
                    selection = "BTTS Yes",
                    odds = 1.42,
                    kickoff = "Sun 16:30 EAT"
                ),
                SlipLegEntity(
                    slipId = aiBttsId,
                    fixtureId = "seed_caf_1",
                    home = "Al Ahly",
                    away = "Esperance",
                    league = "CAF Champions League",
                    market = "Goals 2.5",
                    selection = "Under 2.5",
                    odds = 1.27,
                    kickoff = "Sun 20:00 EAT"
                )
            )
        )
        dao.insertBookingCodes(
            listOf(
                BookingCodeEntity(slipId = aiBttsId, bookmaker = "SportyBet TZ", code = "SB-7788"),
                BookingCodeEntity(slipId = aiBttsId, bookmaker = "1xBet TZ", code = "1X-7788"),
                BookingCodeEntity(slipId = aiBttsId, bookmaker = "Melbet", code = "MB-7788"),
                BookingCodeEntity(slipId = aiBttsId, bookmaker = "BetWinner", code = "BW-7788")
            )
        )

        // 5. Juma The Analyst — Challenger Safe Treble Multi
        val jumaId = dao.insertSlip(
            SlipEntity(
                userId = "tipster_juma",
                tipsterId = "tipster_juma",
                tipsterName = "Juma The Analyst",
                tipsterRole = "Human Challenger",
                title = "Challenger Safe Treble Multi",
                totalOdds = 2.75,
                status = "PENDING",
                isSlipOfDay = false,
                isAi = false,
                approved = true,
                timeLabel = "In 2d 19h",
                createdAt = now - 40_000
            )
        )
        dao.insertLegs(
            listOf(
                SlipLegEntity(
                    slipId = jumaId,
                    fixtureId = "seed_champ_1",
                    home = "Leeds United",
                    away = "Burnley",
                    league = "Championship",
                    market = "Double Chance 1X",
                    selection = "1X",
                    odds = 1.32,
                    kickoff = "Sun 15:30 EAT"
                ),
                SlipLegEntity(
                    slipId = jumaId,
                    fixtureId = "seed_port_1",
                    home = "Benfica",
                    away = "FC Porto",
                    league = "Primeira Liga",
                    market = "Over 1.5 Goals",
                    selection = "Over 1.5",
                    odds = 1.44,
                    kickoff = "Sun 22:30 EAT"
                ),
                SlipLegEntity(
                    slipId = jumaId,
                    fixtureId = "seed_turk_1",
                    home = "Galatasaray",
                    away = "Fenerbahce",
                    league = "Super Lig",
                    market = "Over 1.5 Goals",
                    selection = "Over 1.5",
                    odds = 1.45,
                    kickoff = "Mon 20:00 EAT"
                )
            )
        )
        dao.insertBookingCodes(
            listOf(
                BookingCodeEntity(slipId = jumaId, bookmaker = "SportyBet TZ", code = "SB-3312"),
                BookingCodeEntity(slipId = jumaId, bookmaker = "MSport", code = "MS-3312"),
                BookingCodeEntity(slipId = jumaId, bookmaker = "Betway", code = "BT-3312")
            )
        )

        dao.upsertFixtures(defaultFixtures(now))

        dao.insertNotification(
            NotificationEntity(
                title = "GOLDENODDS Slip of the Day is Live",
                body = "3 verified legs led by Simba SC vs Young Africans Under 2.5. SportyBet TZ code: SB-GOLD1 (sample).",
                isRead = false,
                createdAt = now - 300_000
            )
        )
        dao.insertNotification(
            NotificationEntity(
                title = "NAP of the Day Picks Posted",
                body = "Magazi NAP, Nelly NAP, and AI NAP are live — tap Add to My Acca on Home.",
                isRead = false,
                createdAt = now - 900_000
            )
        )
        dao.insertNotification(
            NotificationEntity(
                title = "Monthly OLBG Competitions Open",
                body = "Track Overall, NAP Competition, Acca Competition, Hot This Week, and vs AI in Ranks.",
                isRead = true,
                createdAt = now - 7_200_000
            )
        )
    }

    fun defaultNapPicks(now: Long = System.currentTimeMillis()): List<NapPickEntity> = listOf(
        NapPickEntity(
            id = "nap_magazi",
            tipsterId = "tipster_magazi",
            tipsterName = "Coach Magazi Tipster",
            label = "Magazi NAP",
            fixtureId = "seed_derby_1",
            home = "Simba SC",
            away = "Young Africans",
            league = "Tanzania Premier League",
            market = "Goals 2.5",
            selection = "Under 2.5",
            odds = 1.65,
            confidenceNote = "Last 5 Mainland Derbies averaged 1.6 goals with tight midfield marking.",
            kickoff = "Today 16:00 EAT",
            isAi = false,
            updatedAt = now
        ),
        NapPickEntity(
            id = "nap_nelly",
            tipsterId = "tipster_nelly",
            tipsterName = "Coach Nelly Tipster",
            label = "Nelly NAP",
            fixtureId = "seed_tpl_2",
            home = "Coastal Union",
            away = "Namungo FC",
            league = "Tanzania Premier League",
            market = "Goals 2.5",
            selection = "Under 2.5",
            odds = 1.48,
            confidenceNote = "Coastal Union conceded only 2 goals in last 6 home TPL outings.",
            kickoff = "Tomorrow 16:00 EAT",
            isAi = false,
            updatedAt = now - 1000
        ),
        NapPickEntity(
            id = "nap_ai",
            tipsterId = "tipster_ai",
            tipsterName = "GOLDENODDS AI Tipster",
            label = "AI NAP",
            fixtureId = "seed_bundes_1",
            home = "Bayern Munich",
            away = "RB Leipzig",
            league = "Bundesliga",
            market = "1X2",
            selection = "1",
            odds = 1.50,
            confidenceNote = "Model win probability 63% with +1.18 home xG differential.",
            kickoff = "Tomorrow 20:30 EAT",
            isAi = true,
            updatedAt = now - 2000
        )
    )

    fun defaultOddsComparisons(): List<OddsComparisonEntity> = listOf(
        // Simba SC vs Young Africans
        OddsComparisonEntity("seed_derby_1", "SportyBet TZ", 1.98, 3.05, 3.70, 2.15, 1.68, 2.05, 1.70),
        OddsComparisonEntity("seed_derby_1", "1xBet TZ", 1.96, 3.12, 3.85, 2.20, 1.65, 2.02, 1.72),
        OddsComparisonEntity("seed_derby_1", "Melbet", 1.95, 3.10, 3.82, 2.22, 1.64, 2.00, 1.73),
        OddsComparisonEntity("seed_derby_1", "BetWinner", 1.94, 3.08, 3.90, 2.18, 1.64, 2.01, 1.72),
        OddsComparisonEntity("seed_derby_1", "MSport", 1.97, 3.09, 3.78, 2.19, 1.66, 2.04, 1.71),
        OddsComparisonEntity("seed_derby_1", "Betway", 1.92, 3.15, 3.75, 2.24, 1.62, 1.98, 1.75),
        // Arsenal vs Chelsea
        OddsComparisonEntity("seed_epl_1", "SportyBet TZ", 2.14, 3.35, 3.40, 1.78, 2.02, 1.68, 2.14),
        OddsComparisonEntity("seed_epl_1", "1xBet TZ", 2.12, 3.45, 3.50, 1.81, 2.00, 1.69, 2.12),
        OddsComparisonEntity("seed_epl_1", "Melbet", 2.10, 3.42, 3.48, 1.80, 1.98, 1.70, 2.10),
        OddsComparisonEntity("seed_epl_1", "BetWinner", 2.08, 3.42, 3.55, 1.84, 1.94, 1.73, 2.05),
        OddsComparisonEntity("seed_epl_1", "MSport", 2.11, 3.40, 3.45, 1.82, 1.97, 1.71, 2.09),
        OddsComparisonEntity("seed_epl_1", "Betway", 2.06, 3.48, 3.35, 1.82, 1.96, 1.72, 2.08),
        // Real Madrid vs Sevilla
        OddsComparisonEntity("seed_laliga_1", "SportyBet TZ", 1.47, 4.45, 6.50, 1.88, 1.92, 1.95, 1.80),
        OddsComparisonEntity("seed_laliga_1", "1xBet TZ", 1.46, 4.52, 6.90, 1.86, 1.94, 1.93, 1.83),
        OddsComparisonEntity("seed_laliga_1", "Melbet", 1.45, 4.55, 6.75, 1.84, 1.96, 1.94, 1.81),
        OddsComparisonEntity("seed_laliga_1", "BetWinner", 1.44, 4.50, 6.80, 1.85, 1.95, 1.92, 1.82),
        OddsComparisonEntity("seed_laliga_1", "MSport", 1.45, 4.48, 6.70, 1.87, 1.93, 1.94, 1.82),
        OddsComparisonEntity("seed_laliga_1", "Betway", 1.42, 4.60, 7.00, 1.82, 1.98, 1.90, 1.85),
        // Coastal Union vs Namungo FC
        OddsComparisonEntity("seed_tpl_2", "SportyBet TZ", 2.28, 2.92, 3.35, 2.50, 1.50, 2.30, 1.55),
        OddsComparisonEntity("seed_tpl_2", "1xBet TZ", 2.25, 2.95, 3.40, 2.55, 1.48, 2.28, 1.56),
        OddsComparisonEntity("seed_tpl_2", "Betway", 2.22, 3.00, 3.45, 2.58, 1.47, 2.25, 1.58),
        // Bayern Munich vs RB Leipzig
        OddsComparisonEntity("seed_bundes_1", "SportyBet TZ", 1.53, 4.35, 5.70, 1.60, 2.30, 1.68, 2.12),
        OddsComparisonEntity("seed_bundes_1", "1xBet TZ", 1.51, 4.45, 6.00, 1.57, 2.38, 1.65, 2.18),
        OddsComparisonEntity("seed_bundes_1", "Melbet", 1.50, 4.40, 5.90, 1.58, 2.35, 1.66, 2.15)
    )

    fun defaultFixtures(now: Long = System.currentTimeMillis()): List<CachedFixtureEntity> = listOf(
        CachedFixtureEntity(
            fixtureId = "seed_derby_1",
            home = "Simba SC",
            away = "Young Africans",
            homeShort = "SSC",
            awayShort = "YGA",
            league = "Tanzania Premier League",
            status = "LIVE",
            minute = "68'",
            homeScore = 1,
            awayScore = 1,
            kickoff = "Second Half",
            possessionHome = 54,
            possessionAway = 46,
            shotsHome = 12,
            shotsAway = 9,
            sotHome = 5,
            sotAway = 4,
            passesHome = 348,
            passesAway = 292,
            probHome = 44,
            probDraw = 31,
            probAway = 25,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        ),
        CachedFixtureEntity(
            fixtureId = "seed_epl_1",
            home = "Arsenal",
            away = "Chelsea",
            homeShort = "ARS",
            awayShort = "CHE",
            league = "Premier League",
            status = "UPCOMING",
            minute = "19:30",
            kickoff = "Today 19:30 EAT",
            possessionHome = 57,
            possessionAway = 43,
            shotsHome = 14,
            shotsAway = 10,
            sotHome = 6,
            sotAway = 4,
            passesHome = 482,
            passesAway = 365,
            probHome = 52,
            probDraw = 26,
            probAway = 22,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        ),
        CachedFixtureEntity(
            fixtureId = "seed_laliga_1",
            home = "Real Madrid",
            away = "Sevilla",
            homeShort = "RMA",
            awayShort = "SEV",
            league = "La Liga",
            status = "UPCOMING",
            minute = "22:00",
            kickoff = "Today 22:00 EAT",
            possessionHome = 60,
            possessionAway = 40,
            shotsHome = 17,
            shotsAway = 8,
            sotHome = 7,
            sotAway = 3,
            passesHome = 540,
            passesAway = 310,
            probHome = 66,
            probDraw = 21,
            probAway = 13,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        ),
        CachedFixtureEntity(
            fixtureId = "seed_tpl_2",
            home = "Coastal Union",
            away = "Namungo FC",
            homeShort = "COU",
            awayShort = "NAM",
            league = "Tanzania Premier League",
            status = "UPCOMING",
            kickoff = "Tomorrow 16:00 EAT",
            probHome = 41,
            probDraw = 33,
            probAway = 26,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        ),
        CachedFixtureEntity(
            fixtureId = "seed_tpl_3",
            home = "Azam FC",
            away = "Singida Black Stars",
            homeShort = "AZM",
            awayShort = "SBS",
            league = "Tanzania Premier League",
            status = "UPCOMING",
            kickoff = "Tomorrow 19:00 EAT",
            probHome = 56,
            probDraw = 27,
            probAway = 17,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        ),
        CachedFixtureEntity(
            fixtureId = "seed_epl_2",
            home = "Liverpool",
            away = "Newcastle",
            homeShort = "LIV",
            awayShort = "NEW",
            league = "Premier League",
            status = "UPCOMING",
            kickoff = "Tomorrow 19:30 EAT",
            probHome = 59,
            probDraw = 24,
            probAway = 17,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        ),
        CachedFixtureEntity(
            fixtureId = "seed_seriea_1",
            home = "Inter Milan",
            away = "Juventus",
            homeShort = "INT",
            awayShort = "JUV",
            league = "Serie A",
            status = "UPCOMING",
            kickoff = "Tomorrow 21:45 EAT",
            probHome = 48,
            probDraw = 30,
            probAway = 22,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        ),
        CachedFixtureEntity(
            fixtureId = "seed_bundes_1",
            home = "Bayern Munich",
            away = "RB Leipzig",
            homeShort = "FCB",
            awayShort = "RBL",
            league = "Bundesliga",
            status = "UPCOMING",
            kickoff = "Tomorrow 20:30 EAT",
            probHome = 63,
            probDraw = 22,
            probAway = 15,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        ),
        CachedFixtureEntity(
            fixtureId = "seed_ucl_1",
            home = "Barcelona",
            away = "Atletico Madrid",
            homeShort = "BAR",
            awayShort = "ATM",
            league = "Champions League",
            status = "UPCOMING",
            kickoff = "In 2d 22:00 EAT",
            probHome = 54,
            probDraw = 26,
            probAway = 20,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        ),
        CachedFixtureEntity(
            fixtureId = "seed_ligue1_1",
            home = "PSG",
            away = "Marseille",
            homeShort = "PSG",
            awayShort = "OM",
            league = "Ligue 1",
            status = "UPCOMING",
            kickoff = "Sat 21:45 EAT",
            probHome = 61,
            probDraw = 22,
            probAway = 17,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        ),
        CachedFixtureEntity(
            fixtureId = "seed_caf_1",
            home = "Al Ahly",
            away = "Esperance",
            homeShort = "AHL",
            awayShort = "EST",
            league = "CAF Champions League",
            status = "UPCOMING",
            kickoff = "Sun 20:00 EAT",
            probHome = 51,
            probDraw = 29,
            probAway = 20,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        ),
        CachedFixtureEntity(
            fixtureId = "seed_europa_1",
            home = "AS Roma",
            away = "Athletic Club",
            homeShort = "ROM",
            awayShort = "ATH",
            league = "Europa League",
            status = "UPCOMING",
            kickoff = "Thu 22:00 EAT",
            probHome = 45,
            probDraw = 31,
            probAway = 24,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        ),
        CachedFixtureEntity(
            fixtureId = "seed_saudi_1",
            home = "Al Hilal",
            away = "Al Nassr",
            homeShort = "HIL",
            awayShort = "NAS",
            league = "Saudi Pro League",
            status = "UPCOMING",
            kickoff = "Fri 20:00 EAT",
            probHome = 50,
            probDraw = 26,
            probAway = 24,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        ),
        CachedFixtureEntity(
            fixtureId = "seed_mls_1",
            home = "Inter Miami",
            away = "LAFC",
            homeShort = "MIA",
            awayShort = "LAF",
            league = "MLS",
            status = "UPCOMING",
            kickoff = "Sun 03:00 EAT",
            probHome = 49,
            probDraw = 25,
            probAway = 26,
            sourceApi = "GOLDENODDS Feed",
            updatedAt = now
        )
    )
}

package com.example.data.local

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "profiles")
data class ProfileEntity(
    @PrimaryKey val id: String,
    val name: String,
    val phone: String = "",
    val email: String = "",
    val role: String = "user", // user, challenger, founder, admin, ai
    val avatar: String = "GO",
    val is18Confirmed: Boolean = true,
    val defaultBookmaker: String = "SportyBet TZ",
    val passwordHash: String = "",
    val createdAt: Long = System.currentTimeMillis()
)

@Entity(tableName = "tipsters")
data class TipsterEntity(
    @PrimaryKey val id: String,
    val name: String,
    val title: String,
    val roi: Double,
    val hitRate: Int,
    val settled: Int,
    val won: Int,
    val isAi: Boolean = false,
    val isFounder: Boolean = false,
    val badge: String = "CHALLENGER", // FOUNDER, AI BOT, CHALLENGER
    val weeklyProfit: Double = 0.0,
    val streak: String = "W-W-L-W-W",
    val napProfit: Double = 0.0,
    val napRecord: String = "0/0",
    val accaProfit: Double = 0.0,
    val accaRecord: String = "0/0",
    val followersCount: Int = 120,
    val sparklineCsv: String = "0.0,1.2,2.8,2.1,4.0,5.5,7.2"
)

@Entity(tableName = "slips")
data class SlipEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val userId: String,
    val tipsterId: String,
    val tipsterName: String,
    val tipsterRole: String,
    val title: String,
    val totalOdds: Double,
    val status: String = "PENDING", // PENDING, WON, LOST
    val isSlipOfDay: Boolean = false,
    val isAi: Boolean = false,
    val approved: Boolean = true,
    val timeLabel: String = "Just now",
    val createdAt: Long = System.currentTimeMillis()
)

@Entity(
    tableName = "slip_legs",
    foreignKeys = [
        ForeignKey(
            entity = SlipEntity::class,
            parentColumns = ["id"],
            childColumns = ["slipId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("slipId")]
)
data class SlipLegEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val slipId: Long,
    val fixtureId: String = "",
    val home: String,
    val away: String,
    val league: String,
    val market: String,
    val selection: String,
    val odds: Double,
    val kickoff: String = "Today",
    val result: String = "PENDING"
)

@Entity(
    tableName = "booking_codes",
    foreignKeys = [
        ForeignKey(
            entity = SlipEntity::class,
            parentColumns = ["id"],
            childColumns = ["slipId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("slipId")]
)
data class BookingCodeEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val slipId: Long,
    val bookmaker: String,
    val code: String
)

@Entity(
    tableName = "comments",
    foreignKeys = [
        ForeignKey(
            entity = SlipEntity::class,
            parentColumns = ["id"],
            childColumns = ["slipId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("slipId")]
)
data class CommentEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val slipId: Long,
    val userId: String,
    val authorName: String,
    val body: String,
    val createdAt: Long = System.currentTimeMillis()
)

@Entity(
    tableName = "likes",
    primaryKeys = ["slipId", "userId"],
    foreignKeys = [
        ForeignKey(
            entity = SlipEntity::class,
            parentColumns = ["id"],
            childColumns = ["slipId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("slipId")]
)
data class LikeEntity(
    val slipId: Long,
    val userId: String,
    val createdAt: Long = System.currentTimeMillis()
)

@Entity(
    tableName = "follows",
    primaryKeys = ["tipsterId", "userId"]
)
data class FollowEntity(
    val tipsterId: String,
    val userId: String,
    val createdAt: Long = System.currentTimeMillis()
)

@Entity(tableName = "notifications")
data class NotificationEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val body: String,
    val isRead: Boolean = false,
    val createdAt: Long = System.currentTimeMillis()
)

@Entity(tableName = "cached_fixtures")
data class CachedFixtureEntity(
    @PrimaryKey val fixtureId: String,
    val home: String,
    val away: String,
    val homeShort: String = "",
    val awayShort: String = "",
    val homeLogo: String = "",
    val awayLogo: String = "",
    val league: String,
    val status: String = "UPCOMING", // LIVE, HT, FT, UPCOMING
    val minute: String = "",
    val homeScore: Int? = null,
    val awayScore: Int? = null,
    val kickoff: String = "Today",
    val possessionHome: Int = 50,
    val possessionAway: Int = 50,
    val shotsHome: Int = 0,
    val shotsAway: Int = 0,
    val sotHome: Int = 0,
    val sotAway: Int = 0,
    val passesHome: Int = 0,
    val passesAway: Int = 0,
    val probHome: Int = 40,
    val probDraw: Int = 30,
    val probAway: Int = 30,
    val sourceApi: String = "Cache",
    val updatedAt: Long = System.currentTimeMillis()
)

@Entity(tableName = "my_accas")
data class MyAccaEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val userId: String,
    val title: String,
    val stakeTzs: Long = 2000L,
    val totalOdds: Double,
    val potentialReturnTzs: Long,
    val bookmaker: String = "SportyBet TZ",
    val createdAt: Long = System.currentTimeMillis()
)

@Entity(
    tableName = "my_acca_legs",
    foreignKeys = [
        ForeignKey(
            entity = MyAccaEntity::class,
            parentColumns = ["id"],
            childColumns = ["accaId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("accaId")]
)
data class MyAccaLegEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val accaId: Long,
    val fixtureId: String,
    val matchLabel: String,
    val league: String,
    val market: String,
    val selection: String,
    val odds: Double,
    val kickoff: String = "Today"
)

@Entity(tableName = "nap_picks")
data class NapPickEntity(
    @PrimaryKey val id: String,
    val tipsterId: String,
    val tipsterName: String,
    val label: String, // e.g. "Magazi NAP", "Nelly NAP", "AI NAP"
    val fixtureId: String,
    val home: String,
    val away: String,
    val league: String,
    val market: String,
    val selection: String,
    val odds: Double,
    val confidenceNote: String,
    val kickoff: String = "Today",
    val isAi: Boolean = false,
    val updatedAt: Long = System.currentTimeMillis()
)

@Entity(
    tableName = "odds_comparison",
    primaryKeys = ["fixtureId", "bookmaker"]
)
data class OddsComparisonEntity(
    val fixtureId: String,
    val bookmaker: String,
    val homeOdds: Double,
    val drawOdds: Double,
    val awayOdds: Double,
    val over25Odds: Double,
    val under25Odds: Double,
    val bttsYesOdds: Double,
    val bttsNoOdds: Double
)

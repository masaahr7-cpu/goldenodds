package com.example.data.model

/**
 * Represents a logged-in device session (Android, Web, or iOS PWA) synced in real time.
 */
data class DeviceSession(
    val deviceId: String = "",
    val userId: String = "",
    val deviceName: String = "",
    val platform: String = "android",
    val appVersion: String = "1.0",
    val revoked: Boolean = false,
    val createdAtMs: Long = 0L,
    val lastActiveAtMs: Long = 0L
)

/**
 * Synced favourite item (slip, tipster, or match).
 */
data class SyncedFavourite(
    val favId: String = "",
    val kind: String = "slip",
    val title: String = "",
    val subtitle: String = "",
    val createdAtMs: Long = 0L
)

/**
 * Personal converted booking code entry synced across Android, Web, and iOS.
 */
data class SyncedConvertedCode(
    val convId: String = "",
    val fromBookie: String = "",
    val toBookie: String = "",
    val sourceCode: String = "",
    val convertedCode: String = "",
    val totalOdds: Double = 1.0,
    val deepLink: String = "",
    val createdAtMs: Long = 0L
)

/**
 * Personal activity history item synced across devices.
 */
data class SyncedHistoryItem(
    val histId: String = "",
    val action: String = "view",
    val code: String = "",
    val bookmakerName: String = "",
    val title: String = "",
    val totalOdds: Double = 0.0,
    val createdAtMs: Long = 0L
)

/**
 * Real-time synced active My Acca draft stored at /users/{uid}/active_acca/current.
 */
data class ActiveAccaState(
    val legs: List<AccaSelection> = emptyList(),
    val stakeTzs: Int = 2000,
    val totalOdds: Double = 1.0,
    val bookmaker: String = "SportyBet TZ",
    val updatedAtMs: Long = 0L
)

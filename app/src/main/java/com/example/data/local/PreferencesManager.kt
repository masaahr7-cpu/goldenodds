package com.example.data.local

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.example.data.model.AccaSelection
import com.example.data.model.BOOKIES
import com.example.data.model.DEFAULT_BOOKIE_NAME
import com.example.data.model.GUEST_DAILY_SLIP_VIEW_LIMIT
import com.example.data.model.PastedSlipData
import com.example.data.model.ServiceConfig
import com.example.data.model.todayEatDateKey
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import org.json.JSONArray
import org.json.JSONObject

private val Context.dataStore by preferencesDataStore(name = "goldenodds_prefs")

class PreferencesManager(private val context: Context) {

    private object Keys {
        val CURRENT_USER_ID = stringPreferencesKey("current_user_id")
        val DEFAULT_BOOKMAKER = stringPreferencesKey("user_default_bookie")
        val MY_ACCA_JSON = stringPreferencesKey("my_acca_guest_json")
        val MY_ACCA_STAKE = longPreferencesKey("my_acca_stake_tzs")
        val LAST_FIXTURES_SYNC_MS = longPreferencesKey("last_fixtures_sync_ms")
        val LAST_LIVE_SYNC_MS = longPreferencesKey("last_live_sync_ms")
        val LAST_SYNC_ONLINE = booleanPreferencesKey("last_sync_online")
        val LAST_SYNC_SOURCE = stringPreferencesKey("last_sync_source")

        // White-label Paste Slip local state (no keys stored on device)
        val GUEST_SLIP_VIEW_DATE = stringPreferencesKey("guest_slip_view_date")
        val GUEST_SLIP_VIEW_COUNT = intPreferencesKey("guest_slip_view_count")
        val SAVED_PASTED_SLIPS_JSON = stringPreferencesKey("saved_pasted_slips_json")
        val FOLLOWED_PASTED_SLIPS = stringSetPreferencesKey("followed_pasted_slips")

        // Local-only username + password auth (no Firebase Auth needed)
        val LOCAL_USERS_JSON = stringPreferencesKey("goldenodds_users")
        val LOCAL_SESSION_JSON = stringPreferencesKey("goldenodds_session")

        // Device identity
        val DEVICE_ID = stringPreferencesKey("one_account_device_id")
        val PENDING_EMAIL_LINK_EMAIL = stringPreferencesKey("pending_email_link_email")
    }

    val currentUserIdFlow: Flow<String?> = context.dataStore.data.map { prefs ->
        prefs[Keys.CURRENT_USER_ID]?.takeIf { it.isNotBlank() }
    }

    val defaultBookmakerFlow: Flow<String> = context.dataStore.data.map { prefs ->
        val raw = prefs[Keys.DEFAULT_BOOKMAKER].orEmpty()
        BOOKIES.firstOrNull {
            it.name.equals(raw, ignoreCase = true) || it.shortLabel.equals(raw, ignoreCase = true)
        }?.name ?: DEFAULT_BOOKIE_NAME
    }

    val myAccaStakeFlow: Flow<Long> = context.dataStore.data.map { prefs ->
        prefs[Keys.MY_ACCA_STAKE] ?: 2000L
    }

    val myAccaSelectionsFlow: Flow<List<AccaSelection>> = context.dataStore.data.map { prefs ->
        decodeAccaSelections(prefs[Keys.MY_ACCA_JSON].orEmpty())
    }

    val savedPastedSlipsFlow: Flow<List<PastedSlipData>> = context.dataStore.data.map { prefs ->
        PastedSlipData.decodeList(prefs[Keys.SAVED_PASTED_SLIPS_JSON].orEmpty())
    }

    val followedPastedSlipsFlow: Flow<Set<String>> = context.dataStore.data.map { prefs ->
        prefs[Keys.FOLLOWED_PASTED_SLIPS] ?: emptySet()
    }

    val guestSlipViewsRemainingFlow: Flow<Int> = context.dataStore.data.map { prefs ->
        val today = todayEatDateKey()
        val storedDate = prefs[Keys.GUEST_SLIP_VIEW_DATE]
        val used = if (storedDate == today) prefs[Keys.GUEST_SLIP_VIEW_COUNT] ?: 0 else 0
        (GUEST_DAILY_SLIP_VIEW_LIMIT - used).coerceAtLeast(0)
    }

    val configFlow: Flow<ServiceConfig> = context.dataStore.data.map { prefs ->
        ServiceConfig(
            lastFixturesSyncMs = prefs[Keys.LAST_FIXTURES_SYNC_MS] ?: 0L,
            lastLiveSyncMs = prefs[Keys.LAST_LIVE_SYNC_MS] ?: 0L,
            lastSyncWasOnline = prefs[Keys.LAST_SYNC_ONLINE] ?: false,
            lastSyncSource = prefs[Keys.LAST_SYNC_SOURCE]?.takeIf { it.isNotBlank() } ?: "Offline Cache"
        )
    }

    suspend fun getConfig(): ServiceConfig = configFlow.first()

    suspend fun setCurrentUserId(userId: String?) {
        context.dataStore.edit { prefs ->
            if (userId.isNullOrBlank()) prefs.remove(Keys.CURRENT_USER_ID)
            else prefs[Keys.CURRENT_USER_ID] = userId
        }
    }

    suspend fun getLocalUsersJson(): String =
        context.dataStore.data.first()[Keys.LOCAL_USERS_JSON].orEmpty()

    suspend fun saveLocalUsersJson(json: String) {
        context.dataStore.edit { prefs ->
            prefs[Keys.LOCAL_USERS_JSON] = json
        }
    }

    suspend fun saveLocalSession(usernameKey: String, displayName: String) {
        val obj = JSONObject().apply {
            put("username", usernameKey)
            put("displayName", displayName)
            put("loggedInAt", System.currentTimeMillis())
        }
        context.dataStore.edit { prefs ->
            prefs[Keys.LOCAL_SESSION_JSON] = obj.toString()
            prefs[Keys.CURRENT_USER_ID] = usernameKey
        }
    }

    suspend fun clearLocalSession() {
        context.dataStore.edit { prefs ->
            prefs.remove(Keys.LOCAL_SESSION_JSON)
            prefs.remove(Keys.CURRENT_USER_ID)
        }
    }

    suspend fun saveProfilePhotoLocal(usernameKey: String, photoBase64: String) {
        val clean = usernameKey.lowercase().trim()
        if (clean.isEmpty()) return
        val key = stringPreferencesKey("goldenodds_profile_$clean")
        context.dataStore.edit { prefs ->
            prefs[key] = JSONObject().apply {
                put("username", clean)
                put("photoBase64", photoBase64)
                put("updatedAt", System.currentTimeMillis())
            }.toString()
        }
    }

    suspend fun getProfilePhotoLocal(usernameKey: String): String {
        val clean = usernameKey.lowercase().trim()
        if (clean.isEmpty()) return ""
        val key = stringPreferencesKey("goldenodds_profile_$clean")
        val raw = context.dataStore.data.first()[key].orEmpty()
        if (raw.isBlank()) return ""
        return runCatching {
            JSONObject(raw).optString("photoBase64", "")
        }.getOrDefault("")
    }

    suspend fun saveLocalLeaderboardJson(json: String) {
        val key = stringPreferencesKey("goldenodds_leaderboard")
        context.dataStore.edit { prefs ->
            prefs[key] = json
        }
    }

    suspend fun getLocalLeaderboardJson(): String {
        val key = stringPreferencesKey("goldenodds_leaderboard")
        return context.dataStore.data.first()[key].orEmpty()
    }

    suspend fun getOrCreateDeviceId(): String {
        val current = context.dataStore.data.first()[Keys.DEVICE_ID]
        if (!current.isNullOrBlank()) return current
        val created = "dev_" + java.util.UUID.randomUUID().toString().replace("-", "").take(20)
        context.dataStore.edit { prefs ->
            prefs[Keys.DEVICE_ID] = created
        }
        return created
    }

    suspend fun setPendingEmailLinkEmail(email: String?) {
        context.dataStore.edit { prefs ->
            if (email.isNullOrBlank()) prefs.remove(Keys.PENDING_EMAIL_LINK_EMAIL)
            else prefs[Keys.PENDING_EMAIL_LINK_EMAIL] = email.trim()
        }
    }

    suspend fun getPendingEmailLinkEmail(): String? =
        context.dataStore.data.first()[Keys.PENDING_EMAIL_LINK_EMAIL]?.takeIf { it.isNotBlank() }

    suspend fun clearPendingEmailLinkEmail() {
        setPendingEmailLinkEmail(null)
    }

    suspend fun setDefaultBookmaker(bookmaker: String) {
        val valid = BOOKIES.firstOrNull {
            it.name.equals(bookmaker, ignoreCase = true) ||
                it.shortLabel.equals(bookmaker, ignoreCase = true)
        }?.name ?: DEFAULT_BOOKIE_NAME
        context.dataStore.edit { prefs ->
            prefs[Keys.DEFAULT_BOOKMAKER] = valid
        }
    }

    suspend fun setMyAccaStake(stakeTzs: Long) {
        context.dataStore.edit { prefs ->
            prefs[Keys.MY_ACCA_STAKE] = stakeTzs.coerceAtLeast(0L)
        }
    }

    suspend fun consumeGuestSlipView(): Boolean {
        val today = todayEatDateKey()
        var allowed = true
        context.dataStore.edit { prefs ->
            val storedDate = prefs[Keys.GUEST_SLIP_VIEW_DATE]
            val used = if (storedDate == today) prefs[Keys.GUEST_SLIP_VIEW_COUNT] ?: 0 else 0
            if (used >= GUEST_DAILY_SLIP_VIEW_LIMIT) {
                allowed = false
            } else {
                prefs[Keys.GUEST_SLIP_VIEW_DATE] = today
                prefs[Keys.GUEST_SLIP_VIEW_COUNT] = used + 1
                allowed = true
            }
        }
        return allowed
    }

    suspend fun savePastedSlipLocal(slip: PastedSlipData) {
        context.dataStore.edit { prefs ->
            val current = PastedSlipData.decodeList(prefs[Keys.SAVED_PASTED_SLIPS_JSON].orEmpty())
                .filterNot { it.cacheKey == slip.cacheKey }
            val updated = (listOf(slip.copy(isSaved = true)) + current).take(25)
            prefs[Keys.SAVED_PASTED_SLIPS_JSON] = PastedSlipData.encodeList(updated)
        }
    }

    suspend fun saveCachedSportyBetSlipLocal(code: String, slip: PastedSlipData) {
        val clean = code.trim().uppercase()
        if (clean.isEmpty()) return
        val key = stringPreferencesKey("sportybet_$clean")
        context.dataStore.edit { prefs ->
            prefs[key] = slip.toJson().toString()
        }
    }

    suspend fun getCachedSportyBetSlipLocal(code: String): PastedSlipData? {
        val clean = code.trim().uppercase()
        if (clean.isEmpty()) return null
        val key = stringPreferencesKey("sportybet_$clean")
        val raw = context.dataStore.data.first()[key].orEmpty()
        if (raw.isBlank()) return null
        return runCatching {
            PastedSlipData.fromJson(JSONObject(raw), fromCache = true)
        }.getOrNull()?.takeIf { it.legs.isNotEmpty() }
    }

    suspend fun removeSavedPastedSlipLocal(cacheKey: String) {
        context.dataStore.edit { prefs ->
            val current = PastedSlipData.decodeList(prefs[Keys.SAVED_PASTED_SLIPS_JSON].orEmpty())
                .filterNot { it.cacheKey == cacheKey }
            prefs[Keys.SAVED_PASTED_SLIPS_JSON] = PastedSlipData.encodeList(current)
        }
    }

    suspend fun toggleFollowPastedSlipLocal(cacheKey: String): Boolean {
        var nowFollowing = false
        context.dataStore.edit { prefs ->
            val current = prefs[Keys.FOLLOWED_PASTED_SLIPS].orEmpty().toMutableSet()
            nowFollowing = if (cacheKey in current) {
                current.remove(cacheKey)
                false
            } else {
                current.add(cacheKey)
                true
            }
            prefs[Keys.FOLLOWED_PASTED_SLIPS] = current
        }
        return nowFollowing
    }

    suspend fun saveMyAccaSelections(selections: List<AccaSelection>) {
        val arr = JSONArray()
        selections.forEach { s ->
            arr.put(
                JSONObject().apply {
                    put("id", s.id)
                    put("fixtureId", s.fixtureId)
                    put("matchLabel", s.matchLabel)
                    put("league", s.league)
                    put("market", s.market)
                    put("selection", s.selection)
                    put("odds", s.odds)
                    put("kickoff", s.kickoff)
                }
            )
        }
        context.dataStore.edit { prefs ->
            prefs[Keys.MY_ACCA_JSON] = arr.toString()
        }
    }

    private fun decodeAccaSelections(raw: String): List<AccaSelection> {
        if (raw.isBlank()) return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    add(
                        AccaSelection(
                            id = o.optString("id"),
                            fixtureId = o.optString("fixtureId"),
                            matchLabel = o.optString("matchLabel"),
                            league = o.optString("league"),
                            market = o.optString("market"),
                            selection = o.optString("selection"),
                            odds = o.optDouble("odds", 1.0),
                            kickoff = o.optString("kickoff", "Today")
                        )
                    )
                }
            }
        }.getOrDefault(emptyList())
    }

    suspend fun markFixturesSynced(
        ts: Long = System.currentTimeMillis(),
        online: Boolean = true,
        source: String = "ESPN Live"
    ) {
        context.dataStore.edit {
            it[Keys.LAST_FIXTURES_SYNC_MS] = ts
            it[Keys.LAST_SYNC_ONLINE] = online
            it[Keys.LAST_SYNC_SOURCE] = source
        }
    }

    suspend fun markLiveSynced(
        ts: Long = System.currentTimeMillis(),
        online: Boolean = true,
        source: String = "ESPN Live"
    ) {
        context.dataStore.edit {
            it[Keys.LAST_LIVE_SYNC_MS] = ts
            it[Keys.LAST_SYNC_ONLINE] = online
            it[Keys.LAST_SYNC_SOURCE] = source
        }
    }

    suspend fun saveLiveCache(
        dateParam: String,
        encodedMatchesJson: String,
        updatedAtMs: Long
    ) {
        val dataKey = stringPreferencesKey("espn_live_cache_$dateParam")
        val tsKey = longPreferencesKey("espn_live_ts_$dateParam")
        val lastDataKey = stringPreferencesKey("espn_live_cache_last")
        val lastTsKey = longPreferencesKey("espn_live_ts_last")
        val lastDateKey = stringPreferencesKey("espn_live_date_last")
        context.dataStore.edit { prefs ->
            prefs[dataKey] = encodedMatchesJson
            prefs[tsKey] = updatedAtMs
            prefs[lastDataKey] = encodedMatchesJson
            prefs[lastTsKey] = updatedAtMs
            prefs[lastDateKey] = dateParam
        }
    }

    suspend fun getLiveCache(dateParam: String): Pair<String, Long>? {
        val prefs = context.dataStore.data.first()
        val dataKey = stringPreferencesKey("espn_live_cache_$dateParam")
        val tsKey = longPreferencesKey("espn_live_ts_$dateParam")
        val exactData = prefs[dataKey]
        val exactTs = prefs[tsKey] ?: 0L
        if (!exactData.isNullOrBlank()) {
            return exactData to exactTs
        }
        return null
    }

    suspend fun getLastSuccessfulLiveCache(): Pair<String, Long>? {
        val prefs = context.dataStore.data.first()
        val lastDataKey = stringPreferencesKey("espn_live_cache_last")
        val lastTsKey = longPreferencesKey("espn_live_ts_last")
        val data = prefs[lastDataKey]
        val ts = prefs[lastTsKey] ?: 0L
        return if (!data.isNullOrBlank()) data to ts else null
    }
}

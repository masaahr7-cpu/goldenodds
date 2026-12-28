package com.example.data.remote

import android.os.Build
import com.example.data.local.ProfileEntity
import com.example.data.model.AccaSelection
import com.example.data.model.ActiveAccaState
import com.example.data.model.DeviceSession
import com.example.data.model.PastedSlipData
import com.example.data.model.SavedAccaWithLegs
import com.example.data.model.SyncedConvertedCode
import com.example.data.model.SyncedFavourite
import com.example.data.model.SyncedHistoryItem
import com.example.data.local.MyAccaLegEntity
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

/**
 * Real-time multi-device sync service for GOLDENODDS One Account.
 * Shares the named Firestore instance owned by [FirebaseService].
 */
class AccountSyncService(private val firebase: FirebaseService) {

    private val db: FirebaseFirestore get() = firebase.db

    private fun sanitizeId(raw: String): String =
        raw.replace(Regex("[^a-zA-Z0-9_\\-]"), "_").take(120).ifBlank { "doc_1" }

    private fun currentDeviceName(): String {
        val manu = Build.MANUFACTURER.orEmpty().trim().replaceFirstChar { it.uppercase() }
        val model = Build.MODEL.orEmpty().trim()
        return listOf(manu, model).filter { it.isNotBlank() }.joinToString(" ").ifBlank { "Android Phone" }.take(64)
    }

    private fun Timestamp?.toMillisOrZero(): Long = this?.toDate()?.time ?: 0L

    private fun isFsCancel(error: Throwable): Boolean {
        val fsError = generateSequence(error) { it.cause }
            .filterIsInstance<FirebaseFirestoreException>().firstOrNull()
        return fsError == null && error is CancellationException
    }

    // --- PROFILE SYNC ---

    fun observeUserProfile(uid: String): Flow<ProfileEntity?> =
        db.collection("users").document(uid)
            .snapshots()
            .map { doc ->
                if (!doc.exists()) return@map null
                val data = doc.data ?: return@map null
                val name = (data["name"] as? String).orEmpty().ifBlank { "GOLDENODDS Member" }
                ProfileEntity(
                    id = uid,
                    name = name,
                    email = (data["email"] as? String).orEmpty(),
                    phone = (data["phone"] as? String).orEmpty(),
                    role = (data["role"] as? String).orEmpty().ifBlank { "user" },
                    defaultBookmaker = (data["defaultBookie"] as? String).orEmpty().ifBlank { "SportyBet TZ" },
                    avatar = (data["avatar"] as? String).orEmpty().ifBlank { "GO" }
                )
            }
            .catch { error ->
                if (isFsCancel(error)) throw error
                handleFirestoreError(error, OperationType.GET, "users/$uid")
                emit(null)
            }

    // --- ACTIVE MY ACCA SYNC (live draft across Android, Web, iOS) ---

    fun observeActiveAcca(uid: String): Flow<ActiveAccaState?> =
        db.collection("users").document(uid).collection("active_acca").document("current")
            .snapshots()
            .map { doc ->
                if (!doc.exists()) return@map null
                val data = doc.data ?: return@map null
                @Suppress("UNCHECKED_CAST")
                val rawLegs = data["legs"] as? List<Map<String, Any?>> ?: emptyList()
                val legs = rawLegs.mapNotNull { m ->
                    val match = (m["matchLabel"] as? String) ?: (m["match"] as? String) ?: return@mapNotNull null
                    val selection = (m["selection"] as? String) ?: return@mapNotNull null
                    val odds = (m["odds"] as? Number)?.toDouble() ?: 1.0
                    val fixtureId = (m["fixtureId"] as? String).orEmpty().ifBlank { match.lowercase().replace(" ", "_") }
                    val market = (m["market"] as? String).orEmpty().ifBlank { "1X2" }
                    val league = (m["league"] as? String).orEmpty().ifBlank { "Football" }
                    val kickoff = (m["kickoff"] as? String).orEmpty().ifBlank { "Today" }
                    val id = (m["id"] as? String).orEmpty().ifBlank { "${fixtureId}_${market}_${selection}".replace(" ", "_") }
                    AccaSelection(
                        id = id,
                        fixtureId = fixtureId,
                        matchLabel = match,
                        league = league,
                        market = market,
                        selection = selection,
                        odds = odds,
                        kickoff = kickoff
                    )
                }
                val stake = (data["stakeTzs"] as? Number)?.toInt() ?: 2000
                val totalOdds = (data["totalOdds"] as? Number)?.toDouble() ?: legs.fold(1.0) { acc, l -> acc * l.odds }
                val bookmaker = (data["bookmaker"] as? String).orEmpty().ifBlank { "SportyBet TZ" }
                val updatedAt = (data["updatedAt"] as? Timestamp).toMillisOrZero()
                ActiveAccaState(
                    legs = legs,
                    stakeTzs = stake.coerceAtLeast(0),
                    totalOdds = totalOdds.coerceAtLeast(1.0),
                    bookmaker = bookmaker,
                    updatedAtMs = updatedAt
                )
            }
            .catch { error ->
                if (isFsCancel(error)) throw error
                handleFirestoreError(error, OperationType.GET, "users/$uid/active_acca/current")
                emit(null)
            }

    suspend fun pushActiveAcca(
        uid: String,
        legs: List<AccaSelection>,
        stakeTzs: Long,
        bookmaker: String
    ): Result<Unit> = try {
        val totalOdds = legs.fold(1.0) { acc, l -> acc * l.odds }.coerceAtLeast(1.0)
        val legMaps = legs.take(25).map { l ->
            mapOf(
                "id" to l.id.take(120),
                "fixtureId" to l.fixtureId.take(120),
                "matchLabel" to l.matchLabel.take(120),
                "league" to l.league.take(80),
                "market" to l.market.take(60),
                "selection" to l.selection.take(60),
                "odds" to l.odds,
                "kickoff" to l.kickoff.take(40)
            )
        }
        val payload = hashMapOf<String, Any>(
            "userId" to uid,
            "stakeTzs" to stakeTzs.coerceIn(0L, 100_000_000L),
            "totalOdds" to totalOdds,
            "bookmaker" to bookmaker.take(40).ifBlank { "SportyBet TZ" },
            "legs" to legMaps,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        db.collection("users").document(uid)
            .collection("active_acca").document("current")
            .set(payload)
            .await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "users/$uid/active_acca/current")
        Result.failure(e)
    }

    // --- SAVED ACCAS & SAVED SLIPS ---

    fun observeRemoteSavedAccas(uid: String): Flow<List<SavedAccaWithLegs>> =
        db.collection("my_accas")
            .whereEqualTo("userId", uid)
            .snapshots()
            .map { snap ->
                snap.documents.mapNotNull { doc ->
                    val data = doc.data ?: return@mapNotNull null
                    @Suppress("UNCHECKED_CAST")
                    val rawLegs = data["legs"] as? List<Map<String, Any?>> ?: emptyList()
                    val pseudoId = doc.id.hashCode().toLong().let { if (it < 0) -it else it }
                    val legs = rawLegs.mapIndexed { idx, m ->
                        MyAccaLegEntity(
                            id = idx.toLong() + 1L,
                            accaId = pseudoId,
                            fixtureId = (m["fixtureId"] as? String).orEmpty(),
                            matchLabel = (m["matchLabel"] as? String).orEmpty().ifBlank { (m["match"] as? String).orEmpty() },
                            league = (m["league"] as? String).orEmpty().ifBlank { "Football" },
                            market = (m["market"] as? String).orEmpty().ifBlank { "1X2" },
                            selection = (m["selection"] as? String).orEmpty(),
                            odds = (m["odds"] as? Number)?.toDouble() ?: 1.0,
                            kickoff = (m["kickoff"] as? String).orEmpty().ifBlank { "Today" }
                        )
                    }
                    SavedAccaWithLegs(
                        id = pseudoId,
                        title = (data["title"] as? String).orEmpty().ifBlank { "${legs.size}-Fold My Acca" },
                        stakeTzs = (data["stakeTzs"] as? Number)?.toLong() ?: 2000L,
                        totalOdds = (data["totalOdds"] as? Number)?.toDouble() ?: 1.0,
                        potentialReturnTzs = (data["potentialReturnTzs"] as? Number)?.toLong() ?: 0L,
                        bookmaker = (data["bookmaker"] as? String).orEmpty().ifBlank { "SportyBet TZ" },
                        createdAt = (data["createdAt"] as? Timestamp).toMillisOrZero(),
                        legs = legs
                    )
                }.sortedByDescending { it.createdAt }
            }
            .catch { error ->
                if (isFsCancel(error)) throw error
                handleFirestoreError(error, OperationType.LIST, "my_accas")
                emit(emptyList())
            }

    fun observeRemoteSavedSlips(uid: String): Flow<List<PastedSlipData>> =
        db.collection("saved_slips")
            .whereEqualTo("userId", uid)
            .snapshots()
            .map { snap ->
                snap.documents.mapNotNull { doc ->
                    val data = doc.data ?: return@mapNotNull null
                    val cacheKey = (data["cacheKey"] as? String).orEmpty().ifBlank { doc.id }
                    val code = (data["code"] as? String).orEmpty().ifBlank { return@mapNotNull null }
                    val bookmakerName = (data["bookmakerName"] as? String).orEmpty().ifBlank { "SportyBet TZ" }
                    val totalOdds = (data["totalOdds"] as? Number)?.toDouble() ?: 1.0
                    @Suppress("UNCHECKED_CAST")
                    val rawLegs = data["legs"] as? List<Map<String, Any?>> ?: emptyList()
                    val legs = rawLegs.mapIndexedNotNull { idx, m ->
                        val home = (m["homeTeam"] as? String).orEmpty().ifBlank { (m["home"] as? String).orEmpty() }
                        val away = (m["awayTeam"] as? String).orEmpty().ifBlank { (m["away"] as? String).orEmpty() }
                        val title = (m["matchTitle"] as? String).orEmpty().ifBlank {
                            if (home.isNotBlank() && away.isNotBlank()) "$home vs $away" else ""
                        }
                        if (title.isBlank()) return@mapIndexedNotNull null
                        com.example.data.model.PastedSlipLeg(
                            index = (m["index"] as? Number)?.toInt() ?: (idx + 1),
                            matchTitle = title,
                            homeTeam = home,
                            awayTeam = away,
                            league = (m["league"] as? String).orEmpty().ifBlank { "Football" },
                            market = (m["market"] as? String).orEmpty().ifBlank { "1X2" },
                            pick = (m["pick"] as? String).orEmpty().ifBlank { (m["selection"] as? String).orEmpty() },
                            odds = (m["odds"] as? Number)?.toDouble() ?: 1.0,
                            kickoffEat = (m["kickoffEat"] as? String).orEmpty(),
                            status = com.example.data.model.SlipLegStatus.fromRaw((m["status"] as? String).orEmpty().ifBlank { "UPCOMING" }),
                            liveScore = (m["liveScore"] as? String)?.takeIf { it.isNotBlank() }
                        )
                    }
                    PastedSlipData(
                        cacheKey = cacheKey,
                        bookmakerKey = bookmakerName.lowercase().replace(" ", ""),
                        bookmakerName = bookmakerName,
                        code = code,
                        totalOdds = totalOdds,
                        legs = legs,
                        isSaved = true,
                        fetchedAtMs = (data["createdAt"] as? Timestamp).toMillisOrZero()
                    )
                }.sortedByDescending { it.fetchedAtMs }
            }
            .catch { error ->
                if (isFsCancel(error)) throw error
                handleFirestoreError(error, OperationType.LIST, "saved_slips")
                emit(emptyList())
            }

    fun observeRemoteFollowedTipsters(uid: String): Flow<Set<String>> =
        db.collection("follows")
            .whereEqualTo("userId", uid)
            .snapshots()
            .map { snap ->
                snap.documents.mapNotNull { it.getString("tipsterId")?.takeIf(String::isNotBlank) }.toSet()
            }
            .catch { error ->
                if (isFsCancel(error)) throw error
                handleFirestoreError(error, OperationType.LIST, "follows")
                emit(emptySet())
            }

    fun observeRemoteFollowedSlips(uid: String): Flow<Set<String>> =
        db.collection("followed_slips")
            .whereEqualTo("userId", uid)
            .snapshots()
            .map { snap ->
                snap.documents.mapNotNull { it.getString("cacheKey")?.takeIf(String::isNotBlank) }.toSet()
            }
            .catch { error ->
                if (isFsCancel(error)) throw error
                handleFirestoreError(error, OperationType.LIST, "followed_slips")
                emit(emptySet())
            }

    // --- FAVOURITES ---

    fun observeFavourites(uid: String): Flow<List<SyncedFavourite>> =
        db.collection("users").document(uid).collection("favourites")
            .snapshots()
            .map { snap ->
                snap.documents.mapNotNull { d ->
                    val data = d.data ?: return@mapNotNull null
                    SyncedFavourite(
                        favId = (data["favId"] as? String).orEmpty().ifBlank { d.id },
                        kind = (data["kind"] as? String).orEmpty().ifBlank { "slip" },
                        title = (data["title"] as? String).orEmpty(),
                        subtitle = (data["subtitle"] as? String).orEmpty(),
                        createdAtMs = (data["createdAt"] as? Timestamp).toMillisOrZero()
                    )
                }.sortedByDescending { it.createdAtMs }
            }
            .catch { error ->
                if (isFsCancel(error)) throw error
                handleFirestoreError(error, OperationType.LIST, "users/$uid/favourites")
                emit(emptyList())
            }

    suspend fun toggleFavourite(uid: String, fav: SyncedFavourite, add: Boolean): Result<Unit> = try {
        val docId = sanitizeId(fav.favId)
        val ref = db.collection("users").document(uid).collection("favourites").document(docId)
        if (add) {
            ref.set(
                mapOf(
                    "userId" to uid,
                    "favId" to docId,
                    "kind" to fav.kind.takeIf { it in listOf("slip", "tipster", "match") }.orEmpty().ifBlank { "slip" },
                    "title" to fav.title.take(120).ifBlank { "Favourite" },
                    "subtitle" to fav.subtitle.take(160),
                    "createdAt" to FieldValue.serverTimestamp()
                )
            ).await()
        } else {
            ref.delete().await()
        }
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "users/$uid/favourites")
        Result.failure(e)
    }

    // --- CONVERTED CODES ---

    fun observeConvertedCodes(uid: String): Flow<List<SyncedConvertedCode>> =
        db.collection("users").document(uid).collection("converted_codes")
            .snapshots()
            .map { snap ->
                snap.documents.mapNotNull { d ->
                    val data = d.data ?: return@mapNotNull null
                    SyncedConvertedCode(
                        convId = d.id,
                        fromBookie = (data["fromBookie"] as? String).orEmpty(),
                        toBookie = (data["toBookie"] as? String).orEmpty(),
                        sourceCode = (data["sourceCode"] as? String).orEmpty(),
                        convertedCode = (data["convertedCode"] as? String).orEmpty(),
                        totalOdds = (data["totalOdds"] as? Number)?.toDouble() ?: 1.0,
                        deepLink = (data["deepLink"] as? String).orEmpty(),
                        createdAtMs = (data["createdAt"] as? Timestamp).toMillisOrZero()
                    )
                }.sortedByDescending { it.createdAtMs }
            }
            .catch { error ->
                if (isFsCancel(error)) throw error
                handleFirestoreError(error, OperationType.LIST, "users/$uid/converted_codes")
                emit(emptyList())
            }

    suspend fun recordConvertedCode(
        uid: String,
        fromBookie: String,
        toBookie: String,
        sourceCode: String,
        convertedCode: String,
        totalOdds: Double,
        deepLink: String
    ): Result<Unit> = try {
        val id = sanitizeId("${sourceCode}_${toBookie}_${System.currentTimeMillis() / 1000}")
        db.collection("users").document(uid).collection("converted_codes").document(id)
            .set(
                mapOf(
                    "userId" to uid,
                    "fromBookie" to fromBookie.take(40),
                    "toBookie" to toBookie.take(40),
                    "sourceCode" to sourceCode.take(32),
                    "convertedCode" to convertedCode.take(32),
                    "totalOdds" to totalOdds.coerceAtLeast(1.0),
                    "deepLink" to deepLink.take(300),
                    "createdAt" to FieldValue.serverTimestamp()
                )
            ).await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "users/$uid/converted_codes")
        Result.failure(e)
    }

    // --- HISTORY ---

    fun observeHistory(uid: String): Flow<List<SyncedHistoryItem>> =
        db.collection("users").document(uid).collection("history")
            .snapshots()
            .map { snap ->
                snap.documents.mapNotNull { d ->
                    val data = d.data ?: return@mapNotNull null
                    SyncedHistoryItem(
                        histId = d.id,
                        action = (data["action"] as? String).orEmpty().ifBlank { "view" },
                        code = (data["code"] as? String).orEmpty(),
                        bookmakerName = (data["bookmakerName"] as? String).orEmpty(),
                        title = (data["title"] as? String).orEmpty(),
                        totalOdds = (data["totalOdds"] as? Number)?.toDouble() ?: 0.0,
                        createdAtMs = (data["createdAt"] as? Timestamp).toMillisOrZero()
                    )
                }.sortedByDescending { it.createdAtMs }.take(50)
            }
            .catch { error ->
                if (isFsCancel(error)) throw error
                handleFirestoreError(error, OperationType.LIST, "users/$uid/history")
                emit(emptyList())
            }

    suspend fun recordHistory(
        uid: String,
        action: String,
        title: String,
        code: String = "",
        bookmakerName: String = "",
        totalOdds: Double = 0.0
    ): Result<Unit> = try {
        val validAction = if (action in listOf("view", "convert", "save_slip", "save_acca", "follow")) action else "view"
        val id = sanitizeId("${validAction}_${System.currentTimeMillis()}")
        db.collection("users").document(uid).collection("history").document(id)
            .set(
                mapOf(
                    "userId" to uid,
                    "action" to validAction,
                    "code" to code.take(32),
                    "bookmakerName" to bookmakerName.take(40),
                    "title" to title.take(140).ifBlank { "Activity" },
                    "totalOdds" to totalOdds.coerceAtLeast(0.0),
                    "createdAt" to FieldValue.serverTimestamp()
                )
            ).await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "users/$uid/history")
        Result.failure(e)
    }

    // --- DEVICES / ACTIVE SESSIONS (WhatsApp-style linked devices) ---

    suspend fun registerOrTouchDevice(
        uid: String,
        deviceId: String,
        deviceName: String = currentDeviceName(),
        platform: String = "android",
        appVersion: String = "1.0"
    ): Result<Unit> = try {
        val id = sanitizeId(deviceId)
        val ref = db.collection("users").document(uid).collection("devices").document(id)
        val payload = hashMapOf<String, Any>(
            "userId" to uid,
            "deviceId" to id,
            "deviceName" to deviceName.take(80).ifBlank { "Android Phone" },
            "platform" to if (platform in listOf("android", "web", "ios")) platform else "android",
            "appVersion" to appVersion.take(32),
            "revoked" to false,
            "lastActiveAt" to FieldValue.serverTimestamp()
        )
        val snap = ref.get().await()
        if (!snap.exists()) {
            payload["createdAt"] = FieldValue.serverTimestamp()
        }
        ref.set(payload, SetOptions.merge()).await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "users/$uid/devices")
        Result.failure(e)
    }

    fun observeDevices(uid: String): Flow<List<DeviceSession>> =
        db.collection("users").document(uid).collection("devices")
            .snapshots()
            .map { snap ->
                snap.documents.mapNotNull { d ->
                    val data = d.data ?: return@mapNotNull null
                    val revoked = (data["revoked"] as? Boolean) ?: false
                    if (revoked) return@mapNotNull null
                    DeviceSession(
                        deviceId = (data["deviceId"] as? String).orEmpty().ifBlank { d.id },
                        userId = (data["userId"] as? String).orEmpty(),
                        deviceName = (data["deviceName"] as? String).orEmpty().ifBlank { "GOLDENODDS Device" },
                        platform = (data["platform"] as? String).orEmpty().ifBlank { "android" },
                        appVersion = (data["appVersion"] as? String).orEmpty().ifBlank { "1.0" },
                        revoked = false,
                        createdAtMs = (data["createdAt"] as? Timestamp).toMillisOrZero(),
                        lastActiveAtMs = (data["lastActiveAt"] as? Timestamp).toMillisOrZero()
                    )
                }.sortedByDescending { it.lastActiveAtMs }
            }
            .catch { error ->
                if (isFsCancel(error)) throw error
                handleFirestoreError(error, OperationType.LIST, "users/$uid/devices")
                emit(emptyList())
            }

    fun observeCurrentDeviceRevoked(uid: String, deviceId: String): Flow<Boolean> {
        val id = sanitizeId(deviceId)
        return db.collection("users").document(uid).collection("devices").document(id)
            .snapshots()
            .map { doc ->
                doc.exists() && (doc.getBoolean("revoked") == true)
            }
            .catch { error ->
                if (isFsCancel(error)) throw error
                emit(false)
            }
    }

    suspend fun revokeDevice(uid: String, targetDeviceId: String): Result<Unit> = try {
        val id = sanitizeId(targetDeviceId)
        db.collection("users").document(uid).collection("devices").document(id)
            .update(
                mapOf(
                    "revoked" to true,
                    "lastActiveAt" to FieldValue.serverTimestamp()
                )
            ).await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.UPDATE, "users/$uid/devices/$targetDeviceId")
        Result.failure(e)
    }

    suspend fun revokeOtherDevices(uid: String, currentDeviceId: String): Result<Int> = try {
        val currentId = sanitizeId(currentDeviceId)
        val snap = db.collection("users").document(uid).collection("devices").get().await()
        var count = 0
        for (doc in snap.documents) {
            if (doc.id != currentId && doc.getBoolean("revoked") != true) {
                doc.reference.update(
                    mapOf(
                        "revoked" to true,
                        "lastActiveAt" to FieldValue.serverTimestamp()
                    )
                ).await()
                count++
            }
        }
        Result.success(count)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "users/$uid/devices")
        Result.failure(e)
    }

    suspend fun removeCurrentDevice(uid: String, deviceId: String) {
        try {
            val id = sanitizeId(deviceId)
            db.collection("users").document(uid).collection("devices").document(id).delete().await()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // Best-effort cleanup on logout
        }
    }
}

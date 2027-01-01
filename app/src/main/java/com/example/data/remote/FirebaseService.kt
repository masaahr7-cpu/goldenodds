package com.example.data.remote

import android.content.Context
import android.util.Log
import com.example.R
import com.example.data.local.CachedFixtureEntity
import com.example.data.local.CommentEntity
import com.example.data.local.NapPickEntity
import com.example.data.local.NotificationEntity
import com.example.data.local.OddsComparisonEntity
import com.example.data.local.ProfileEntity
import com.example.data.local.SlipEntity
import com.example.data.local.SlipLegEntity
import com.example.data.local.TipsterEntity
import com.example.data.model.AccaSelection
import com.example.data.model.ApiTestResult
import com.example.data.model.UserRole
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.PropertyName
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.snapshots
import androidx.annotation.Keep
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import org.json.JSONArray
import org.json.JSONObject

enum class OperationType(val value: String) {
    CREATE("create"),
    UPDATE("update"),
    DELETE("delete"),
    LIST("list"),
    GET("get"),
    WRITE("write")
}

fun handleFirestoreError(exception: Throwable, operationType: OperationType, path: String?): String {
    val causes = generateSequence(exception) { it.cause }
    val rootError = causes.firstOrNull { it is FirebaseFirestoreException }
        ?: causes.firstOrNull { it !is CancellationException }
        ?: exception

    val currentUser = try {
        Firebase.auth.currentUser
    } catch (_: Exception) {
        null
    }

    val providerInfoList = currentUser?.providerData?.map { provider ->
        JSONObject().apply {
            put("providerId", provider.providerId)
            put("email", provider.email)
        }
    } ?: emptyList()

    val authInfoJson = JSONObject().apply {
        put("userId", currentUser?.uid)
        put("email", currentUser?.email)
        put("emailVerified", currentUser?.isEmailVerified)
        put("tenantId", currentUser?.tenantId)
        put("providerInfo", JSONArray(providerInfoList))
    }

    val errorInfoJson = JSONObject().apply {
        put("error", rootError.message ?: rootError.toString())
        put("operationType", operationType.value)
        put("path", path)
        put("authInfo", authInfoJson)
    }

    val jsonString = errorInfoJson.toString()
    Log.e("FirestoreError", "Firestore Error: $jsonString")
    return jsonString
}

@Keep
@IgnoreExtraProperties
data class FsUserProfile(
    @DocumentId val id: String = "",
    val userId: String = "",
    val name: String = "",
    val email: String? = null,
    val phone: String? = null,
    val role: String = "user",
    val defaultBookie: String = "SportyBet TZ",
    val avatar: String = "GO",
    @get:PropertyName("is18") @PropertyName("is18") val is18: Boolean = true,
    val fcmToken: String? = null,
    val createdAt: Timestamp? = null,
    val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class FsTipster(
    @DocumentId val id: String = "",
    val name: String = "",
    val title: String = "Human Challenger",
    val roi: Double = 0.0,
    val hitRate: Long = 0L,
    val settled: Long = 0L,
    val won: Long = 0L,
    @get:PropertyName("isAi") @PropertyName("isAi") val isAi: Boolean = false,
    @get:PropertyName("isFounder") @PropertyName("isFounder") val isFounder: Boolean = false,
    val badge: String = "CHALLENGER",
    val weeklyProfit: Double = 0.0,
    val streak: String = "W",
    val napProfit: Double = 0.0,
    val napRecord: String = "0/0",
    val accaProfit: Double = 0.0,
    val accaRecord: String = "0/0",
    val followersCount: Long = 0L,
    val sparklineCsv: String = "0.0,0.0"
) {
    fun toEntity(): TipsterEntity = TipsterEntity(
        id = id,
        name = name,
        title = title,
        roi = roi,
        hitRate = hitRate.toInt(),
        settled = settled.toInt(),
        won = won.toInt(),
        isAi = isAi,
        isFounder = isFounder,
        badge = badge,
        weeklyProfit = weeklyProfit,
        streak = streak,
        napProfit = napProfit,
        napRecord = napRecord,
        accaProfit = accaProfit,
        accaRecord = accaRecord,
        followersCount = followersCount.toInt(),
        sparklineCsv = sparklineCsv
    )
}

@Keep
@IgnoreExtraProperties
data class FsSlip(
    @DocumentId val id: String = "",
    val userId: String = "",
    val tipsterId: String = "",
    val tipsterName: String = "",
    val tipsterRole: String = "Challenger Tipster",
    val title: String = "",
    val totalOdds: Double = 1.0,
    val status: String = "PENDING",
    @get:PropertyName("isSlipOfDay") @PropertyName("isSlipOfDay") val isSlipOfDay: Boolean = false,
    @get:PropertyName("isAi") @PropertyName("isAi") val isAi: Boolean = false,
    val approved: Boolean = true,
    val timeLabel: String = "TODAY",
    val bookingCodes: Map<String, String> = emptyMap(),
    val createdAt: Timestamp? = null,
    val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class FsFixture(
    @DocumentId val id: String = "",
    val home: String = "",
    val away: String = "",
    val homeShort: String = "",
    val awayShort: String = "",
    val homeLogo: String = "",
    val awayLogo: String = "",
    val league: String = "Football",
    val status: String = "UPCOMING",
    val minute: String = "",
    val homeScore: Long? = null,
    val awayScore: Long? = null,
    val kickoff: String = "Today",
    val possessionHome: Long = 50L,
    val possessionAway: Long = 50L,
    val shotsHome: Long = 0L,
    val shotsAway: Long = 0L,
    val sotHome: Long = 0L,
    val sotAway: Long = 0L,
    val passesHome: Long = 0L,
    val passesAway: Long = 0L,
    val probHome: Long = 45L,
    val probDraw: Long = 28L,
    val probAway: Long = 27L,
    val sourceApi: String = "GOLDENODDS Feed",
    val updatedAt: Timestamp? = null
) {
    fun toEntity(): CachedFixtureEntity = CachedFixtureEntity(
        fixtureId = id,
        home = home,
        away = away,
        homeShort = homeShort,
        awayShort = awayShort,
        homeLogo = homeLogo,
        awayLogo = awayLogo,
        league = league,
        status = status,
        minute = minute,
        homeScore = homeScore?.toInt(),
        awayScore = awayScore?.toInt(),
        kickoff = kickoff,
        possessionHome = possessionHome.toInt(),
        possessionAway = possessionAway.toInt(),
        shotsHome = shotsHome.toInt(),
        shotsAway = shotsAway.toInt(),
        sotHome = sotHome.toInt(),
        sotAway = sotAway.toInt(),
        passesHome = passesHome.toInt(),
        passesAway = passesAway.toInt(),
        probHome = probHome.toInt(),
        probDraw = probDraw.toInt(),
        probAway = probAway.toInt(),
        sourceApi = sourceApi,
        updatedAt = updatedAt?.toDate()?.time ?: System.currentTimeMillis()
    )
}

@Keep
@IgnoreExtraProperties
data class FsNotification(
    @DocumentId val id: String = "",
    val title: String = "",
    val body: String = "",
    val createdAt: Timestamp? = null
)

/**
 * Cloud Firestore backend client using the provisioned named Enterprise database ID.
 * Never falls back to the unprovisioned (default) database.
 */
class FirebaseService(private val context: Context) {

    val databaseId: String = context.applicationContext.getString(R.string.firestore_database_id)
    val db: FirebaseFirestore = FirebaseFirestore.getInstance(databaseId)
    val auth: FirebaseAuth = Firebase.auth

    companion object {
        const val PROJECT_ID = "com-aistudio-goldenodds-a18ed"
        val FOUNDER_ADMIN_EMAILS = setOf(
            "masaahr7@gmail.com",
            "ibrahimmkwela@gmail.com",
            "nelson@gmail.com"
        )
    }

    fun isCurrentUserAdmin(): Boolean {
        val user = auth.currentUser ?: return false
        return user.isEmailVerified && user.email?.lowercase() in FOUNDER_ADMIN_EMAILS
    }

    private fun requireUserId(): String =
        auth.currentUser?.uid
            ?: throw IllegalStateException("Please sign in to your GOLDENODDS account to continue.")

    private fun cleanMap(pairs: Map<String, Any?>): Map<String, Any> {
        @Suppress("UNCHECKED_CAST")
        return pairs.filterValues { it != null } as Map<String, Any>
    }

    private fun sanitizeId(raw: String): String =
        raw.replace(Regex("[^a-zA-Z0-9_\\-]"), "_").take(120).ifBlank { "doc_1" }

    // --- REALTIME OBSERVERS (onSnapshot via first-party snapshots() Flow) ---

    fun observeTipsters(): Flow<List<TipsterEntity>> =
        db.collection("tipsters")
            .snapshots()
            .map { snap ->
                snap.toObjects(FsTipster::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .map { it.toEntity() }
                    .sortedByDescending { it.roi }
            }
            .catch { error ->
                val fsError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>().firstOrNull()
                if (fsError == null && error is CancellationException) throw error
                handleFirestoreError(fsError ?: error, OperationType.LIST, "tipsters")
                emit(emptyList())
            }

    fun observeFixtures(): Flow<List<CachedFixtureEntity>> =
        db.collection("cached_fixtures")
            .snapshots()
            .map { snap ->
                snap.toObjects(FsFixture::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .map { it.toEntity() }
            }
            .catch { error ->
                val fsError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>().firstOrNull()
                if (fsError == null && error is CancellationException) throw error
                handleFirestoreError(fsError ?: error, OperationType.LIST, "cached_fixtures")
                emit(emptyList())
            }

    fun observeLiveFixtures(): Flow<List<CachedFixtureEntity>> =
        db.collection("cached_live")
            .snapshots()
            .map { snap ->
                snap.toObjects(FsFixture::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .map { it.toEntity() }
            }
            .catch { error ->
                val fsError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>().firstOrNull()
                if (fsError == null && error is CancellationException) throw error
                handleFirestoreError(fsError ?: error, OperationType.LIST, "cached_live")
                emit(emptyList())
            }

    fun observeNotifications(): Flow<List<FsNotification>> =
        db.collection("notifications")
            .snapshots()
            .map { snap ->
                snap.toObjects(FsNotification::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.createdAt?.toDate()?.time ?: 0L }
            }
            .catch { error ->
                val fsError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>().firstOrNull()
                if (fsError == null && error is CancellationException) throw error
                handleFirestoreError(fsError ?: error, OperationType.LIST, "notifications")
                emit(emptyList())
            }

    fun observeSlips(): Flow<List<FsSlip>> =
        db.collection("slips")
            .snapshots()
            .map { snap ->
                snap.toObjects(FsSlip::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.createdAt?.toDate()?.time ?: 0L }
            }
            .catch { error ->
                val fsError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>().firstOrNull()
                if (fsError == null && error is CancellationException) throw error
                handleFirestoreError(fsError ?: error, OperationType.LIST, "slips")
                emit(emptyList())
            }

    // --- USER PROFILE ---

    suspend fun fetchOrCreateUserProfile(
        uid: String,
        displayName: String,
        email: String?,
        phone: String?,
        defaultBookie: String
    ): Result<ProfileEntity> = try {
        val docRef = db.collection("users").document(sanitizeId(uid))
        val snap = docRef.get().await()
        val isFounderEmail = email?.lowercase() in FOUNDER_ADMIN_EMAILS &&
            auth.currentUser?.isEmailVerified == true

        if (snap.exists()) {
            val data = snap.data.orEmpty()
            val role = (data["role"] as? String)
                ?.takeIf { it.isNotBlank() }
                ?: if (isFounderEmail) UserRole.FOUNDER.key else UserRole.USER.key
            val name = (data["name"] as? String)?.ifBlank { displayName } ?: displayName
            val bookie = (data["defaultBookie"] as? String)?.ifBlank { defaultBookie } ?: defaultBookie
            val avatar = (data["avatar"] as? String)?.ifBlank { initials(name) } ?: initials(name)
            val resolvedEmail = (data["email"] as? String) ?: email.orEmpty()
            val resolvedPhone = (data["phone"] as? String) ?: phone.orEmpty()
            upsertPublicProfile(
                uid = sanitizeId(uid),
                username = name,
                email = resolvedEmail.ifBlank { null },
                phone = resolvedPhone.ifBlank { null },
                isNew = false
            )
            Result.success(
                ProfileEntity(
                    id = uid,
                    name = name,
                    email = resolvedEmail,
                    phone = resolvedPhone,
                    role = role,
                    avatar = avatar,
                    is18Confirmed = (data["is18"] as? Boolean) ?: true,
                    defaultBookmaker = bookie
                )
            )
        } else {
            val role = if (isFounderEmail) UserRole.FOUNDER.key else UserRole.CHALLENGER.key
            val cleanName = displayName.trim().ifBlank { "GOLDENODDS Member" }.take(80)
            val avatar = initials(cleanName)
            val payload = cleanMap(
                mapOf(
                    "userId" to uid,
                    "name" to cleanName,
                    "email" to email?.take(120),
                    "phone" to phone?.take(30),
                    "role" to role,
                    "defaultBookie" to defaultBookie.take(40),
                    "avatar" to avatar.take(4),
                    "is18" to true,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            docRef.set(payload).await()
            upsertPublicProfile(
                uid = sanitizeId(uid),
                username = cleanName,
                email = email,
                phone = phone,
                isNew = true
            )
            Result.success(
                ProfileEntity(
                    id = uid,
                    name = cleanName,
                    email = email.orEmpty(),
                    phone = phone.orEmpty(),
                    role = role,
                    avatar = avatar,
                    is18Confirmed = true,
                    defaultBookmaker = defaultBookie
                )
            )
        }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "users/$uid")
        Result.failure(e)
    }

    /**
     * Mirrors non-sensitive public profile fields into /profiles/{uid} so Android members
     * appear live in Web's Online Now & All Joined Members feed.
     */
    private suspend fun upsertPublicProfile(
        uid: String,
        username: String,
        email: String?,
        phone: String?,
        isNew: Boolean
    ) {
        try {
            val safeName = username.trim().let { if (it.length >= 2) it else "Player" }.take(40)
            val authMethod = when {
                !phone.isNullOrBlank() && email.isNullOrBlank() -> "phone"
                else -> "google"
            }
            val pub = mutableMapOf<String, Any>(
                "uid" to uid,
                "username" to safeName,
                "authMethod" to authMethod,
                "isOnline" to true,
                "lastSeen" to FieldValue.serverTimestamp(),
                "lastActive" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (!email.isNullOrBlank()) pub["email"] = email.take(120)
            if (!phone.isNullOrBlank()) pub["phone"] = phone.take(30)
            if (isNew) {
                pub["points"] = 0
                pub["wins"] = 0
                pub["slips"] = 0
                pub["createdAt"] = FieldValue.serverTimestamp()
            }
            db.collection("profiles").document(uid)
                .set(pub, SetOptions.merge())
                .await()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // Never block sign-in if public presence mirror fails temporarily
        }
    }

    suspend fun updateUserProfile(
        uid: String,
        name: String,
        defaultBookie: String? = null,
        role: String? = null
    ): Result<Unit> = try {
        val currentUid = requireUserId()
        check(currentUid == uid) { "Cannot update another user's profile." }
        val cleanName = name.trim().take(80)
        val updates = mutableMapOf<String, Any>(
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (cleanName.length >= 2) {
            updates["name"] = cleanName
            updates["avatar"] = initials(cleanName).take(4)
        }
        if (!defaultBookie.isNullOrBlank()) {
            updates["defaultBookie"] = defaultBookie.take(40)
        }
        if (role != null && (role in listOf("user", "challenger") || isCurrentUserAdmin())) {
            updates["role"] = role
        }
        db.collection("users").document(sanitizeId(uid)).update(updates).await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.UPDATE, "users/$uid")
        Result.failure(e)
    }

    suspend fun deleteUserProfile(uid: String): Result<Unit> = try {
        val currentUid = requireUserId()
        check(currentUid == uid) { "Cannot delete another user's profile." }
        db.collection("users").document(sanitizeId(uid)).delete().await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.DELETE, "users/$uid")
        Result.failure(e)
    }

    // --- SLIPS, LEGS & BOOKING CODES MAP ---

    suspend fun pushSlip(
        slip: SlipEntity,
        legs: List<SlipLegEntity>,
        bookingCodesMap: Map<String, String>
    ): Result<String> = try {
        val uid = requireUserId()
        val slipRef = db.collection("slips").document()
        val cleanCodes = bookingCodesMap
            .mapValues { it.value.trim() }
            .filterValues { it.isNotEmpty() }

        val ownerUid = if (isCurrentUserAdmin() && slip.isAi) "tipster_ai" else uid
        val payload = cleanMap(
            mapOf(
                "userId" to ownerUid,
                "tipsterId" to sanitizeId(slip.tipsterId),
                "tipsterName" to slip.tipsterName.take(80),
                "tipsterRole" to slip.tipsterRole.take(60),
                "title" to slip.title.take(120),
                "totalOdds" to slip.totalOdds.coerceAtLeast(1.0),
                "status" to slip.status,
                "isSlipOfDay" to (slip.isSlipOfDay && isCurrentUserAdmin()),
                "isAi" to (slip.isAi && isCurrentUserAdmin()),
                "approved" to slip.approved,
                "timeLabel" to slip.timeLabel.take(40),
                "bookingCodes" to cleanCodes,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        slipRef.set(payload).await()

        legs.forEachIndexed { idx, leg ->
            val legPayload = cleanMap(
                mapOf(
                    "userId" to ownerUid,
                    "fixtureId" to sanitizeId(leg.fixtureId.ifBlank { "${leg.home}_${leg.away}" }),
                    "home" to leg.home.take(80),
                    "away" to leg.away.take(80),
                    "league" to leg.league.take(80),
                    "market" to leg.market.take(60),
                    "selection" to leg.selection.take(60),
                    "odds" to leg.odds.coerceAtLeast(1.0),
                    "kickoff" to leg.kickoff.take(60),
                    "result" to leg.result
                )
            )
            slipRef.collection("slip_legs").document("leg_${idx + 1}").set(legPayload).await()
        }
        Result.success(slipRef.id)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.CREATE, "slips")
        Result.failure(e)
    }

    // --- MY ACCAS ---

    suspend fun saveMyAcca(
        userId: String,
        title: String,
        stakeTzs: Long,
        totalOdds: Double,
        potentialReturnTzs: Long,
        bookmaker: String,
        legs: List<AccaSelection>
    ): Result<String> = try {
        val uid = requireUserId()
        check(uid == userId) { "Signed-in user mismatch." }
        val docRef = db.collection("my_accas").document()
        val legMaps = legs.take(25).map {
            mapOf(
                "fixtureId" to it.fixtureId,
                "matchLabel" to it.matchLabel,
                "league" to it.league,
                "market" to it.market,
                "selection" to it.selection,
                "odds" to it.odds,
                "kickoff" to it.kickoff
            )
        }
        val payload = cleanMap(
            mapOf(
                "userId" to uid,
                "title" to title.trim().ifBlank { "${legs.size}-Fold My Acca" }.take(100),
                "stakeTzs" to stakeTzs.coerceAtLeast(0L),
                "totalOdds" to totalOdds.coerceAtLeast(1.0),
                "potentialReturnTzs" to potentialReturnTzs.coerceAtLeast(0L),
                "bookmaker" to bookmaker.take(40),
                "legs" to legMaps,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        docRef.set(payload).await()
        Result.success(docRef.id)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.CREATE, "my_accas")
        Result.failure(e)
    }

    // --- INTERACTIONS: COMMENTS, LIKES, FOLLOWS ---

    suspend fun addComment(slipId: String, authorName: String, body: String): Result<Unit> = try {
        val uid = requireUserId()
        val cleanBody = body.trim().take(500)
        require(cleanBody.isNotEmpty()) { "Comment cannot be empty." }
        val docRef = db.collection("comments").document()
        val payload = cleanMap(
            mapOf(
                "slipId" to sanitizeId(slipId),
                "userId" to uid,
                "authorName" to authorName.trim().ifBlank { "Member" }.take(80),
                "body" to cleanBody,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        docRef.set(payload).await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.CREATE, "comments")
        Result.failure(e)
    }

    suspend fun setLike(slipId: String, liked: Boolean): Result<Unit> = try {
        val uid = requireUserId()
        val docId = sanitizeId("${slipId}_$uid")
        val docRef = db.collection("likes").document(docId)
        if (liked) {
            docRef.set(
                cleanMap(
                    mapOf(
                        "slipId" to sanitizeId(slipId),
                        "userId" to uid,
                        "createdAt" to FieldValue.serverTimestamp()
                    )
                )
            ).await()
        } else {
            docRef.delete().await()
        }
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "likes")
        Result.failure(e)
    }

    suspend fun setFollow(tipsterId: String, following: Boolean): Result<Unit> = try {
        val uid = requireUserId()
        val docId = sanitizeId("${tipsterId}_$uid")
        val docRef = db.collection("follows").document(docId)
        if (following) {
            docRef.set(
                cleanMap(
                    mapOf(
                        "tipsterId" to sanitizeId(tipsterId),
                        "userId" to uid,
                        "createdAt" to FieldValue.serverTimestamp()
                    )
                )
            ).await()
        } else {
            docRef.delete().await()
        }
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "follows")
        Result.failure(e)
    }

    // --- BOOKIE CLICK ANALYTICS ---

    suspend fun trackBookieClick(slipId: String, bookmakerName: String): Result<Unit> = try {
        val uid = auth.currentUser?.uid ?: "guest"
        val docRef = db.collection("bookie_clicks").document()
        docRef.set(
            cleanMap(
                mapOf(
                    "userId" to uid,
                    "slipId" to sanitizeId(slipId.ifBlank { "my_acca" }),
                    "bookie" to bookmakerName.take(40),
                    "createdAt" to FieldValue.serverTimestamp()
                )
            )
        ).await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.CREATE, "bookie_clicks")
        Result.failure(e)
    }

    // --- ADMIN SYNC: FIXTURES, NOTIFICATIONS & SEEDING ---

    suspend fun pushNotification(title: String, body: String): Result<Unit> = try {
        requireUserId()
        if (!isCurrentUserAdmin()) {
            return Result.failure(SecurityException("Only founder/admin can broadcast notifications."))
        }
        val docRef = db.collection("notifications").document()
        docRef.set(
            cleanMap(
                mapOf(
                    "title" to title.trim().take(120),
                    "body" to body.trim().take(500),
                    "createdAt" to FieldValue.serverTimestamp()
                )
            )
        ).await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.CREATE, "notifications")
        Result.failure(e)
    }

    suspend fun syncFixturesToFirestore(fixtures: List<CachedFixtureEntity>): Result<Int> = try {
        requireUserId()
        if (!isCurrentUserAdmin()) {
            return Result.failure(SecurityException("Only admin can write cached fixtures to Firestore."))
        }
        val batch = db.batch()
        fixtures.take(40).forEach { fx ->
            val id = sanitizeId(fx.fixtureId)
            val map = cleanMap(
                mapOf(
                    "home" to fx.home.take(80),
                    "away" to fx.away.take(80),
                    "homeShort" to fx.homeShort.take(10),
                    "awayShort" to fx.awayShort.take(10),
                    "homeLogo" to fx.homeLogo.take(400),
                    "awayLogo" to fx.awayLogo.take(400),
                    "league" to fx.league.take(80),
                    "status" to fx.status.take(24),
                    "minute" to fx.minute.take(20),
                    "homeScore" to fx.homeScore,
                    "awayScore" to fx.awayScore,
                    "kickoff" to fx.kickoff.take(60),
                    "possessionHome" to fx.possessionHome,
                    "possessionAway" to fx.possessionAway,
                    "shotsHome" to fx.shotsHome,
                    "shotsAway" to fx.shotsAway,
                    "sotHome" to fx.sotHome,
                    "sotAway" to fx.sotAway,
                    "passesHome" to fx.passesHome,
                    "passesAway" to fx.passesAway,
                    "probHome" to fx.probHome,
                    "probDraw" to fx.probDraw,
                    "probAway" to fx.probAway,
                    "sourceApi" to fx.sourceApi.take(60),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(db.collection("cached_fixtures").document(id), map, SetOptions.merge())
            if (fx.status == "LIVE" || fx.status == "HT") {
                batch.set(db.collection("cached_live").document(id), map, SetOptions.merge())
            }
        }
        batch.commit().await()
        Result.success(fixtures.size)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "cached_fixtures")
        Result.failure(e)
    }

    /**
     * Seeds Magazi (+24.8%), Nelly (+21.4%), GOLDENODDS AI (+18.2%), Challengers,
     * Slip of the Day, NAP picks, Odds Comparison, and Fixtures to Firestore when run by Admin.
     */
    suspend fun seedFirestore(
        tipsters: List<TipsterEntity>,
        napPicks: List<NapPickEntity>,
        oddsComparisons: List<OddsComparisonEntity>,
        fixtures: List<CachedFixtureEntity>,
        notifications: List<NotificationEntity>
    ): Result<String> = try {
        requireUserId()
        if (!isCurrentUserAdmin()) {
            return Result.failure(SecurityException("Sign in with the founder Google account to seed Firestore."))
        }
        val batch = db.batch()
        tipsters.forEach { t ->
            batch.set(
                db.collection("tipsters").document(sanitizeId(t.id)),
                cleanMap(
                    mapOf(
                        "name" to t.name,
                        "title" to t.title,
                        "roi" to t.roi,
                        "hitRate" to t.hitRate.toLong(),
                        "settled" to t.settled.toLong(),
                        "won" to t.won.toLong(),
                        "isAi" to t.isAi,
                        "isFounder" to t.isFounder,
                        "badge" to t.badge,
                        "weeklyProfit" to t.weeklyProfit,
                        "streak" to t.streak,
                        "napProfit" to t.napProfit,
                        "napRecord" to t.napRecord,
                        "accaProfit" to t.accaProfit,
                        "accaRecord" to t.accaRecord,
                        "followersCount" to t.followersCount.toLong(),
                        "sparklineCsv" to t.sparklineCsv,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ),
                SetOptions.merge()
            )
        }
        napPicks.forEach { n ->
            batch.set(
                db.collection("nap_picks").document(sanitizeId(n.id)),
                cleanMap(
                    mapOf(
                        "tipsterId" to n.tipsterId,
                        "tipsterName" to n.tipsterName,
                        "label" to n.label,
                        "fixtureId" to n.fixtureId,
                        "home" to n.home,
                        "away" to n.away,
                        "league" to n.league,
                        "market" to n.market,
                        "selection" to n.selection,
                        "odds" to n.odds,
                        "confidenceNote" to n.confidenceNote,
                        "kickoff" to n.kickoff,
                        "isAi" to n.isAi,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ),
                SetOptions.merge()
            )
        }
        oddsComparisons.forEach { o ->
            val id = sanitizeId("${o.fixtureId}_${o.bookmaker}")
            batch.set(
                db.collection("odds_comparison").document(id),
                cleanMap(
                    mapOf(
                        "fixtureId" to o.fixtureId,
                        "bookmaker" to o.bookmaker,
                        "oddsHome" to o.homeOdds,
                        "oddsDraw" to o.drawOdds,
                        "oddsAway" to o.awayOdds,
                        "oddsOver25" to o.over25Odds,
                        "oddsUnder25" to o.under25Odds,
                        "oddsBttsYes" to o.bttsYesOdds,
                        "oddsBttsNo" to o.bttsNoOdds
                    )
                ),
                SetOptions.merge()
            )
        }
        notifications.take(5).forEachIndexed { idx, notif ->
            batch.set(
                db.collection("notifications").document("seed_notif_${idx + 1}"),
                cleanMap(
                    mapOf(
                        "title" to notif.title.take(120),
                        "body" to notif.body.take(500),
                        "createdAt" to FieldValue.serverTimestamp()
                    )
                ),
                SetOptions.merge()
            )
        }
        batch.commit().await()

        // Seed Slip of the Day document + slip_legs subcollection
        val sotdRef = db.collection("slips").document("seed_slip_of_day")
        sotdRef.set(
            cleanMap(
                mapOf(
                    "userId" to "tipster_magazi",
                    "tipsterId" to "tipster_magazi",
                    "tipsterName" to "Coach Magazi Tipster",
                    "tipsterRole" to "Founding Tipster",
                    "title" to "GOLDENODDS Slip of the Day",
                    "totalOdds" to (1.65 * 2.10 * 1.85),
                    "status" to "PENDING",
                    "isSlipOfDay" to true,
                    "isAi" to false,
                    "approved" to true,
                    "timeLabel" to "TODAY",
                    "bookingCodes" to mapOf(
                        "sportybet_code" to "SB-GOLD1",
                        "onexbet_code" to "1X-GOLD1",
                        "melbet_code" to "MB-GOLD1",
                        "betwinner_code" to "BW-GOLD1",
                        "msport_code" to "MS-GOLD1",
                        "betway_code" to "BT-GOLD1"
                    ),
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ),
            SetOptions.merge()
        ).await()

        syncFixturesToFirestore(fixtures)
        Result.success("Seeded ${tipsters.size} tipsters, Slip of the Day, ${napPicks.size} NAPs, and ${fixtures.size} fixtures.")
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "seed")
        Result.failure(e)
    }

    suspend fun testConnection(): ApiTestResult = try {
        val snap = db.collection("tipsters").limit(1).get().await()
        ApiTestResult(
            service = "Cloud Firestore",
            ok = true,
            message = "Connected ($PROJECT_ID · ${snap.size()} sample docs)"
        )
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.GET, "tipsters")
        ApiTestResult(
            service = "Cloud Firestore",
            ok = false,
            message = e.message ?: "Firestore connection error"
        )
    }

    suspend fun getIdToken(): String? = try {
        auth.currentUser?.getIdToken(false)?.await()?.token
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        null
    }

    // --- PASTE SLIP & CONVERT FIRESTORE CACHE (WHITE-LABEL) ---

    suspend fun getCachedPastedSlip(cacheKey: String): com.example.data.model.PastedSlipData? = try {
        val snap = db.collection("pasted_slips").document(sanitizeId(cacheKey)).get().await()
        if (!snap.exists()) return null
        val data = snap.data.orEmpty()
        @Suppress("UNCHECKED_CAST")
        val rawLegs = data["legs"] as? List<Map<String, Any?>> ?: emptyList()
        val legs = rawLegs.mapIndexed { idx, map ->
            val json = JSONObject()
            map.forEach { (k, v) -> if (v != null) json.put(k, v) }
            com.example.data.model.PastedSlipLeg.fromJson(json, idx + 1)
        }
        val bookmakerKey = (data["bookmakerKey"] as? String).orEmpty().ifBlank { "sportybet" }
        val bookmakerName = (data["bookmakerName"] as? String).orEmpty().ifBlank { "SportyBet TZ" }
        val code = (data["code"] as? String).orEmpty()
        val totalOdds = (data["totalOdds"] as? Number)?.toDouble()
            ?: legs.fold(1.0) { acc, l -> acc * l.odds }
        com.example.data.model.PastedSlipData(
            cacheKey = (data["cacheKey"] as? String).orEmpty().ifBlank { cacheKey },
            bookmakerName = bookmakerName,
            bookmakerKey = bookmakerKey,
            country = (data["country"] as? String).orEmpty().ifBlank { "tz" },
            code = code,
            legs = legs,
            totalOdds = totalOdds,
            startsLabelEat = (data["startsLabelEat"] as? String).orEmpty(),
            fetchedAtMs = (data["updatedAt"] as? Timestamp)?.toDate()?.time ?: System.currentTimeMillis(),
            fromCache = true,
            viewCount = (data["viewCount"] as? Number)?.toInt() ?: 1
        )
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.GET, "pasted_slips/$cacheKey")
        null
    }

    suspend fun cachePastedSlipIfAdmin(slip: com.example.data.model.PastedSlipData): Result<Unit> = try {
        if (!isCurrentUserAdmin()) return Result.success(Unit)
        val legMaps = slip.legs.take(40).map { l ->
            cleanMap(
                mapOf(
                    "index" to l.index,
                    "matchTitle" to l.matchTitle,
                    "homeTeam" to l.homeTeam,
                    "awayTeam" to l.awayTeam,
                    "league" to l.league,
                    "market" to l.market,
                    "pick" to l.pick,
                    "odds" to l.odds,
                    "sport" to l.sport,
                    "kickoffIso" to l.kickoffIso,
                    "kickoffEat" to l.kickoffEat,
                    "status" to l.status.name,
                    "liveScore" to l.liveScore.orEmpty(),
                    "liveMinute" to l.liveMinute.orEmpty(),
                    "matchId" to l.matchId
                )
            )
        }
        val payload = cleanMap(
            mapOf(
                "cacheKey" to sanitizeId(slip.cacheKey),
                "bookmakerName" to slip.bookmakerName.take(40),
                "bookmakerKey" to slip.bookmakerKey.take(24),
                "country" to slip.country.take(8),
                "code" to slip.code.take(32),
                "totalOdds" to slip.computedTotalOdds.coerceAtLeast(1.0),
                "startsLabelEat" to slip.startsLabelEat.take(60),
                "legs" to legMaps,
                "viewCount" to slip.viewCount.coerceAtLeast(1),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        db.collection("pasted_slips").document(sanitizeId(slip.cacheKey)).set(payload, SetOptions.merge()).await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "pasted_slips/${slip.cacheKey}")
        Result.failure(e)
    }

    suspend fun getCachedSlipConversion(cacheKey: String): com.example.data.model.SlipConversionResult? = try {
        val snap = db.collection("slip_conversions").document(sanitizeId(cacheKey)).get().await()
        if (!snap.exists()) return null
        val data = snap.data.orEmpty()
        val convertedCode = (data["convertedCode"] as? String)?.takeIf { it.isNotBlank() } ?: return null
        val fromKey = (data["fromBookmaker"] as? String).orEmpty()
        val toKey = (data["toBookmaker"] as? String).orEmpty()
        val toBookie = com.example.data.model.BOOKIES.firstOrNull {
            it.shortLabel.equals(toKey, ignoreCase = true) || it.name.equals(toKey, ignoreCase = true)
        }
        val fromBookie = com.example.data.model.BOOKIES.firstOrNull {
            it.shortLabel.equals(fromKey, ignoreCase = true) || it.name.equals(fromKey, ignoreCase = true)
        }
        @Suppress("UNCHECKED_CAST")
        val failed = (data["failedLegs"] as? List<String>) ?: emptyList()
        com.example.data.model.SlipConversionResult(
            cacheKey = cacheKey,
            fromBookieName = fromBookie?.name ?: fromKey,
            toBookieName = toBookie?.name ?: toKey,
            sourceCode = (data["sourceCode"] as? String).orEmpty(),
            convertedCode = convertedCode,
            deepLink = (data["deepLink"] as? String)?.takeIf { it.isNotBlank() } ?: toBookie?.buildDeepLink(convertedCode),
            totalOdds = (data["totalOdds"] as? Number)?.toDouble() ?: 1.0,
            failedLegs = failed,
            fromCache = true,
            success = true,
            message = "Slip ready for ${toBookie?.shortLabel ?: toKey}!"
        )
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.GET, "slip_conversions/$cacheKey")
        null
    }

    suspend fun trackSlipAnalytic(action: String, bookie: String, code: String): Result<Unit> = try {
        val uid = auth.currentUser?.uid ?: "guest"
        val docRef = db.collection("slip_analytics").document()
        docRef.set(
            cleanMap(
                mapOf(
                    "userId" to uid,
                    "action" to action,
                    "bookie" to bookie.take(40),
                    "code" to code.trim().uppercase().take(32).ifBlank { "NA" },
                    "createdAt" to FieldValue.serverTimestamp()
                )
            )
        ).await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.CREATE, "slip_analytics")
        Result.failure(e)
    }

    suspend fun saveUserPastedSlip(slip: com.example.data.model.PastedSlipData): Result<Unit> = try {
        val uid = requireUserId()
        val docId = sanitizeId("${uid}_${slip.cacheKey}")
        val legMaps = slip.legs.take(40).map { l ->
            cleanMap(
                mapOf(
                    "index" to l.index,
                    "matchTitle" to l.matchTitle,
                    "homeTeam" to l.homeTeam,
                    "awayTeam" to l.awayTeam,
                    "league" to l.league,
                    "market" to l.market,
                    "pick" to l.pick,
                    "odds" to l.odds,
                    "sport" to l.sport,
                    "kickoffEat" to l.kickoffEat,
                    "status" to l.status.name
                )
            )
        }
        db.collection("saved_slips").document(docId).set(
            cleanMap(
                mapOf(
                    "userId" to uid,
                    "cacheKey" to sanitizeId(slip.cacheKey),
                    "bookmakerName" to slip.bookmakerName.take(40),
                    "bookmakerKey" to slip.bookmakerKey.take(24),
                    "country" to slip.country.take(8),
                    "code" to slip.code.take(32),
                    "totalOdds" to slip.computedTotalOdds.coerceAtLeast(1.0),
                    "startsLabelEat" to slip.startsLabelEat.take(60),
                    "legs" to legMaps,
                    "createdAt" to FieldValue.serverTimestamp()
                )
            )
        ).await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "saved_slips")
        Result.failure(e)
    }

    suspend fun removeSavedPastedSlip(cacheKey: String): Result<Unit> = try {
        val uid = requireUserId()
        val docId = sanitizeId("${uid}_$cacheKey")
        db.collection("saved_slips").document(docId).delete().await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.DELETE, "saved_slips")
        Result.failure(e)
    }

    suspend fun setFollowPastedSlip(cacheKey: String, code: String, follow: Boolean): Result<Unit> = try {
        val uid = requireUserId()
        val docId = sanitizeId("${uid}_$cacheKey")
        val ref = db.collection("followed_slips").document(docId)
        if (follow) {
            ref.set(
                cleanMap(
                    mapOf(
                        "userId" to uid,
                        "cacheKey" to sanitizeId(cacheKey),
                        "code" to code.take(32),
                        "createdAt" to FieldValue.serverTimestamp()
                    )
                )
            ).await()
        } else {
            ref.delete().await()
        }
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "followed_slips")
        Result.failure(e)
    }

    suspend fun fetchTrendingPastedSlips(limitCount: Long = 8): List<com.example.data.model.TrendingPastedSlip> = try {
        val snap = db.collection("pasted_slips").limit(25).get().await()
        snap.documents.mapNotNull { doc ->
            val data = doc.data ?: return@mapNotNull null
            val code = (data["code"] as? String)?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
            @Suppress("UNCHECKED_CAST")
            val legs = data["legs"] as? List<Any> ?: emptyList()
            com.example.data.model.TrendingPastedSlip(
                cacheKey = doc.id,
                bookmakerName = (data["bookmakerName"] as? String).orEmpty().ifBlank { "SportyBet TZ" },
                bookmakerKey = (data["bookmakerKey"] as? String).orEmpty().ifBlank { "sportybet" },
                code = code,
                totalOdds = (data["totalOdds"] as? Number)?.toDouble() ?: 1.0,
                legsCount = legs.size,
                views = (data["viewCount"] as? Number)?.toInt() ?: 1,
                conversions = (data["conversionCount"] as? Number)?.toInt() ?: 0
            )
        }.sortedByDescending { it.views }.take(limitCount.toInt())
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.LIST, "pasted_slips")
        emptyList()
    }

    suspend fun fetchAdminSystemMetrics(): com.example.data.model.SlipSystemMetrics = try {
        if (!isCurrentUserAdmin()) {
            return com.example.data.model.SlipSystemMetrics(online = false, checkedAtMs = System.currentTimeMillis())
        }
        val dateKey = com.example.data.model.todayEatDateKey()
        val metricSnap = db.collection("system_metrics").document(dateKey).get().await()
        val mData = metricSnap.data.orEmpty()
        val clicksSnap = db.collection("bookie_clicks").limit(200).get().await()
        val clicksByBookie = mutableMapOf<String, Int>()
        clicksSnap.documents.forEach { d ->
            val b = (d.getString("bookie")).orEmpty()
            if (b.isNotBlank()) clicksByBookie[b] = (clicksByBookie[b] ?: 0) + 1
        }
        val trending = fetchTrendingPastedSlips(10)
        com.example.data.model.SlipSystemMetrics(
            online = (mData["online"] as? Boolean) ?: false,
            creditsRemaining = (mData["creditsRemaining"] as? Number)?.toInt(),
            viewsToday = (mData["viewsToday"] as? Number)?.toInt() ?: 0,
            conversionsToday = (mData["conversionsToday"] as? Number)?.toInt() ?: 0,
            clicksByBookie = clicksByBookie,
            trendingSlips = trending,
            checkedAtMs = System.currentTimeMillis()
        )
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.GET, "system_metrics")
        com.example.data.model.SlipSystemMetrics(online = false, checkedAtMs = System.currentTimeMillis())
    }

    private fun initials(name: String): String {
        val parts = name.trim().split(" ").filter { it.isNotBlank() }
        return when {
            parts.size >= 2 -> (parts[0].take(1) + parts[1].take(1)).uppercase()
            parts.size == 1 -> parts[0].take(2).uppercase()
            else -> "GO"
        }
    }
}

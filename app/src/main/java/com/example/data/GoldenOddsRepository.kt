package com.example.data

import com.example.data.local.BookingCodeEntity
import com.example.data.local.CachedFixtureEntity
import com.example.data.local.CommentEntity
import com.example.data.local.FollowEntity
import com.example.data.local.GoldenOddsDao
import com.example.data.local.GoldenOddsSeeder
import com.example.data.local.LikeEntity
import com.example.data.local.MyAccaEntity
import com.example.data.local.MyAccaLegEntity
import com.example.data.local.NapPickEntity
import com.example.data.local.NotificationEntity
import com.example.data.local.OddsComparisonEntity
import com.example.data.local.PreferencesManager
import com.example.data.local.ProfileEntity
import com.example.data.local.SlipEntity
import com.example.data.local.SlipLegEntity
import com.example.data.local.TipsterEntity
import com.example.data.model.AccaSelection
import com.example.data.model.ApiTestResult
import com.example.data.model.BOOKIES
import com.example.data.model.BookmakerInfo
import com.example.data.model.ComposeLegDraft
import com.example.data.model.LiveDateOption
import com.example.data.model.LiveMatch
import com.example.data.model.SavedAccaWithLegs
import com.example.data.model.ServiceConfig
import com.example.data.model.SlipWithDetails
import com.example.data.model.UserRole
import com.example.data.model.espnDateParam
import com.example.data.remote.AccountSyncService
import com.example.data.remote.FirebaseService
import com.example.data.remote.FootballApiService
import com.example.data.remote.SlipApiService
import com.example.data.remote.SlipBookResult
import com.example.data.remote.SlipConvertResult
import com.google.firebase.auth.FirebaseUser
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.security.MessageDigest
import java.util.Locale
import java.util.UUID
import kotlin.math.roundToInt

@OptIn(ExperimentalCoroutinesApi::class)
class GoldenOddsRepository(
    private val dao: GoldenOddsDao,
    private val prefs: PreferencesManager,
    private val api: FootballApiService,
    val firebase: FirebaseService,
    private val slipApi: SlipApiService
) {
    val syncService: AccountSyncService = AccountSyncService(firebase)

    private val fixturesCacheTtlMs = 6L * 60L * 60L * 1000L // 6 hours
    private val liveCacheTtlMs = 60L * 1000L // 60 seconds

    val configFlow: Flow<ServiceConfig> = prefs.configFlow

    val currentProfileFlow: Flow<ProfileEntity?> = prefs.currentUserIdFlow.flatMapLatest { userId ->
        if (userId.isNullOrBlank()) flowOf(null) else dao.observeProfile(userId)
    }

    val defaultBookmakerFlow: Flow<String> = combine(
        currentProfileFlow,
        prefs.defaultBookmakerFlow
    ) { profile, prefBookie ->
        profile?.defaultBookmaker?.takeIf { it.isNotBlank() } ?: prefBookie
    }

    val myAccaSelectionsFlow: Flow<List<AccaSelection>> = prefs.myAccaSelectionsFlow
    val myAccaStakeFlow: Flow<Long> = prefs.myAccaStakeFlow

    val tipstersFlow: Flow<List<TipsterEntity>> = dao.observeTipsters()
    val foundingTipstersFlow: Flow<List<TipsterEntity>> = dao.observeFoundingTipsters()
    val hotTipstersFlow: Flow<List<TipsterEntity>> = dao.observeHotTipsters()
    val napPicksFlow: Flow<List<NapPickEntity>> = dao.observeNapPicks()
    val oddsComparisonsFlow: Flow<List<OddsComparisonEntity>> = dao.observeAllOddsComparisons()
    val fixturesFlow: Flow<List<CachedFixtureEntity>> = dao.observeFixtures()
    val notificationsFlow: Flow<List<NotificationEntity>> = dao.observeNotifications()
    val unreadNotificationsCountFlow: Flow<Int> = dao.observeUnreadNotificationCount()

    val followedTipsterIdsFlow: Flow<Set<String>> = prefs.currentUserIdFlow.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(emptySet())
        else dao.observeFollowedTipsterIds(uid).combine(flowOf(Unit)) { list, _ -> list.toSet() }
    }

    val savedAccasFlow: Flow<List<SavedAccaWithLegs>> = prefs.currentUserIdFlow.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) {
            flowOf(emptyList())
        } else {
            combine(
                dao.observeMyAccas(uid),
                dao.observeAllMyAccaLegs()
            ) { accas, allLegs ->
                val legsByAcca = allLegs.groupBy { it.accaId }
                accas.map { a ->
                    SavedAccaWithLegs(
                        id = a.id,
                        title = a.title,
                        stakeTzs = a.stakeTzs,
                        totalOdds = a.totalOdds,
                        potentialReturnTzs = a.potentialReturnTzs,
                        bookmaker = a.bookmaker,
                        createdAt = a.createdAt,
                        legs = legsByAcca[a.id].orEmpty()
                    )
                }
            }
        }
    }

    fun observeSlipsWithDetails(): Flow<List<SlipWithDetails>> = combine(
        combine(
            dao.observeAllSlips(),
            dao.observeAllLegs(),
            dao.observeAllBookingCodes()
        ) { slips, legs, codes -> Triple(slips, legs, codes) },
        combine(
            dao.observeAllComments(),
            dao.observeAllLikes(),
            prefs.currentUserIdFlow
        ) { comments, likes, uid -> Triple(comments, likes, uid) }
    ) { (slips, legs, codes), (comments, likes, uid) ->
        buildSlipDetails(slips, legs, codes, comments, likes, uid)
    }

    private fun buildSlipDetails(
        slips: List<SlipEntity>,
        legs: List<SlipLegEntity>,
        codes: List<BookingCodeEntity>,
        comments: List<CommentEntity>,
        likes: List<LikeEntity>,
        currentUserId: String?
    ): List<SlipWithDetails> {
        val legsBySlip = legs.groupBy { it.slipId }
        val codesBySlip = codes.groupBy { it.slipId }
        val commentsBySlip = comments.groupBy { it.slipId }
        val likesBySlip = likes.groupBy { it.slipId }

        return slips.map { slip ->
            val slipLikes = likesBySlip[slip.id].orEmpty()
            SlipWithDetails(
                slip = slip,
                legs = legsBySlip[slip.id].orEmpty(),
                bookingCodes = codesBySlip[slip.id].orEmpty(),
                commentCount = commentsBySlip[slip.id]?.size ?: 0,
                likeCount = slipLikes.size,
                isLikedByMe = currentUserId != null && slipLikes.any { it.userId == currentUserId }
            )
        }
    }

    fun observeComments(slipId: Long): Flow<List<CommentEntity>> = dao.observeCommentsForSlip(slipId)

    suspend fun ensureSeeded() {
        GoldenOddsSeeder.seedIfEmpty(dao)
    }

    suspend fun setDefaultBookmaker(bookmaker: String) {
        prefs.setDefaultBookmaker(bookmaker)
        val uid = prefs.currentUserIdFlow.first()
        if (!uid.isNullOrBlank()) {
            dao.updateProfileDefaultBookie(uid, bookmaker)
            if (firebase.auth.currentUser?.uid == uid) {
                firebase.updateUserProfile(uid, name = "", defaultBookie = bookmaker)
                val legs = prefs.myAccaSelectionsFlow.first()
                val stake = prefs.myAccaStakeFlow.first()
                syncService.pushActiveAcca(uid, legs, stake, bookmaker)
            }
        }
    }

    suspend fun saveMyAccaSelections(selections: List<AccaSelection>, pushRemote: Boolean = true) {
        prefs.saveMyAccaSelections(selections)
        if (pushRemote) {
            val uid = firebase.auth.currentUser?.uid
            if (!uid.isNullOrBlank()) {
                val stake = prefs.myAccaStakeFlow.first()
                val bookie = defaultBookmakerFlow.first()
                syncService.pushActiveAcca(uid, selections, stake, bookie)
            }
        }
    }

    suspend fun setMyAccaStake(stakeTzs: Long, pushRemote: Boolean = true) {
        prefs.setMyAccaStake(stakeTzs)
        if (pushRemote) {
            val uid = firebase.auth.currentUser?.uid
            if (!uid.isNullOrBlank()) {
                val legs = prefs.myAccaSelectionsFlow.first()
                val bookie = defaultBookmakerFlow.first()
                syncService.pushActiveAcca(uid, legs, stakeTzs, bookie)
            }
        }
    }

    suspend fun applyRemoteActiveAcca(state: com.example.data.model.ActiveAccaState) {
        prefs.saveMyAccaSelections(state.legs)
        prefs.setMyAccaStake(state.stakeTzs.toLong())
        if (state.bookmaker.isNotBlank()) {
            prefs.setDefaultBookmaker(state.bookmaker)
        }
    }

    suspend fun applyRemoteProfile(profile: ProfileEntity) {
        dao.upsertProfile(profile)
        if (profile.defaultBookmaker.isNotBlank()) {
            prefs.setDefaultBookmaker(profile.defaultBookmaker)
        }
    }

    suspend fun saveAccaForUser(
        user: ProfileEntity,
        title: String,
        stakeTzs: Long,
        bookmaker: String,
        legs: List<AccaSelection>
    ): Long {
        val totalOdds = legs.fold(1.0) { acc, l -> acc * l.odds }
        val potentialReturn = Math.round(stakeTzs * totalOdds)
        val accaTitle = title.trim().ifBlank { "${legs.size}-Fold My Acca" }
        val accaId = dao.insertMyAcca(
            MyAccaEntity(
                userId = user.id,
                title = accaTitle,
                stakeTzs = stakeTzs,
                totalOdds = totalOdds,
                potentialReturnTzs = potentialReturn,
                bookmaker = bookmaker
            )
        )
        dao.insertMyAccaLegs(
            legs.map {
                MyAccaLegEntity(
                    accaId = accaId,
                    fixtureId = it.fixtureId,
                    matchLabel = it.matchLabel,
                    league = it.league,
                    market = it.market,
                    selection = it.selection,
                    odds = it.odds,
                    kickoff = it.kickoff
                )
            }
        )
        if (firebase.auth.currentUser?.uid == user.id) {
            firebase.saveMyAcca(
                userId = user.id,
                title = accaTitle,
                stakeTzs = stakeTzs,
                totalOdds = totalOdds,
                potentialReturnTzs = potentialReturn,
                bookmaker = bookmaker,
                legs = legs
            )
            syncService.recordHistory(
                uid = user.id,
                action = "save_acca",
                title = accaTitle,
                bookmakerName = bookmaker,
                totalOdds = totalOdds
            )
        }
        return accaId
    }

    suspend fun deleteSavedAcca(accaId: Long) {
        dao.deleteMyAcca(accaId)
    }

    suspend fun upsertNapPick(nap: NapPickEntity) {
        dao.upsertNapPick(nap)
    }

    suspend fun upsertOddsComparison(entry: OddsComparisonEntity) {
        dao.upsertOddsComparisons(listOf(entry))
    }

    data class LiveFetchOutcome(
        val matches: List<LiveMatch>,
        val isOffline: Boolean,
        val lastUpdatedMs: Long,
        val showedTomorrowFallback: Boolean,
        val effectiveDateLabel: String,
        val leaguesSucceeded: Int
    )

    suspend fun getCachedLiveMatches(dateOption: LiveDateOption): Pair<List<LiveMatch>, Long>? {
        val exact = prefs.getLiveCache(dateOption.dateParam())
        if (exact != null) {
            return LiveMatch.decodeList(exact.first) to exact.second
        }
        return null
    }

    suspend fun fetchLiveScoreboardForDate(
        dateOption: LiveDateOption,
        allowTomorrowFallback: Boolean = true
    ): LiveFetchOutcome {
        val targetDate = dateOption.dateParam()
        val sync = api.fetchEspnDateScoreboard(targetDate)

        if (!sync.allFailed) {
            // If Today succeeded across ESPN but returned zero matches, auto-fetch Tomorrow
            if (dateOption == LiveDateOption.TODAY && allowTomorrowFallback && sync.matches.isEmpty()) {
                val tomorrowParam = espnDateParam(1)
                val tomorrowSync = api.fetchEspnDateScoreboard(tomorrowParam)
                if (!tomorrowSync.allFailed) {
                    prefs.saveLiveCache(
                        dateParam = tomorrowParam,
                        encodedMatchesJson = LiveMatch.encodeList(tomorrowSync.matches),
                        updatedAtMs = tomorrowSync.fetchedAtMs
                    )
                    if (tomorrowSync.fixtures.isNotEmpty()) {
                        dao.upsertFixtures(tomorrowSync.fixtures)
                    }
                    if (tomorrowSync.oddsRows.isNotEmpty()) {
                        dao.upsertOddsComparisons(tomorrowSync.oddsRows)
                    }
                    prefs.markLiveSynced(
                        tomorrowSync.fetchedAtMs,
                        online = true,
                        source = "ESPN Live (Tomorrow)"
                    )
                    return LiveFetchOutcome(
                        matches = tomorrowSync.matches,
                        isOffline = false,
                        lastUpdatedMs = tomorrowSync.fetchedAtMs,
                        showedTomorrowFallback = true,
                        effectiveDateLabel = "Tomorrow",
                        leaguesSucceeded = tomorrowSync.leaguesSucceeded
                    )
                }
            }

            // Persist real ESPN response (even if empty list for a valid date)
            prefs.saveLiveCache(
                dateParam = targetDate,
                encodedMatchesJson = LiveMatch.encodeList(sync.matches),
                updatedAtMs = sync.fetchedAtMs
            )
            if (sync.fixtures.isNotEmpty()) {
                dao.upsertFixtures(sync.fixtures)
                if (firebase.isCurrentUserAdmin()) {
                    firebase.syncFixturesToFirestore(sync.fixtures)
                }
            }
            if (sync.oddsRows.isNotEmpty()) {
                dao.upsertOddsComparisons(sync.oddsRows)
            }
            val label = "ESPN Live (${sync.leaguesSucceeded}/${sync.totalLeagues} leagues)"
            prefs.markLiveSynced(sync.fetchedAtMs, online = true, source = label)

            return LiveFetchOutcome(
                matches = sync.matches,
                isOffline = false,
                lastUpdatedMs = sync.fetchedAtMs,
                showedTomorrowFallback = false,
                effectiveDateLabel = dateOption.label,
                leaguesSucceeded = sync.leaguesSucceeded
            )
        }

        // Offline / fetch failure: restore cached real ESPN response (never mockup!)
        val cachedForDate = prefs.getLiveCache(targetDate)
            ?: prefs.getLastSuccessfulLiveCache()
        val cachedMatches = cachedForDate?.let { LiveMatch.decodeList(it.first) }.orEmpty()
        val cachedTs = cachedForDate?.second ?: 0L
        prefs.markLiveSynced(cachedTs, online = false, source = "Offline")
        return LiveFetchOutcome(
            matches = cachedMatches,
            isOffline = true,
            lastUpdatedMs = cachedTs,
            showedTomorrowFallback = false,
            effectiveDateLabel = dateOption.label,
            leaguesSucceeded = 0
        )
    }

    suspend fun refreshFixturesIfNeeded(force: Boolean = false, preferLive: Boolean = false): Int {
        val config = prefs.getConfig()
        val now = System.currentTimeMillis()
        val ttl = if (preferLive) 30_000L else fixturesCacheTtlMs
        val last = if (preferLive) config.lastLiveSyncMs else config.lastFixturesSyncMs

        if (!force && (now - last) < ttl) {
            return 0
        }

        val outcome = fetchLiveScoreboardForDate(LiveDateOption.TODAY, allowTomorrowFallback = true)
        return if (!outcome.isOffline) outcome.matches.size else 0
    }

    suspend fun syncCurrentFixturesToFirestore(): Result<Int> {
        val current = dao.observeFixtures().first()
        return firebase.syncFixturesToFirestore(current)
    }

    suspend fun seedFirestoreFromLocal(): Result<String> {
        ensureSeeded()
        val tipsters = dao.observeTipsters().first()
        val naps = dao.observeNapPicks().first()
        val odds = dao.observeAllOddsComparisons().first()
        val fixtures = dao.observeFixtures().first()
        val notifs = dao.observeNotifications().first()
        return firebase.seedFirestore(tipsters, naps, odds, fixtures, notifs)
    }

    suspend fun applyRemoteTipsters(tipsters: List<TipsterEntity>) {
        if (tipsters.isNotEmpty()) dao.upsertTipsters(tipsters)
    }

    suspend fun applyRemoteFixtures(fixtures: List<CachedFixtureEntity>) {
        if (fixtures.isNotEmpty()) dao.upsertFixtures(fixtures)
    }

    suspend fun publishSlip(
        author: ProfileEntity,
        title: String,
        draftLegs: List<ComposeLegDraft>,
        bookingCodesMap: Map<String, String>,
        isSlipOfDay: Boolean = false,
        asAiBot: Boolean = false,
        autoApprove: Boolean = true
    ): Long {
        val validLegs = draftLegs.filter { it.home.isNotBlank() && it.away.isNotBlank() }
        val totalOdds = validLegs.fold(1.0) { acc, leg -> acc * leg.oddsValue }
        val effectiveTitle = title.trim().ifBlank {
            if (isSlipOfDay) "GOLDENODDS Slip of the Day" else "My Football Slip"
        }

        if (isSlipOfDay) {
            dao.clearSlipOfDayFlags()
        }

        val tipsterId = when {
            asAiBot -> "tipster_ai"
            author.role == UserRole.FOUNDER.key || author.role == UserRole.ADMIN.key -> "tipster_magazi"
            else -> author.id
        }
        val tipsterName = if (asAiBot) "GOLDENODDS AI Tipster" else author.name
        val tipsterRole = when {
            asAiBot -> "Statistical Model (Read-Only)"
            author.role == UserRole.FOUNDER.key -> "Founding Tipster"
            author.role == UserRole.ADMIN.key -> "Founder Tipster"
            else -> "Challenger Tipster"
        }

        val slipEntity = SlipEntity(
            userId = if (asAiBot) "tipster_ai" else author.id,
            tipsterId = tipsterId,
            tipsterName = tipsterName,
            tipsterRole = tipsterRole,
            title = effectiveTitle,
            totalOdds = totalOdds,
            status = "PENDING",
            isSlipOfDay = isSlipOfDay,
            isAi = asAiBot,
            approved = autoApprove || isSlipOfDay || asAiBot || author.role in listOf("founder", "admin"),
            timeLabel = if (isSlipOfDay) "TODAY" else "Just now",
            createdAt = System.currentTimeMillis()
        )
        val slipId = dao.insertSlip(slipEntity)

        val legEntities = validLegs.map {
            SlipLegEntity(
                slipId = slipId,
                fixtureId = it.fixtureId,
                home = it.home.trim(),
                away = it.away.trim(),
                league = it.league.trim().ifBlank { "Football" },
                market = it.market.trim().ifBlank { "Match Result" },
                selection = it.selection.trim().ifBlank { it.market.trim() },
                odds = it.oddsValue,
                kickoff = it.kickoff.ifBlank { "Today" }
            )
        }
        dao.insertLegs(legEntities)

        // Strictly store ONLY the booking codes explicitly entered by tipster/admin!
        val codes = BOOKIES.mapNotNull { b ->
            val userCode = bookingCodesMap[b.name]?.trim().orEmpty()
            if (userCode.isNotEmpty()) {
                BookingCodeEntity(slipId = slipId, bookmaker = b.name, code = userCode)
            } else null
        }
        if (codes.isNotEmpty()) {
            dao.insertBookingCodes(codes)
        }

        // Ensure Challenger appears in tipsters leaderboard
        if (!asAiBot && dao.getTipsterById(tipsterId) == null) {
            dao.upsertTipster(
                TipsterEntity(
                    id = tipsterId,
                    name = tipsterName,
                    title = "Human Challenger",
                    roi = 0.0,
                    hitRate = 0,
                    settled = 0,
                    won = 0,
                    isAi = false,
                    isFounder = false,
                    badge = "CHALLENGER",
                    weeklyProfit = 0.0,
                    streak = "W",
                    followersCount = 1,
                    sparklineCsv = "0.0,0.0"
                )
            )
        }

        if (firebase.auth.currentUser != null) {
            firebase.pushSlip(slipEntity.copy(id = slipId), legEntities, bookingCodesMap)
        }

        return slipId
    }

    suspend fun toggleLike(slipId: Long, userId: String) {
        val liked = dao.hasUserLiked(slipId, userId) == 0
        if (liked) {
            dao.insertLike(LikeEntity(slipId = slipId, userId = userId))
        } else {
            dao.deleteLike(slipId, userId)
        }
        if (firebase.auth.currentUser?.uid == userId) {
            firebase.setLike(slipId.toString(), liked)
        }
    }

    suspend fun addComment(slipId: Long, user: ProfileEntity, body: String) {
        val clean = body.trim()
        if (clean.isEmpty()) return
        dao.insertComment(
            CommentEntity(
                slipId = slipId,
                userId = user.id,
                authorName = user.name,
                body = clean
            )
        )
        if (firebase.auth.currentUser?.uid == user.id) {
            firebase.addComment(slipId.toString(), user.name, clean)
        }
    }

    suspend fun toggleFollow(tipsterId: String, userId: String) {
        val following = dao.isFollowing(tipsterId, userId) == 0
        if (following) {
            dao.insertFollow(FollowEntity(tipsterId = tipsterId, userId = userId))
            dao.adjustTipsterFollowers(tipsterId, 1)
        } else {
            dao.deleteFollow(tipsterId, userId)
            dao.adjustTipsterFollowers(tipsterId, -1)
        }
        if (firebase.auth.currentUser?.uid == userId) {
            firebase.setFollow(tipsterId, following)
        }
    }

    suspend fun setSlipStatusAndRecalculate(slipId: Long, newStatus: String) {
        val slip = dao.getSlipById(slipId) ?: return
        val oldStatus = slip.status
        if (oldStatus == newStatus) return
        dao.updateSlipStatus(slipId, newStatus)

        val tipster = dao.getTipsterById(slip.tipsterId) ?: return
        var settled = tipster.settled
        var won = tipster.won
        var weeklyProfit = tipster.weeklyProfit
        var accaProfit = tipster.accaProfit
        val profitUnit = (slip.totalOdds - 1.0).coerceAtLeast(0.1)
        var approxProfit = (tipster.roi / 100.0) * tipster.settled.coerceAtLeast(1)

        if (oldStatus == "WON") {
            settled = (settled - 1).coerceAtLeast(0)
            won = (won - 1).coerceAtLeast(0)
            approxProfit -= profitUnit
            weeklyProfit -= profitUnit
            if (slip.totalOdds >= 2.0) accaProfit -= profitUnit
        } else if (oldStatus == "LOST") {
            settled = (settled - 1).coerceAtLeast(0)
            approxProfit += 1.0
            weeklyProfit += 1.0
            if (slip.totalOdds >= 2.0) accaProfit += 1.0
        }

        if (newStatus == "WON") {
            settled += 1
            won += 1
            approxProfit += profitUnit
            weeklyProfit += profitUnit
            if (slip.totalOdds >= 2.0) accaProfit += profitUnit
        } else if (newStatus == "LOST") {
            settled += 1
            approxProfit -= 1.0
            weeklyProfit -= 1.0
            if (slip.totalOdds >= 2.0) accaProfit -= 1.0
        }

        val hitRate = if (settled > 0) ((won.toDouble() / settled.toDouble()) * 100.0).roundToInt() else 0
        val roi = if (settled > 0) ((approxProfit / settled.toDouble()) * 1000.0).roundToInt() / 10.0 else 0.0

        val updatedStreak = when (newStatus) {
            "WON" -> (tipster.streak.split("-").takeLast(4) + "W").joinToString("-")
            "LOST" -> (tipster.streak.split("-").takeLast(4) + "L").joinToString("-")
            else -> tipster.streak
        }

        dao.upsertTipster(
            tipster.copy(
                settled = settled,
                won = won,
                hitRate = hitRate,
                roi = roi,
                weeklyProfit = (weeklyProfit * 10.0).roundToInt() / 10.0,
                accaProfit = (accaProfit * 10.0).roundToInt() / 10.0,
                streak = updatedStreak
            )
        )
    }

    suspend fun setSlipApproved(slipId: Long, approved: Boolean) {
        dao.setSlipApproved(slipId, approved)
    }

    suspend fun setAsSlipOfDay(slipId: Long) {
        dao.clearSlipOfDayFlags()
        dao.markAsSlipOfDay(slipId)
    }

    suspend fun updateBookingCode(slipId: Long, bookmaker: String, newCode: String) {
        val clean = newCode.trim()
        dao.deleteBookingCode(slipId, bookmaker)
        if (clean.isNotEmpty()) {
            dao.insertBookingCodes(listOf(BookingCodeEntity(slipId = slipId, bookmaker = bookmaker, code = clean)))
        }
    }

    suspend fun sendNotification(title: String, body: String) {
        if (title.isBlank() || body.isBlank()) return
        dao.insertNotification(
            NotificationEntity(title = title.trim(), body = body.trim(), isRead = false)
        )
        if (firebase.isCurrentUserAdmin()) {
            firebase.pushNotification(title.trim(), body.trim())
        }
    }

    suspend fun markAllNotificationsRead() {
        dao.markAllNotificationsRead()
    }

    private fun sha256Hex(input: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
        return bytes.joinToString("") { "%02x".format(it) }
    }

    private fun formatLocalDisplayName(raw: String): String {
        val clean = raw.trim()
        if (clean.isEmpty()) return "Member"
        return if (clean == clean.lowercase(Locale.US)) {
            clean.replaceFirstChar { it.titlecase(Locale.US) }
        } else {
            clean
        }
    }

    suspend fun localCreateAccount(rawUsername: String, password: String): Result<ProfileEntity> {
        val clean = rawUsername.trim()
        val key = clean.lowercase(Locale.US)
        if (key.length < 2) {
            return Result.failure(IllegalArgumentException("Enter a username (at least 2 characters)."))
        }
        if (password.length < 4) {
            return Result.failure(IllegalArgumentException("Enter a password (at least 4 characters)."))
        }
        val usersJson = runCatching {
            val raw = prefs.getLocalUsersJson()
            if (raw.isBlank()) JSONObject() else JSONObject(raw)
        }.getOrElse { JSONObject() }

        if (usersJson.has(key)) {
            return Result.failure(IllegalArgumentException("Username taken"))
        }

        val displayName = formatLocalDisplayName(clean)
        val hash = sha256Hex(password)
        usersJson.put(
            key,
            JSONObject().apply {
                put("username", displayName)
                put("passwordHash", hash)
                put("createdAt", System.currentTimeMillis())
            }
        )
        prefs.saveLocalUsersJson(usersJson.toString())

        val defaultBookie = prefs.defaultBookmakerFlow.first()
        val profile = ProfileEntity(
            id = key,
            name = displayName,
            email = "",
            phone = "",
            role = UserRole.USER.key,
            avatar = initials(displayName),
            is18Confirmed = true,
            defaultBookmaker = defaultBookie,
            passwordHash = hash
        )
        dao.upsertProfile(profile)
        prefs.saveLocalSession(key, displayName)
        return Result.success(profile)
    }

    suspend fun saveProfilePhoto(username: String, photoBase64: String): Result<Unit> {
        val key = com.example.data.remote.GlobalLeaderboardService.safeDocId(username)
        prefs.saveProfilePhotoLocal(key, photoBase64)
        return com.example.data.remote.GlobalLeaderboardService.uploadProfilePhoto(username, photoBase64)
    }

    suspend fun loadProfilePhoto(username: String): String {
        val key = com.example.data.remote.GlobalLeaderboardService.safeDocId(username)
        val local = prefs.getProfilePhotoLocal(key)
        if (local.isNotBlank()) return local
        val remote = com.example.data.remote.GlobalLeaderboardService.fetchProfilePhoto(username)
        if (remote.isNotBlank()) prefs.saveProfilePhotoLocal(key, remote)
        return remote
    }

    suspend fun loadLocalLeaderboard(): List<com.example.data.remote.GlobalLeaderboardEntry> {
        val raw = prefs.getLocalLeaderboardJson()
        if (raw.isBlank()) return emptyList()
        return runCatching {
            val arr = org.json.JSONArray(raw)
            val list = mutableListOf<com.example.data.remote.GlobalLeaderboardEntry>()
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val u = o.optString("username", "").trim()
                if (u.length < 2 || com.example.data.remote.GlobalLeaderboardService.isDemoName(u)) continue
                list.add(
                    com.example.data.remote.GlobalLeaderboardEntry(
                        id = o.optString("id", com.example.data.remote.GlobalLeaderboardService.safeDocId(u)),
                        username = u,
                        photoBase64 = o.optString("photoBase64", ""),
                        points = o.optInt("points", 0),
                        wins = o.optInt("wins", 0),
                        slips = o.optInt("slips", 0),
                        lastActive = o.optString("lastActive", "")
                    )
                )
            }
            com.example.data.remote.GlobalLeaderboardService.sortTop20(list)
        }.getOrDefault(emptyList())
    }

    private suspend fun saveLocalLeaderboard(list: List<com.example.data.remote.GlobalLeaderboardEntry>) {
        val sorted = com.example.data.remote.GlobalLeaderboardService.sortTop20(list)
        val arr = org.json.JSONArray()
        sorted.forEach { e ->
            arr.put(
                JSONObject().apply {
                    put("id", e.id)
                    put("username", e.username)
                    put("photoBase64", e.photoBase64)
                    put("points", e.points)
                    put("wins", e.wins)
                    put("slips", e.slips)
                    put("lastActive", e.lastActive)
                }
            )
        }
        prefs.saveLocalLeaderboardJson(arr.toString())
    }

    suspend fun fetchGlobalLeaderboard(): Pair<List<com.example.data.remote.GlobalLeaderboardEntry>, Boolean> {
        val remoteRes = com.example.data.remote.GlobalLeaderboardService.fetchTop20()
        return if (remoteRes.isSuccess) {
            val top20 = remoteRes.getOrDefault(emptyList())
            saveLocalLeaderboard(top20)
            top20 to true
        } else {
            loadLocalLeaderboard() to false
        }
    }

    suspend fun recordLeaderboardActivity(
        username: String,
        addPoints: Int,
        addWins: Int,
        addSlips: Int
    ): Pair<List<com.example.data.remote.GlobalLeaderboardEntry>, Boolean> {
        val docId = com.example.data.remote.GlobalLeaderboardService.safeDocId(username)
        val photo = loadProfilePhoto(username)
        // Update local cache immediately
        val current = loadLocalLeaderboard()
        val prev = current.firstOrNull { it.id == docId }
        val updatedEntry = com.example.data.remote.GlobalLeaderboardEntry(
            id = docId,
            username = username.trim().take(30),
            photoBase64 = photo.ifBlank { prev?.photoBase64.orEmpty() },
            points = ((prev?.points ?: 0) + addPoints).coerceAtMost(10_000_000),
            wins = ((prev?.wins ?: 0) + addWins).coerceAtMost(100_000),
            slips = ((prev?.slips ?: 0) + addSlips).coerceAtMost(100_000),
            lastActive = System.currentTimeMillis().toString()
        )
        val merged = com.example.data.remote.GlobalLeaderboardService.sortTop20(
            listOf(updatedEntry) + current.filterNot { it.id == docId }
        )
        saveLocalLeaderboard(merged)

        val remoteRes = com.example.data.remote.GlobalLeaderboardService.upsertLeaderboard(
            username = username,
            addPoints = addPoints,
            addWins = addWins,
            addSlips = addSlips,
            photoBase64 = photo
        )
        return if (remoteRes.isSuccess) {
            fetchGlobalLeaderboard()
        } else {
            merged to false
        }
    }

    suspend fun localLogin(rawUsername: String, password: String): Result<ProfileEntity> {
        val clean = rawUsername.trim()
        val key = clean.lowercase(Locale.US)
        if (key.isEmpty() || password.isEmpty()) {
            return Result.failure(IllegalArgumentException("Wrong username or password"))
        }
        val usersJson = runCatching {
            val raw = prefs.getLocalUsersJson()
            if (raw.isBlank()) JSONObject() else JSONObject(raw)
        }.getOrElse { JSONObject() }

        val record = usersJson.optJSONObject(key)
            ?: return Result.failure(IllegalArgumentException("Wrong username or password"))
        val savedHash = record.optString("passwordHash", "")
        if (savedHash.isBlank() || sha256Hex(password) != savedHash) {
            return Result.failure(IllegalArgumentException("Wrong username or password"))
        }

        val displayName = record.optString("username", formatLocalDisplayName(clean))
            .ifBlank { formatLocalDisplayName(clean) }
        val defaultBookie = prefs.defaultBookmakerFlow.first()
        val existing = dao.getProfileById(key)
        val profile = existing ?: ProfileEntity(
            id = key,
            name = displayName,
            email = "",
            phone = "",
            role = UserRole.USER.key,
            avatar = initials(displayName),
            is18Confirmed = true,
            defaultBookmaker = defaultBookie,
            passwordHash = savedHash
        )
        dao.upsertProfile(profile)
        prefs.saveLocalSession(key, displayName)
        return Result.success(profile)
    }

    suspend fun syncGoogleUserProfile(user: FirebaseUser): Result<ProfileEntity> {
        val currentDefaultBookie = prefs.defaultBookmakerFlow.first()
        val displayName = user.displayName?.takeIf { it.isNotBlank() }
            ?: user.email?.substringBefore("@")
            ?: "GOLDENODDS Member"
        return firebase.fetchOrCreateUserProfile(
            uid = user.uid,
            displayName = displayName,
            email = user.email,
            phone = user.phoneNumber,
            defaultBookie = currentDefaultBookie
        ).onSuccess { profile ->
            dao.upsertProfile(profile)
            prefs.setCurrentUserId(profile.id)
            prefs.setDefaultBookmaker(profile.defaultBookmaker)
        }
    }

    suspend fun updateProfile(profile: ProfileEntity, newName: String, toggleChallenger: Boolean, enableAdmin: Boolean) {
        val cleanName = newName.trim().ifBlank { profile.name }
        val nextRole = when {
            enableAdmin && firebase.isCurrentUserAdmin() -> UserRole.ADMIN.key
            profile.role == UserRole.FOUNDER.key || profile.role == UserRole.ADMIN.key -> profile.role
            toggleChallenger -> UserRole.CHALLENGER.key
            else -> UserRole.USER.key
        }
        dao.upsertProfile(
            profile.copy(
                name = cleanName,
                avatar = initials(cleanName),
                role = nextRole
            )
        )
        if (firebase.auth.currentUser?.uid == profile.id) {
            firebase.updateUserProfile(profile.id, name = cleanName, role = nextRole)
        }
    }

    suspend fun getOrCreateDeviceId(): String = prefs.getOrCreateDeviceId()

    suspend fun setPendingEmailLinkEmail(email: String?) = prefs.setPendingEmailLinkEmail(email)

    suspend fun getPendingEmailLinkEmail(): String? = prefs.getPendingEmailLinkEmail()

    suspend fun clearPendingEmailLinkEmail() = prefs.clearPendingEmailLinkEmail()

    suspend fun registerCurrentDevice(uid: String) {
        val deviceId = prefs.getOrCreateDeviceId()
        syncService.registerOrTouchDevice(uid = uid, deviceId = deviceId)
    }

    suspend fun logout() {
        prefs.clearLocalSession()
    }

    suspend fun deleteAccount(userId: String) {
        if (firebase.auth.currentUser?.uid == userId) {
            firebase.deleteUserProfile(userId)
        }
        dao.deleteLikesByUser(userId)
        dao.deleteCommentsByUser(userId)
        dao.deleteFollowsByUser(userId)
        dao.deleteMyAccasByUser(userId)
        dao.deleteProfile(userId)
        prefs.setCurrentUserId(null)
    }

    suspend fun upsertManualFixture(fixture: CachedFixtureEntity): Result<Unit> {
        dao.upsertFixtures(listOf(fixture))
        return if (firebase.isCurrentUserAdmin()) {
            firebase.syncFixturesToFirestore(listOf(fixture)).map { }
        } else {
            Result.success(Unit)
        }
    }

    val savedPastedSlipsFlow: Flow<List<com.example.data.model.PastedSlipData>> = prefs.savedPastedSlipsFlow
    val followedPastedSlipsFlow: Flow<Set<String>> = prefs.followedPastedSlipsFlow
    val guestSlipViewsRemainingFlow: Flow<Int> = prefs.guestSlipViewsRemainingFlow

    suspend fun consumeGuestSlipView(): Boolean = prefs.consumeGuestSlipView()

    suspend fun viewPastedSlip(
        bookmaker: BookmakerInfo,
        code: String,
        country: String = "tz",
        originalUrl: String = "",
        forceRefresh: Boolean = false
    ): com.example.data.remote.SlipViewResponse {
        val cleanCode = code.trim().uppercase()
        val cacheKey = com.example.data.model.PastedSlipData.buildCacheKey(bookmaker.shortLabel, cleanCode)

        // Track analytics append-only (non-blocking best-effort)
        runCatching { firebase.trackSlipAnalytic("view", bookmaker.name, cleanCode) }

        // 0. Instant local cache for SportyBet (key: sportybet_5AP5QE)
        val isSportyBet = bookmaker.shortLabel.equals("SportyBet", ignoreCase = true)
        if (!forceRefresh && isSportyBet) {
            val localCached = prefs.getCachedSportyBetSlipLocal(cleanCode)
            if (localCached != null) {
                return com.example.data.remote.SlipViewResponse(slip = localCached, errorMessage = null)
            }
        }

        // Check Firestore cache first so other users opening same code spend 0 credits
        if (!forceRefresh) {
            val cached = firebase.getCachedPastedSlip(cacheKey)
            if (cached != null) {
                if (isSportyBet) runCatching { prefs.saveCachedSportyBetSlipLocal(cleanCode, cached) }
                return com.example.data.remote.SlipViewResponse(slip = cached, errorMessage = null)
            }
        }

        val token = firebase.getIdToken()
        val response = slipApi.viewSlip(
            bookmaker = bookmaker,
            code = cleanCode,
            country = country,
            originalUrl = originalUrl,
            idToken = token
        )
        if (response.slip != null) {
            if (isSportyBet) runCatching { prefs.saveCachedSportyBetSlipLocal(cleanCode, response.slip) }
            runCatching { firebase.cachePastedSlipIfAdmin(response.slip) }
            firebase.auth.currentUser?.uid?.let { uid ->
                runCatching {
                    syncService.recordHistory(
                        uid = uid,
                        action = "view",
                        title = "${bookmaker.name} · $cleanCode",
                        code = cleanCode,
                        bookmakerName = bookmaker.name,
                        totalOdds = response.slip.totalOdds
                    )
                }
            }
        }
        return response
    }

    suspend fun convertPastedSlip(
        sourceBookmaker: BookmakerInfo,
        targetBookmaker: BookmakerInfo,
        sourceCode: String,
        country: String = "tz"
    ): com.example.data.model.SlipConversionResult {
        val cleanCode = sourceCode.trim().uppercase()
        val convCacheKey = "${sourceBookmaker.shortLabel.lowercase()}_${cleanCode}_${targetBookmaker.shortLabel.lowercase()}"
        runCatching { firebase.trackSlipAnalytic("convert", targetBookmaker.name, cleanCode) }

        // Check Firestore conversion cache first (0 credits)
        val cached = firebase.getCachedSlipConversion(convCacheKey)
        val result = if (cached != null) cached else {
            val token = firebase.getIdToken()
            slipApi.convertSlip(
                sourceBookmaker = sourceBookmaker,
                targetBookmaker = targetBookmaker,
                sourceCode = cleanCode,
                country = country,
                idToken = token
            )
        }
        val converted = result.convertedCode
        if (result.success && !converted.isNullOrBlank()) {
            firebase.auth.currentUser?.uid?.let { uid ->
                runCatching {
                    syncService.recordConvertedCode(
                        uid = uid,
                        fromBookie = sourceBookmaker.name,
                        toBookie = targetBookmaker.name,
                        sourceCode = cleanCode,
                        convertedCode = converted,
                        totalOdds = result.totalOdds,
                        deepLink = result.deepLink.orEmpty()
                    )
                    syncService.recordHistory(
                        uid = uid,
                        action = "convert",
                        title = "${sourceBookmaker.name} → ${targetBookmaker.name} · $converted",
                        code = converted,
                        bookmakerName = targetBookmaker.name,
                        totalOdds = result.totalOdds
                    )
                }
            }
        }
        return result
    }

    suspend fun savePastedSlip(slip: com.example.data.model.PastedSlipData) {
        prefs.savePastedSlipLocal(slip)
        firebase.auth.currentUser?.uid?.let { uid ->
            firebase.saveUserPastedSlip(slip)
            syncService.recordHistory(
                uid = uid,
                action = "save_slip",
                title = "${slip.bookmakerName} · ${slip.code}",
                code = slip.code,
                bookmakerName = slip.bookmakerName,
                totalOdds = slip.totalOdds
            )
        }
    }

    suspend fun removeSavedPastedSlip(cacheKey: String) {
        prefs.removeSavedPastedSlipLocal(cacheKey)
        if (firebase.auth.currentUser != null) {
            firebase.removeSavedPastedSlip(cacheKey)
        }
    }

    suspend fun toggleFollowPastedSlip(cacheKey: String, code: String): Boolean {
        val nowFollowing = prefs.toggleFollowPastedSlipLocal(cacheKey)
        firebase.auth.currentUser?.uid?.let { uid ->
            firebase.setFollowPastedSlip(cacheKey, code, nowFollowing)
            if (nowFollowing) {
                syncService.recordHistory(
                    uid = uid,
                    action = "follow",
                    title = "Followed slip · $code",
                    code = code
                )
            }
        }
        return nowFollowing
    }

    suspend fun fetchTrendingPastedSlips(): List<com.example.data.model.TrendingPastedSlip> =
        firebase.fetchTrendingPastedSlips(8)

    suspend fun fetchAdminSystemMetrics(): com.example.data.model.SlipSystemMetrics {
        val firestoreMetrics = firebase.fetchAdminSystemMetrics()
        val token = firebase.getIdToken()
        val proxyMetrics = slipApi.fetchAdminSystemStatus(token)
        return if (proxyMetrics != null) {
            firestoreMetrics.copy(
                online = proxyMetrics.online,
                creditsRemaining = proxyMetrics.creditsRemaining ?: firestoreMetrics.creditsRemaining,
                viewsToday = maxOf(proxyMetrics.viewsToday, firestoreMetrics.viewsToday),
                conversionsToday = maxOf(proxyMetrics.conversionsToday, firestoreMetrics.conversionsToday),
                checkedAtMs = proxyMetrics.checkedAtMs
            )
        } else firestoreMetrics
    }

    suspend fun bookAccaWithSlipApi(
        bookmaker: BookmakerInfo,
        selections: List<AccaSelection>
    ): SlipBookResult {
        val token = firebase.getIdToken()
        return slipApi.bookSelectionsOnBookie(bookmaker, selections, token)
    }

    suspend fun convertCodeToAllBookies(
        sourceBookmaker: BookmakerInfo,
        sourceCode: String
    ): SlipConvertResult {
        val token = firebase.getIdToken()
        return slipApi.convertCodeToAllBookies(sourceBookmaker, sourceCode, token)
    }

    suspend fun trackBookieClick(slipId: String, bookmakerName: String) {
        firebase.trackBookieClick(slipId, bookmakerName)
    }

    suspend fun testAllConnections(): List<ApiTestResult> {
        return buildList {
            add(firebase.testConnection())
            add(api.testEspnScoreboard())
        }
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

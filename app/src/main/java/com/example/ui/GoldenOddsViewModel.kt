package com.example.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.example.data.GoldenOddsRepository
import com.example.data.local.CachedFixtureEntity
import com.example.data.local.CommentEntity
import com.example.data.local.NapPickEntity
import com.example.data.local.NotificationEntity
import com.example.data.local.OddsComparisonEntity
import com.example.data.local.ProfileEntity
import com.example.data.local.TipsterEntity
import android.net.Uri
import com.example.data.model.AccaSelection
import com.example.data.model.ApiTestResult
import com.example.data.model.AppScreen
import com.example.data.model.BOOKIES
import com.example.data.model.BookieLaunchDialogState
import com.example.data.model.BookmakerInfo
import com.example.data.model.ComposeLegDraft
import com.example.data.model.DEFAULT_BOOKIE_NAME
import com.example.data.model.GENERIC_SLIP_NOT_FOUND_ERROR
import com.example.data.model.GUEST_DAILY_SLIP_VIEW_LIMIT
import com.example.data.model.LiveDateOption
import com.example.data.model.LiveMatch
import com.example.data.model.LiveScoreboardUiState
import com.example.data.model.MORE_AFRICA_LEAGUES
import com.example.data.model.MORE_AFRICA_PILL
import com.example.data.model.PasteSlipUiState
import com.example.data.model.PastedSlipData
import com.example.data.model.PastedSlipLeg
import com.example.data.model.SavedAccaWithLegs
import com.example.data.model.ServiceConfig
import com.example.data.model.SlipLinkParser
import com.example.data.model.SlipSystemMetrics
import com.example.data.model.ActiveAccaState
import com.example.data.model.DeviceSession
import com.example.data.model.SlipWithDetails
import com.example.data.model.SyncedConvertedCode
import com.example.data.model.SyncedFavourite
import com.example.data.model.SyncedHistoryItem
import com.example.data.model.enrichSlipWithLiveMatches
import com.example.data.remote.FirebaseService
import com.example.data.remote.GlobalLeaderboardEntry
import com.google.firebase.auth.FirebaseUser
import kotlin.math.roundToInt
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.util.Locale

@OptIn(ExperimentalCoroutinesApi::class)
class GoldenOddsViewModel(
    private val repository: GoldenOddsRepository
) : ViewModel() {

    private val _currentScreen = MutableStateFlow(AppScreen.HOME)
    val currentScreen: StateFlow<AppScreen> = _currentScreen.asStateFlow()

    private val _previousScreen = MutableStateFlow(AppScreen.HOME)
    private val _adminInitialTab = MutableStateFlow("Slips")
    val adminInitialTab: StateFlow<String> = _adminInitialTab.asStateFlow()

    private val _selectedSlipId = MutableStateFlow<Long?>(null)
    val selectedSlipId: StateFlow<Long?> = _selectedSlipId.asStateFlow()

    private val _selectedTipsterId = MutableStateFlow<String?>(null)
    val selectedTipsterId: StateFlow<String?> = _selectedTipsterId.asStateFlow()

    private val _isMyAccaOpen = MutableStateFlow(false)
    val isMyAccaOpen: StateFlow<Boolean> = _isMyAccaOpen.asStateFlow()

    private val _bookieLaunchDialog = MutableStateFlow<BookieLaunchDialogState?>(null)
    val bookieLaunchDialog: StateFlow<BookieLaunchDialogState?> = _bookieLaunchDialog.asStateFlow()

    private val _selectedBookmaker = MutableStateFlow("All")
    val selectedBookmaker: StateFlow<String> = _selectedBookmaker.asStateFlow()

    private val _selectedLeague = MutableStateFlow("All Football Leagues")
    val selectedLeague: StateFlow<String> = _selectedLeague.asStateFlow()

    private val _homeSearchQuery = MutableStateFlow("")
    val homeSearchQuery: StateFlow<String> = _homeSearchQuery.asStateFlow()

    private val _authError = MutableStateFlow<String?>(null)
    val authError: StateFlow<String?> = _authError.asStateFlow()

    private val _isRefreshingLive = MutableStateFlow(false)
    val isRefreshingLive: StateFlow<Boolean> = _isRefreshingLive.asStateFlow()

    private val _liveScoreboardState = MutableStateFlow(LiveScoreboardUiState(isLoading = true))

    private val _isTestingApis = MutableStateFlow(false)
    val isTestingApis: StateFlow<Boolean> = _isTestingApis.asStateFlow()

    private val _isBookingSlip = MutableStateFlow(false)
    val isBookingSlip: StateFlow<Boolean> = _isBookingSlip.asStateFlow()

    private val _bookingStatusMessage = MutableStateFlow<String?>(null)
    val bookingStatusMessage: StateFlow<String?> = _bookingStatusMessage.asStateFlow()

    private val _isConvertingCodes = MutableStateFlow(false)
    val isConvertingCodes: StateFlow<Boolean> = _isConvertingCodes.asStateFlow()

    private val _apiTestResults = MutableStateFlow<List<ApiTestResult>>(emptyList())
    val apiTestResults: StateFlow<List<ApiTestResult>> = _apiTestResults.asStateFlow()

    private val _pasteSlipLocalState = MutableStateFlow(PasteSlipUiState())
    private val _adminSystemMetrics = MutableStateFlow(SlipSystemMetrics())
    val adminSystemMetrics: StateFlow<SlipSystemMetrics> = _adminSystemMetrics.asStateFlow()
    private val _isLoadingSystemMetrics = MutableStateFlow(false)
    val isLoadingSystemMetrics: StateFlow<Boolean> = _isLoadingSystemMetrics.asStateFlow()

    private val _snackbarEvents = MutableSharedFlow<String>(extraBufferCapacity = 6)
    val snackbarEvents: SharedFlow<String> = _snackbarEvents.asSharedFlow()

    val currentProfile: StateFlow<ProfileEntity?> = repository.currentProfileFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    val defaultBookmaker: StateFlow<String> = repository.defaultBookmakerFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), DEFAULT_BOOKIE_NAME)

    val myAccaSelections: StateFlow<List<AccaSelection>> = repository.myAccaSelectionsFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val myAccaStake: StateFlow<Long> = repository.myAccaStakeFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), 2000L)

    private val _remoteSavedAccas = MutableStateFlow<List<SavedAccaWithLegs>>(emptyList())
    private val _remoteSavedSlips = MutableStateFlow<List<PastedSlipData>>(emptyList())
    private val _remoteFollowedTipsters = MutableStateFlow<Set<String>>(emptySet())
    private val _remoteFollowedSlips = MutableStateFlow<Set<String>>(emptySet())

    private val _deviceSessions = MutableStateFlow<List<DeviceSession>>(emptyList())
    val deviceSessions: StateFlow<List<DeviceSession>> = _deviceSessions.asStateFlow()

    private val _currentDeviceId = MutableStateFlow("")
    val currentDeviceId: StateFlow<String> = _currentDeviceId.asStateFlow()

    private val _favourites = MutableStateFlow<List<SyncedFavourite>>(emptyList())
    val favourites: StateFlow<List<SyncedFavourite>> = _favourites.asStateFlow()

    private val _convertedCodes = MutableStateFlow<List<SyncedConvertedCode>>(emptyList())
    val convertedCodes: StateFlow<List<SyncedConvertedCode>> = _convertedCodes.asStateFlow()

    private val _historyItems = MutableStateFlow<List<SyncedHistoryItem>>(emptyList())
    val historyItems: StateFlow<List<SyncedHistoryItem>> = _historyItems.asStateFlow()

    private val _isSendingAuth = MutableStateFlow(false)
    val isSendingAuth: StateFlow<Boolean> = _isSendingAuth.asStateFlow()

    private val _authNotice = MutableStateFlow<String?>(null)
    val authNotice: StateFlow<String?> = _authNotice.asStateFlow()

    private val _globalLeaderboard = MutableStateFlow<List<GlobalLeaderboardEntry>>(emptyList())
    val globalLeaderboard: StateFlow<List<GlobalLeaderboardEntry>> = _globalLeaderboard.asStateFlow()

    private val _leaderboardIsGlobal = MutableStateFlow(true)
    val leaderboardIsGlobal: StateFlow<Boolean> = _leaderboardIsGlobal.asStateFlow()

    private val _leaderboardLoading = MutableStateFlow(false)
    val leaderboardLoading: StateFlow<Boolean> = _leaderboardLoading.asStateFlow()

    private val _currentUserPhotoBase64 = MutableStateFlow("")
    val currentUserPhotoBase64: StateFlow<String> = _currentUserPhotoBase64.asStateFlow()

    private var activeSyncUid: String? = null
    private var syncJob: Job? = null
    private var lastAppliedAccaFingerprint: String = ""

    val savedAccas: StateFlow<List<SavedAccaWithLegs>> = combine(
        repository.savedAccasFlow,
        _remoteSavedAccas
    ) { local, remote ->
        (remote + local).distinctBy { "${it.title}|${it.legs.size}|${"%.2f".format(it.totalOdds)}" }
            .sortedByDescending { it.createdAt }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val config: StateFlow<ServiceConfig> = repository.configFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), ServiceConfig())

    val allSlips: StateFlow<List<SlipWithDetails>> = repository.observeSlipsWithDetails()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val tipsters: StateFlow<List<TipsterEntity>> = repository.tipstersFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val foundingTipsters: StateFlow<List<TipsterEntity>> = repository.foundingTipstersFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val hotTipsters: StateFlow<List<TipsterEntity>> = repository.hotTipstersFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val napPicks: StateFlow<List<NapPickEntity>> = repository.napPicksFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val oddsComparisons: StateFlow<List<OddsComparisonEntity>> = repository.oddsComparisonsFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val followedTipsterIds: StateFlow<Set<String>> = combine(
        repository.followedTipsterIdsFlow,
        _remoteFollowedTipsters
    ) { local, remote -> local + remote }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptySet())

    val fixtures: StateFlow<List<CachedFixtureEntity>> = repository.fixturesFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val liveScoreboardState: StateFlow<LiveScoreboardUiState> = combine(
        _liveScoreboardState,
        fixtures
    ) { state, allFixtures ->
        val manualTz = if (state.selectedDate == LiveDateOption.TODAY) {
            allFixtures
                .filter { it.sourceApi == "Admin Live" }
                .map { LiveMatch.fromManualFixture(it) }
        } else {
            emptyList()
        }
        val espnOnly = state.matches.filterNot { it.isManualTanzania }
        val merged = (manualTz + espnOnly).distinctBy { it.fixtureId }
        val availablePills = state.copy(matches = merged).activeLeagues
        val safeLeague = if (state.selectedLeague in availablePills) state.selectedLeague else "All"
        state.copy(
            matches = merged,
            selectedLeague = safeLeague
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), LiveScoreboardUiState(isLoading = true))

    val notifications: StateFlow<List<NotificationEntity>> = repository.notificationsFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val unreadCount: StateFlow<Int> = repository.unreadNotificationsCountFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), 0)

    val pasteSlipState: StateFlow<PasteSlipUiState> = combine(
        combine(
            _pasteSlipLocalState,
            repository.savedPastedSlipsFlow,
            _remoteSavedSlips
        ) { local, localSaved, remoteSaved ->
            Triple(local, (remoteSaved + localSaved).distinctBy { it.cacheKey }, Unit)
        },
        combine(
            repository.followedPastedSlipsFlow,
            _remoteFollowedSlips
        ) { localFollows, remoteFollows -> localFollows + remoteFollows },
        repository.guestSlipViewsRemainingFlow,
        currentProfile
    ) { (local, saved, _), followed, guestRemaining, profile ->
        val isUnlimited = profile != null
        val activeUpdated = local.activeSlip?.let { slip ->
            slip.copy(
                isSaved = saved.any { it.cacheKey == slip.cacheKey },
                isFollowing = slip.cacheKey in followed
            )
        }
        local.copy(
            activeSlip = activeUpdated,
            savedSlips = saved,
            followedSlipKeys = followed,
            guestViewsRemaining = if (isUnlimited) GUEST_DAILY_SLIP_VIEW_LIMIT else guestRemaining,
            isUnlimitedQuota = isUnlimited
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), PasteSlipUiState())

    val activeSlipComments: StateFlow<List<CommentEntity>> = _selectedSlipId
        .flatMapLatest { id ->
            if (id == null) flowOf(emptyList()) else repository.observeComments(id)
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val firebaseProjectId: String = FirebaseService.PROJECT_ID
    val firebaseDatabaseId: String = repository.firebase.databaseId

    private val _isSeedingFirestore = MutableStateFlow(false)
    val isSeedingFirestore: StateFlow<Boolean> = _isSeedingFirestore.asStateFlow()

    init {
        viewModelScope.launch {
            repository.ensureSeeded()
            loadLiveDate(LiveDateOption.TODAY, force = true, silent = true)
            loadTrendingSlips()
            refreshGlobalLeaderboard()
        }
        // Attach real-time Firestore snapshot listeners (onSnapshot) for live cloud sync
        viewModelScope.launch {
            repository.firebase.observeTipsters().collect { remoteTipsters ->
                repository.applyRemoteTipsters(remoteTipsters)
            }
        }
        viewModelScope.launch {
            repository.firebase.observeFixtures().collect { remoteFixtures ->
                repository.applyRemoteFixtures(remoteFixtures)
            }
        }
        viewModelScope.launch {
            repository.firebase.observeLiveFixtures().collect { remoteLive ->
                repository.applyRemoteFixtures(remoteLive)
            }
        }
        viewModelScope.launch {
            _currentDeviceId.value = repository.getOrCreateDeviceId()
        }
        viewModelScope.launch {
            currentProfile.collect { profile ->
                if (profile != null) {
                    _currentUserPhotoBase64.value = repository.loadProfilePhoto(profile.name)
                } else {
                    _currentUserPhotoBase64.value = ""
                }
                val authUid = repository.firebase.auth.currentUser?.uid
                if (profile != null && authUid == profile.id) {
                    startAccountSync(authUid)
                } else if (profile == null) {
                    stopAccountSync()
                }
            }
        }
    }

    fun refreshGlobalLeaderboard() {
        viewModelScope.launch {
            _leaderboardLoading.value = true
            val cached = repository.loadLocalLeaderboard()
            if (cached.isNotEmpty() && _globalLeaderboard.value.isEmpty()) {
                _globalLeaderboard.value = cached
            }
            val (entries, isGlobal) = repository.fetchGlobalLeaderboard()
            _globalLeaderboard.value = entries
            _leaderboardIsGlobal.value = isGlobal
            _leaderboardLoading.value = false
        }
    }

    fun updateProfilePhoto(photoBase64: String) {
        val profile = currentProfile.value ?: return
        if (photoBase64.isBlank()) return
        _currentUserPhotoBase64.value = photoBase64
        viewModelScope.launch {
            repository.saveProfilePhoto(profile.name, photoBase64)
                .onSuccess {
                    showMessage("Profile photo updated!")
                    refreshGlobalLeaderboard()
                }
                .onFailure {
                    showMessage("Saved on this phone (offline — will sync later).")
                }
        }
    }

    private fun accaFingerprint(state: ActiveAccaState): String =
        "${state.stakeTzs}|${state.bookmaker}|${state.legs.joinToString(",") { "${it.id}@${it.odds}" }}"

    private fun startAccountSync(uid: String) {
        if (activeSyncUid == uid && syncJob?.isActive == true) return
        stopAccountSync()
        activeSyncUid = uid
        syncJob = viewModelScope.launch {
            val deviceId = repository.getOrCreateDeviceId()
            _currentDeviceId.value = deviceId
            repository.registerCurrentDevice(uid)

            launch {
                repository.syncService.observeUserProfile(uid).collect { remoteProfile ->
                    if (remoteProfile != null) repository.applyRemoteProfile(remoteProfile)
                }
            }
            launch {
                repository.syncService.observeActiveAcca(uid).collect { remoteAcca ->
                    if (remoteAcca != null) {
                        val fp = accaFingerprint(remoteAcca)
                        val localFp = accaFingerprint(
                            ActiveAccaState(
                                legs = myAccaSelections.value,
                                stakeTzs = myAccaStake.value.toInt(),
                                totalOdds = myAccaSelections.value.fold(1.0) { acc, l -> acc * l.odds },
                                bookmaker = defaultBookmaker.value
                            )
                        )
                        if (fp != lastAppliedAccaFingerprint && fp != localFp) {
                            lastAppliedAccaFingerprint = fp
                            repository.applyRemoteActiveAcca(remoteAcca)
                        } else {
                            lastAppliedAccaFingerprint = fp
                        }
                    }
                }
            }
            launch {
                repository.syncService.observeRemoteSavedAccas(uid).collect { _remoteSavedAccas.value = it }
            }
            launch {
                repository.syncService.observeRemoteSavedSlips(uid).collect { _remoteSavedSlips.value = it }
            }
            launch {
                repository.syncService.observeRemoteFollowedTipsters(uid).collect { _remoteFollowedTipsters.value = it }
            }
            launch {
                repository.syncService.observeRemoteFollowedSlips(uid).collect { _remoteFollowedSlips.value = it }
            }
            launch {
                repository.syncService.observeFavourites(uid).collect { _favourites.value = it }
            }
            launch {
                repository.syncService.observeConvertedCodes(uid).collect { _convertedCodes.value = it }
            }
            launch {
                repository.syncService.observeHistory(uid).collect { _historyItems.value = it }
            }
            launch {
                repository.syncService.observeDevices(uid).collect { _deviceSessions.value = it }
            }
            launch {
                repository.syncService.observeCurrentDeviceRevoked(uid, deviceId).collect { revoked ->
                    if (revoked) {
                        stopAccountSync()
                        repository.firebase.auth.signOut()
                        repository.logout()
                        showMessage("This device was logged out from another device.")
                    }
                }
            }
        }
    }

    private fun stopAccountSync() {
        syncJob?.cancel()
        syncJob = null
        activeSyncUid = null
        _remoteSavedAccas.value = emptyList()
        _remoteSavedSlips.value = emptyList()
        _remoteFollowedTipsters.value = emptySet()
        _remoteFollowedSlips.value = emptySet()
        _favourites.value = emptyList()
        _convertedCodes.value = emptyList()
        _historyItems.value = emptyList()
        _deviceSessions.value = emptyList()
    }

    fun navigateTo(screen: AppScreen) {
        if (_currentScreen.value in listOf(AppScreen.HOME, AppScreen.LIVE, AppScreen.PASTE_SLIP, AppScreen.RANKS, AppScreen.ACCOUNT)) {
            _previousScreen.value = _currentScreen.value
        }
        _authError.value = null
        _currentScreen.value = screen
        if (screen == AppScreen.PASTE_SLIP) {
            loadTrendingSlips()
        }
        if (screen == AppScreen.RANKS || screen == AppScreen.ACCOUNT) {
            refreshGlobalLeaderboard()
        }
    }

    fun navigateBack() {
        _currentScreen.value = _previousScreen.value
    }

    fun openSlipDetails(slipId: Long) {
        _selectedSlipId.value = slipId
        navigateTo(AppScreen.SLIP_DETAILS)
    }

    fun openTipsterProfile(tipsterId: String) {
        _selectedTipsterId.value = tipsterId
        navigateTo(AppScreen.TIPSTER_PROFILE)
    }

    fun openAdminPanel(initialTab: String = "Slips") {
        _adminInitialTab.value = initialTab
        navigateTo(AppScreen.ADMIN)
        if (initialTab == "System") {
            refreshAdminSystemMetrics()
        }
    }

    fun setMyAccaOpen(open: Boolean) {
        _isMyAccaOpen.value = open
    }

    fun selectBookmaker(bookmaker: String) {
        _selectedBookmaker.value = bookmaker
    }

    fun setDefaultBookmaker(bookmaker: String) {
        viewModelScope.launch {
            repository.setDefaultBookmaker(bookmaker)
            showMessage("Default bookie set to $bookmaker")
        }
    }

    fun selectLeague(league: String) {
        _selectedLeague.value = league
    }

    fun updateHomeSearchQuery(query: String) {
        _homeSearchQuery.value = query
    }

    fun showMessage(msg: String) {
        _snackbarEvents.tryEmit(msg)
    }

    // OLBG My Acca Actions
    fun toggleAccaSelection(selection: AccaSelection) {
        viewModelScope.launch {
            val current = myAccaSelections.value.toMutableList()
            val exactIndex = current.indexOfFirst { it.id == selection.id }
            if (exactIndex >= 0) {
                current.removeAt(exactIndex)
                repository.saveMyAccaSelections(current)
                showMessage("Removed from My Acca")
            } else {
                // Enforce one selection per fixture across markets
                current.removeAll { it.fixtureId == selection.fixtureId }
                current.add(selection)
                repository.saveMyAccaSelections(current)
                showMessage("Added to My Acca")
            }
        }
    }

    fun addAllLegsToAcca(slip: SlipWithDetails) {
        viewModelScope.launch {
            val current = myAccaSelections.value.toMutableList()
            var added = 0
            slip.legs.forEach { leg ->
                val fxKey = leg.fixtureId.ifBlank { "${leg.home}_vs_${leg.away}" }
                val sel = AccaSelection(
                    id = AccaSelection.key(fxKey, leg.market, leg.selection),
                    fixtureId = fxKey,
                    matchLabel = "${leg.home} vs ${leg.away}",
                    league = leg.league,
                    market = leg.market,
                    selection = leg.selection,
                    odds = leg.odds,
                    kickoff = leg.kickoff
                )
                current.removeAll { it.fixtureId == sel.fixtureId }
                current.add(sel)
                added += 1
            }
            repository.saveMyAccaSelections(current)
            showMessage("Added $added legs to My Acca")
        }
    }

    fun removeAccaLeg(id: String) {
        viewModelScope.launch {
            val updated = myAccaSelections.value.filterNot { it.id == id }
            repository.saveMyAccaSelections(updated)
            if (updated.isEmpty()) _isMyAccaOpen.value = false
        }
    }

    fun clearMyAcca() {
        viewModelScope.launch {
            repository.saveMyAccaSelections(emptyList())
            _isMyAccaOpen.value = false
            showMessage("My Acca cleared")
        }
    }

    fun setMyAccaStake(stakeTzs: Long) {
        viewModelScope.launch {
            repository.setMyAccaStake(stakeTzs)
        }
    }

    fun saveCurrentAcca(title: String) {
        val user = currentProfile.value
        if (user == null) {
            _isMyAccaOpen.value = false
            showMessage("Sign in with Google to save your Acca to Cloud Firestore.")
            navigateTo(AppScreen.ACCOUNT)
            return
        }
        val legs = myAccaSelections.value
        if (legs.isEmpty()) return
        viewModelScope.launch {
            repository.saveAccaForUser(
                user = user,
                title = title,
                stakeTzs = myAccaStake.value,
                bookmaker = defaultBookmaker.value,
                legs = legs
            )
            showMessage("Saved to My Saved Accas!")
        }
    }

    fun loadSavedAcca(acca: SavedAccaWithLegs) {
        viewModelScope.launch {
            val legs = acca.legs.map {
                AccaSelection(
                    id = AccaSelection.key(it.fixtureId, it.market, it.selection),
                    fixtureId = it.fixtureId,
                    matchLabel = it.matchLabel,
                    league = it.league,
                    market = it.market,
                    selection = it.selection,
                    odds = it.odds,
                    kickoff = it.kickoff
                )
            }
            repository.saveMyAccaSelections(legs)
            repository.setMyAccaStake(acca.stakeTzs)
            _isMyAccaOpen.value = true
            showMessage("Loaded '${acca.title}' into My Acca")
        }
    }

    fun deleteSavedAcca(accaId: Long) {
        viewModelScope.launch {
            repository.deleteSavedAcca(accaId)
            showMessage("Saved Acca deleted.")
        }
    }

    // Choose Your Bookie Launch Popup with click tracking & white-label auto-load
    fun requestBetOnSlipBookie(slip: SlipWithDetails, bookmaker: BookmakerInfo, copyFn: (String, String) -> Unit) {
        viewModelScope.launch {
            repository.trackBookieClick(slip.slip.id.toString(), bookmaker.name)
        }
        val explicitCode = slip.explicitCodeForBookmaker(bookmaker.name)
        val available = slip.availableBookmakerCodes()
        if (explicitCode != null) {
            copyFn("${bookmaker.name} Code", explicitCode)
            showMessage("Code copied for ${bookmaker.name}")
            _bookieLaunchDialog.value = BookieLaunchDialogState(
                bookmaker = bookmaker,
                code = explicitCode,
                odds = slip.slip.totalOdds,
                availableBookies = available,
                autoLoaded = false
            )
            return
        }
        if (slip.legs.isEmpty()) {
            _bookieLaunchDialog.value = BookieLaunchDialogState(
                bookmaker = bookmaker,
                code = null,
                odds = slip.slip.totalOdds,
                availableBookies = available
            )
            return
        }
        val legsAsSelections = slip.legs.map { leg ->
            val fx = leg.fixtureId.ifBlank { "${leg.home}_vs_${leg.away}" }
            AccaSelection(
                id = AccaSelection.key(fx, leg.market, leg.selection),
                fixtureId = fx,
                matchLabel = "${leg.home} vs ${leg.away}",
                league = leg.league,
                market = leg.market,
                selection = leg.selection,
                odds = leg.odds,
                kickoff = leg.kickoff
            )
        }
        viewModelScope.launch {
            _isBookingSlip.value = true
            _bookingStatusMessage.value = "Creating your slip on ${bookmaker.name}..."
            val result = repository.bookAccaWithSlipApi(bookmaker, legsAsSelections)
            _isBookingSlip.value = false
            _bookingStatusMessage.value = null
            if (!result.code.isNullOrBlank()) {
                copyFn("${bookmaker.name} Code", result.code)
                showMessage("Slip ready for ${bookmaker.name} — code copied")
                _bookieLaunchDialog.value = BookieLaunchDialogState(
                    bookmaker = bookmaker,
                    code = result.code,
                    odds = slip.slip.totalOdds,
                    availableBookies = available,
                    autoLoaded = result.loadedAutomatically
                )
            } else {
                val summary = slip.formatForShare()
                copyFn("${bookmaker.name} Slip", summary)
                showMessage("Code copied")
                _bookieLaunchDialog.value = BookieLaunchDialogState(
                    bookmaker = bookmaker,
                    code = null,
                    odds = slip.slip.totalOdds,
                    availableBookies = available,
                    accaSummaryCopied = available.isEmpty()
                )
            }
        }
    }

    fun requestBetOnMyAccaBookie(bookmaker: BookmakerInfo, odds: Double, copyFn: (String, String) -> Unit) {
        val legs = myAccaSelections.value
        val stake = myAccaStake.value
        val estReturn = Math.round(stake * odds)

        viewModelScope.launch {
            repository.trackBookieClick("my_acca", bookmaker.name)
            _isBookingSlip.value = true
            _bookingStatusMessage.value = "Creating your slip on ${bookmaker.name}..."
            val result = repository.bookAccaWithSlipApi(bookmaker, legs)
            _isBookingSlip.value = false
            _bookingStatusMessage.value = null

            if (!result.code.isNullOrBlank()) {
                copyFn("${bookmaker.name} Code", result.code)
                showMessage("Slip ready for ${bookmaker.name} — code copied")
                _bookieLaunchDialog.value = BookieLaunchDialogState(
                    bookmaker = bookmaker,
                    code = result.code,
                    odds = odds,
                    availableBookies = emptyList(),
                    autoLoaded = result.loadedAutomatically
                )
            } else {
                val summary = buildString {
                    appendLine("GOLDENODDS — MY ACCA (${bookmaker.name})")
                    legs.forEachIndexed { idx, l ->
                        appendLine("${idx + 1}. ${l.matchLabel} · ${l.selection} @ ${"%.2f".format(l.odds)}")
                    }
                    appendLine("Total Odds: ${"%.2f".format(odds)}")
                    append("Stake: TZS ${"%,d".format(stake)} -> Est. Return TZS ${"%,d".format(estReturn)}")
                }
                copyFn("${bookmaker.name} Acca", summary)
                showMessage("Code copied")
                _bookieLaunchDialog.value = BookieLaunchDialogState(
                    bookmaker = bookmaker,
                    code = null,
                    odds = odds,
                    availableBookies = emptyList(),
                    accaSummaryCopied = true
                )
            }
        }
    }

    // White-Label Paste Slip + View Slip + Convert Actions
    fun loadTrendingSlips() {
        viewModelScope.launch {
            val trending = runCatching { repository.fetchTrendingPastedSlips() }.getOrDefault(emptyList())
            _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(trendingSlips = trending)
        }
    }

    fun refreshAdminSystemMetrics() {
        val isAdmin = currentProfile.value?.role in listOf("founder", "admin")
        if (!isAdmin) return
        viewModelScope.launch {
            _isLoadingSystemMetrics.value = true
            val metrics = runCatching { repository.fetchAdminSystemMetrics() }
                .getOrDefault(_adminSystemMetrics.value.copy(online = false))
            _adminSystemMetrics.value = metrics
            _isLoadingSystemMetrics.value = false
        }
    }

    fun updatePasteInput(raw: String) {
        val parsed = SlipLinkParser.parse(raw)
        val cur = _pasteSlipLocalState.value
        _pasteSlipLocalState.value = cur.copy(
            rawInput = raw,
            parsedInput = parsed,
            selectedBookmakerName = parsed?.bookmaker?.name ?: cur.selectedBookmakerName,
            errorMessage = null
        )
    }

    fun selectPasteBookmaker(bookmakerName: String) {
        _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
            selectedBookmakerName = bookmakerName,
            errorMessage = null
        )
    }

    fun viewPastedSlip(forceRefresh: Boolean = false) {
        val cur = _pasteSlipLocalState.value
        val active = cur.activeSlip
        val parsed = if (forceRefresh && active != null) {
            SlipLinkParser.parse(active.originalUrl.ifBlank { active.code })
                ?: com.example.data.model.ParsedSlipInput(
                    code = active.code,
                    bookmaker = active.bookmakerInfo,
                    country = active.country,
                    originalText = active.originalUrl,
                    isPlainCode = true
                )
        } else {
            cur.parsedInput ?: SlipLinkParser.parse(cur.rawInput)
        }

        if (parsed == null || parsed.code.isBlank()) {
            _pasteSlipLocalState.value = cur.copy(errorMessage = GENERIC_SLIP_NOT_FOUND_ERROR)
            return
        }

        val bookie = if (forceRefresh && active != null) {
            active.bookmakerInfo
        } else {
            parsed.bookmaker ?: BOOKIES.firstOrNull {
                it.name.equals(cur.selectedBookmakerName, ignoreCase = true) ||
                    it.shortLabel.equals(cur.selectedBookmakerName, ignoreCase = true)
            } ?: BOOKIES.first()
        }

        val isSignedIn = currentProfile.value != null
        viewModelScope.launch {
            if (!forceRefresh && !isSignedIn) {
                val allowed = repository.consumeGuestSlipView()
                if (!allowed) {
                    _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
                        errorMessage = "Daily guest limit reached (5/day). Sign in for unlimited slip views."
                    )
                    showMessage("Daily guest limit reached (5/day). Sign in to continue.")
                    return@launch
                }
            }

            _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
                isLoading = !forceRefresh,
                isRefreshing = forceRefresh,
                errorMessage = null,
                lastAttemptedCode = parsed.code,
                selectedBookmakerName = bookie.name,
                conversionsByBookie = if (forceRefresh) _pasteSlipLocalState.value.conversionsByBookie else emptyMap()
            )

            // Refresh free live match feed on explicit refresh so scores/statuses stay free & current
            if (forceRefresh) {
                runCatching { repository.fetchLiveScoreboardForDate(LiveDateOption.TODAY, allowTomorrowFallback = false) }
            }

            val response = repository.viewPastedSlip(
                bookmaker = bookie,
                code = parsed.code,
                country = parsed.country,
                originalUrl = parsed.originalText,
                forceRefresh = forceRefresh
            )

            if (response.slip != null) {
                val liveMatches = liveScoreboardState.value.matches
                val enriched = enrichSlipWithLiveMatches(response.slip, liveMatches)
                _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
                    isLoading = false,
                    isRefreshing = false,
                    activeSlip = enriched,
                    errorMessage = null,
                    editedSlipSaved = false,
                    createdSlipResult = null
                )
                if (forceRefresh) showMessage("Slip refreshed")
            } else {
                // On forceRefresh of an already loaded slip, still apply free live scores without wiping the slip
                if (forceRefresh && active != null) {
                    val liveMatches = liveScoreboardState.value.matches
                    val enriched = enrichSlipWithLiveMatches(active, liveMatches)
                    _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
                        isLoading = false,
                        isRefreshing = false,
                        activeSlip = enriched
                    )
                    showMessage("Live scores updated")
                } else {
                    _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
                        isLoading = false,
                        isRefreshing = false,
                        errorMessage = "Could not auto-read ${bookie.shortLabel} ${parsed.code} right now. Tap Retry or Open ${bookie.shortLabel}.",
                        showManualFallback = false,
                        lastAttemptedCode = parsed.code
                    )
                }
            }
        }
    }

    fun clearActivePastedSlip() {
        _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
            activeSlip = null,
            errorMessage = null,
            showManualFallback = false,
            editedSlipSaved = false,
            isCreatingNewCode = false,
            createdSlipResult = null,
            conversionsByBookie = emptyMap(),
            convertingToBookie = null
        )
    }

    fun toggleManualFallback(show: Boolean) {
        _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
            showManualFallback = show
        )
    }

    fun saveManualPastedSlip(
        code: String,
        bookmakerName: String,
        country: String,
        legs: List<PastedSlipLeg>,
        totalOdds: Double,
        stakeTzs: Long
    ) {
        val cleanCode = code.trim().uppercase(Locale.US).ifBlank { "MANUAL" }
        val bookie = BOOKIES.firstOrNull {
            it.name.equals(bookmakerName, ignoreCase = true) ||
                it.shortLabel.equals(bookmakerName, ignoreCase = true)
        } ?: BOOKIES.first()
        val bKey = bookie.shortLabel.lowercase(Locale.US)
        val safeOdds = totalOdds.coerceAtLeast(1.01)
        val slip = PastedSlipData(
            cacheKey = PastedSlipData.buildCacheKey(bKey, cleanCode),
            bookmakerName = bookie.name,
            bookmakerKey = bKey,
            country = country.ifBlank { "tz" },
            code = cleanCode,
            originalUrl = bookie.buildDeepLink(cleanCode),
            legs = legs,
            totalOdds = safeOdds,
            startsLabelEat = "Manual Entry",
            isSaved = true
        )
        _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
            activeSlip = slip,
            errorMessage = null,
            showManualFallback = false,
            stakeTzs = stakeTzs.coerceAtLeast(0L)
        )
        viewModelScope.launch {
            repository.savePastedSlip(slip)
            showMessage("Saved slip $cleanCode to History & Ranks!")
        }
    }

    fun openSavedOrTrendingSlip(bookieName: String, code: String) {
        val bookie = BOOKIES.firstOrNull {
            it.name.equals(bookieName, ignoreCase = true) ||
                it.shortLabel.equals(bookieName, ignoreCase = true)
        } ?: BOOKIES.first()
        _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
            rawInput = code,
            parsedInput = SlipLinkParser.parse(code)?.copy(bookmaker = bookie),
            selectedBookmakerName = bookie.name,
            errorMessage = null
        )
        viewPastedSlip(forceRefresh = false)
    }

    fun removePastedSlipLeg(leg: PastedSlipLeg) {
        val active = _pasteSlipLocalState.value.activeSlip ?: return
        val remaining = active.legs.filterNot { it.stableId == leg.stableId }
        val newTotal = if (remaining.isEmpty()) 1.0 else remaining.fold(1.0) { acc, l -> acc * l.odds }
        _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
            activeSlip = active.copy(legs = remaining, totalOdds = newTotal),
            createdSlipResult = null
        )
        showMessage("Leg removed")
    }

    private var lastCreateCodeAtMs: Long = 0L

    fun updatePastedSlipLeg(
        oldLeg: PastedSlipLeg,
        newMarket: String,
        newPick: String,
        newOdds: Double
    ) {
        val active = _pasteSlipLocalState.value.activeSlip ?: return
        val safeOdds = newOdds.coerceAtLeast(1.01)
        val updatedLegs = active.legs.map { leg ->
            if (leg.index == oldLeg.index && leg.stableId == oldLeg.stableId) {
                leg.copy(
                    market = newMarket.trim().ifBlank { leg.market },
                    pick = newPick.trim().ifBlank { leg.pick },
                    odds = safeOdds
                )
            } else leg
        }
        val newTotal = updatedLegs.fold(1.0) { acc, l -> acc * l.odds }
        _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
            activeSlip = active.copy(legs = updatedLegs, totalOdds = newTotal),
            createdSlipResult = null
        )
        showMessage("Leg updated")
    }

    fun saveEditedPastedSlip() {
        val active = _pasteSlipLocalState.value.activeSlip ?: return
        _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
            editedSlipSaved = true,
            createdSlipResult = null
        )
        showMessage("Edited slip saved! Tap Tengeneza Code Mpya ya SportyBet.")
    }

    fun createNewSportyBetCodeFromEdited() {
        val active = _pasteSlipLocalState.value.activeSlip ?: return
        if (active.legs.isEmpty()) return
        val now = System.currentTimeMillis()
        if (now - lastCreateCodeAtMs < 5_000L) {
            showMessage("Tafadhali subiri...")
            return
        }
        lastCreateCodeAtMs = now
        val stake = _pasteSlipLocalState.value.stakeTzs
        val userId = currentProfile.value?.id.orEmpty()
        viewModelScope.launch {
            _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
                isCreatingNewCode = true,
                createdSlipResult = null
            )
            val res = com.example.data.remote.SlipApiService().createNewSportyBetCode(
                originalCode = active.code,
                legs = active.legs,
                stakeTzs = stake,
                country = active.country.ifBlank { "tz" },
                userId = userId
            )
            _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
                isCreatingNewCode = false,
                createdSlipResult = res
            )
            if (res.success && res.newCode.isNotBlank()) {
                val newSlip = active.copy(
                    cacheKey = PastedSlipData.buildCacheKey("sportybet", res.newCode),
                    code = res.newCode,
                    originalUrl = res.newLink,
                    totalOdds = res.totalOdds,
                    isSaved = true
                )
                repository.savePastedSlip(newSlip)
                showMessage("Code Mpya: ${res.newCode}")
            } else {
                showMessage(res.reason.ifBlank { "Could not create new SportyBet code." })
            }
        }
    }

    fun updatePastedSlipStake(stakeTzs: Long) {
        _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(stakeTzs = stakeTzs.coerceAtLeast(0L))
    }

    fun addPastedSlipLegsToAcca(slip: PastedSlipData) {
        if (slip.legs.isEmpty()) return
        viewModelScope.launch {
            val current = myAccaSelections.value.toMutableList()
            slip.legs.forEach { leg ->
                val sel = leg.toAccaSelection()
                current.removeAll { it.fixtureId == sel.fixtureId }
                current.add(sel)
            }
            repository.saveMyAccaSelections(current)
            showMessage("Added ${slip.legs.size} legs to My Acca")
        }
    }

    fun saveActivePastedSlip(slip: PastedSlipData) {
        viewModelScope.launch {
            repository.savePastedSlip(slip)
            val profile = currentProfile.value
            if (profile == null) {
                showMessage("Saved ${slip.code} on this device! Sign in to rank globally.")
            } else {
                val allWon = slip.legs.isNotEmpty() && slip.legs.all { it.status.name.equals("WON", ignoreCase = true) }
                val addPoints = if (allWon) maxOf(10, (slip.totalOdds * 10).roundToInt()) else 10
                val addWins = if (allWon) 1 else 0
                val (entries, isGlobal) = repository.recordLeaderboardActivity(
                    username = profile.name,
                    addPoints = addPoints,
                    addWins = addWins,
                    addSlips = 1
                )
                _globalLeaderboard.value = entries
                _leaderboardIsGlobal.value = isGlobal
                showMessage("Saved ${slip.code} by ${profile.name} (+$addPoints pts)!")
            }
        }
    }

    fun toggleFollowActivePastedSlip(slip: PastedSlipData) {
        if (currentProfile.value == null) {
            showMessage("Sign in to follow live slip updates.")
            navigateTo(AppScreen.ACCOUNT)
            return
        }
        viewModelScope.launch {
            val nowFollowing = repository.toggleFollowPastedSlip(slip.cacheKey, slip.code)
            showMessage(if (nowFollowing) "Following live updates for ${slip.code}" else "Stopped following ${slip.code}")
        }
    }

    fun convertActiveSlipToBookie(targetBookie: BookmakerInfo) {
        val active = _pasteSlipLocalState.value.activeSlip ?: return
        val sourceBookie = active.bookmakerInfo
        if (sourceBookie.name.equals(targetBookie.name, ignoreCase = true)) return

        viewModelScope.launch {
            if (currentProfile.value == null && !repository.consumeGuestSlipView()) {
                showMessage("Sign in for unlimited slip conversions across your devices.")
                navigateTo(AppScreen.ACCOUNT)
                return@launch
            }
            repository.trackBookieClick("paste_${active.code}", targetBookie.name)
            _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(convertingToBookie = targetBookie.name)
            val result = repository.convertPastedSlip(
                sourceBookmaker = sourceBookie,
                targetBookmaker = targetBookie,
                sourceCode = active.code,
                country = active.country
            )
            val updatedMap = _pasteSlipLocalState.value.conversionsByBookie.toMutableMap()
            updatedMap[targetBookie.name] = result
            _pasteSlipLocalState.value = _pasteSlipLocalState.value.copy(
                convertingToBookie = null,
                conversionsByBookie = updatedMap
            )
            showMessage(
                if (result.success) "Converted for ${targetBookie.name}"
                else GENERIC_SLIP_NOT_FOUND_ERROR
            )
        }
    }

    fun trackPastedSlipBetClick(bookmaker: BookmakerInfo, code: String) {
        viewModelScope.launch {
            repository.trackBookieClick("paste_$code", bookmaker.name)
        }
    }

    fun handleDeepLinkUri(uri: Uri?) {
        if (uri == null) return
        val path = uri.path.orEmpty().lowercase()
        when {
            path.startsWith("/auth/email-link") -> {
                completeEmailSignInFromUri(uri.toString())
            }
            path.startsWith("/admin/system") -> {
                if (currentProfile.value?.role in listOf("founder", "admin")) {
                    openAdminPanel("System")
                } else {
                    navigateTo(AppScreen.HOME)
                }
            }
            path.startsWith("/slip/") -> {
                val segments = path.split('/').filter { it.isNotBlank() }
                val bookieSlug = segments.getOrNull(1).orEmpty()
                val code = segments.getOrNull(2).orEmpty().uppercase()
                if (code.isNotBlank()) {
                    val bookie = BOOKIES.firstOrNull {
                        it.shortLabel.equals(bookieSlug, ignoreCase = true) ||
                            it.name.contains(bookieSlug, ignoreCase = true)
                    } ?: BOOKIES.first()
                    navigateTo(AppScreen.PASTE_SLIP)
                    openSavedOrTrendingSlip(bookie.name, code)
                }
            }
            else -> {
                val parsed = SlipLinkParser.parse(uri.toString())
                if (parsed != null) {
                    navigateTo(AppScreen.PASTE_SLIP)
                    updatePasteInput(uri.toString())
                    viewPastedSlip(forceRefresh = false)
                }
            }
        }
    }

    fun convertBookingCode(
        sourceBookieName: String,
        sourceCode: String,
        onResult: (Map<String, String>) -> Unit
    ) {
        val sourceBookie = BOOKIES.firstOrNull {
            it.name.equals(sourceBookieName, ignoreCase = true) ||
                it.shortLabel.equals(sourceBookieName, ignoreCase = true)
        } ?: BOOKIES.first()
        viewModelScope.launch {
            _isConvertingCodes.value = true
            val res = repository.convertCodeToAllBookies(sourceBookie, sourceCode)
            _isConvertingCodes.value = false
            showMessage(res.message)
            if (res.codesByBookieName.isNotEmpty()) {
                onResult(res.codesByBookieName)
            }
        }
    }

    fun saveManualTanzaniaFixture(
        fixtureId: String,
        home: String,
        away: String,
        homeScore: Int?,
        awayScore: Int?,
        status: String,
        minute: String,
        kickoff: String
    ) {
        val cleanHome = home.trim()
        val cleanAway = away.trim()
        if (cleanHome.isBlank() || cleanAway.isBlank()) {
            showMessage("Enter both home and away team names.")
            return
        }
        val entity = CachedFixtureEntity(
            fixtureId = fixtureId.ifBlank {
                "tz_${cleanHome.lowercase().replace(" ", "_")}_${cleanAway.lowercase().replace(" ", "_")}"
            },
            home = cleanHome,
            away = cleanAway,
            homeShort = cleanHome.take(3).uppercase(),
            awayShort = cleanAway.take(3).uppercase(),
            league = "Tanzania Premier League",
            status = status,
            minute = minute.trim(),
            homeScore = homeScore,
            awayScore = awayScore,
            kickoff = kickoff.trim().ifBlank { "Today" },
            sourceApi = "Admin Live",
            updatedAt = System.currentTimeMillis()
        )
        viewModelScope.launch {
            repository.upsertManualFixture(entity)
                .onSuccess { showMessage("Saved $cleanHome vs $cleanAway ($status)!") }
                .onFailure { showMessage("Saved locally (Firestore requires Founder account).") }
        }
    }

    fun dismissBookieDialog() {
        _bookieLaunchDialog.value = null
    }

    fun selectLiveDate(dateOption: LiveDateOption) {
        if (_liveScoreboardState.value.selectedDate == dateOption && _liveScoreboardState.value.matches.isNotEmpty()) {
            loadLiveDate(dateOption, force = true, silent = true)
            return
        }
        _liveScoreboardState.value = _liveScoreboardState.value.copy(
            selectedDate = dateOption,
            selectedLeague = "All",
            showedTomorrowFallback = false,
            effectiveDateLabel = dateOption.label
        )
        loadLiveDate(dateOption, force = true, silent = true)
    }

    fun selectLiveLeague(league: String) {
        _liveScoreboardState.value = _liveScoreboardState.value.copy(selectedLeague = league)
    }

    fun selectLiveSearchQuery(query: String) {
        _liveScoreboardState.value = _liveScoreboardState.value.copy(searchQuery = query)
    }

    fun loadLiveDate(
        dateOption: LiveDateOption = _liveScoreboardState.value.selectedDate,
        force: Boolean = true,
        silent: Boolean = false
    ) {
        if (_isRefreshingLive.value && !force) return
        viewModelScope.launch {
            val cached = repository.getCachedLiveMatches(dateOption)
            val currentlySameDate = _liveScoreboardState.value.selectedDate == dateOption
            if (cached != null && (cached.first.isNotEmpty() || _liveScoreboardState.value.matches.isEmpty())) {
                _liveScoreboardState.value = _liveScoreboardState.value.copy(
                    selectedDate = dateOption,
                    matches = cached.first,
                    lastUpdatedMs = cached.second,
                    isLoading = false,
                    isRefreshing = true
                )
            } else {
                _liveScoreboardState.value = _liveScoreboardState.value.copy(
                    selectedDate = dateOption,
                    isLoading = !currentlySameDate || _liveScoreboardState.value.matches.isEmpty(),
                    isRefreshing = true
                )
            }
            _isRefreshingLive.value = true

            val outcome = repository.fetchLiveScoreboardForDate(
                dateOption = dateOption,
                allowTomorrowFallback = dateOption == LiveDateOption.TODAY
            )

            val present = outcome.matches.map { it.leagueName }.toSet()
            val curLeague = _liveScoreboardState.value.selectedLeague
            val nextLeague = when {
                curLeague == "All" -> "All"
                curLeague == MORE_AFRICA_PILL && MORE_AFRICA_LEAGUES.any { it in present } -> curLeague
                curLeague in present -> curLeague
                else -> "All"
            }

            _liveScoreboardState.value = _liveScoreboardState.value.copy(
                selectedDate = dateOption,
                selectedLeague = nextLeague,
                matches = outcome.matches,
                isLoading = false,
                isRefreshing = false,
                isOffline = outcome.isOffline,
                lastUpdatedMs = outcome.lastUpdatedMs,
                showedTomorrowFallback = outcome.showedTomorrowFallback,
                effectiveDateLabel = outcome.effectiveDateLabel
            )
            _isRefreshingLive.value = false

            if (!silent) {
                showMessage(
                    when {
                        outcome.isOffline -> "Offline — showing cached matches"
                        outcome.showedTomorrowFallback -> "No matches today — showing Tomorrow (${outcome.matches.size})"
                        outcome.matches.isEmpty() -> "No matches found for ${dateOption.label}"
                        else -> "Updated ${outcome.matches.size} real matches from ESPN"
                    }
                )
            }
        }
    }

    fun refreshLiveStats(force: Boolean = false) {
        loadLiveDate(
            dateOption = _liveScoreboardState.value.selectedDate,
            force = force,
            silent = !force
        )
    }

    fun syncFixturesToFirestoreNow() {
        viewModelScope.launch {
            _isRefreshingLive.value = true
            repository.refreshFixturesIfNeeded(force = true, preferLive = true)
            repository.syncCurrentFixturesToFirestore()
                .onSuccess { count -> showMessage("Synced $count fixtures to Firestore!") }
                .onFailure { err -> showMessage(err.message ?: "Sign in as founder to sync Firestore.") }
            _isRefreshingLive.value = false
        }
    }

    fun seedFirestoreNow() {
        if (_isSeedingFirestore.value) return
        viewModelScope.launch {
            _isSeedingFirestore.value = true
            repository.seedFirestoreFromLocal()
                .onSuccess { msg -> showMessage(msg) }
                .onFailure { err -> showMessage(err.message ?: "Could not seed Firestore.") }
            _isSeedingFirestore.value = false
        }
    }

    fun publishSlip(
        title: String,
        legs: List<ComposeLegDraft>,
        codes: Map<String, String>,
        isSlipOfDay: Boolean,
        asAiBot: Boolean
    ) {
        val profile = currentProfile.value ?: return
        viewModelScope.launch {
            repository.publishSlip(
                author = profile,
                title = title,
                draftLegs = legs,
                bookingCodesMap = codes,
                isSlipOfDay = isSlipOfDay,
                asAiBot = asAiBot
            )
            val (entries, isGlobal) = repository.recordLeaderboardActivity(
                username = profile.name,
                addPoints = 10,
                addWins = 0,
                addSlips = 1
            )
            _globalLeaderboard.value = entries
            _leaderboardIsGlobal.value = isGlobal
            _currentScreen.value = AppScreen.HOME
            showMessage("Slip published by ${profile.name} (+10 pts)!")
        }
    }

    fun toggleLike(slipId: Long) {
        val profile = currentProfile.value
        if (profile == null) {
            showMessage("Sign in or create an account to like slips.")
            navigateTo(AppScreen.ACCOUNT)
            return
        }
        val wasLiked = allSlips.value.firstOrNull { it.slip.id == slipId }?.isLikedByMe == true
        viewModelScope.launch {
            repository.toggleLike(slipId, profile.id)
            showMessage(if (wasLiked) "Removed like" else "Liked slip!")
        }
    }

    fun addComment(slipId: Long, body: String) {
        val profile = currentProfile.value
        if (profile == null) {
            showMessage("Sign in to join the discussion.")
            navigateTo(AppScreen.ACCOUNT)
            return
        }
        if (body.trim().isEmpty()) {
            showMessage("Write a comment before posting.")
            return
        }
        viewModelScope.launch {
            repository.addComment(slipId, profile, body)
            showMessage("Comment posted!")
        }
    }

    fun toggleFollow(tipsterId: String) {
        val profile = currentProfile.value
        if (profile == null) {
            showMessage("Sign in to follow tipsters.")
            navigateTo(AppScreen.ACCOUNT)
            return
        }
        val wasFollowing = tipsterId in followedTipsterIds.value
        val name = tipsters.value.firstOrNull { it.id == tipsterId }?.name ?: "tipster"
        viewModelScope.launch {
            repository.toggleFollow(tipsterId, profile.id)
            showMessage(if (wasFollowing) "Unfollowed $name" else "Following $name!")
        }
    }

    fun localCreateAccount(rawUsername: String, password: String) {
        viewModelScope.launch {
            _authError.value = null
            _authNotice.value = null
            _isSendingAuth.value = true
            repository.localCreateAccount(rawUsername, password)
                .onSuccess { profile ->
                    _currentUserPhotoBase64.value = ""
                    _isSendingAuth.value = false
                    _currentScreen.value = AppScreen.ACCOUNT
                    refreshGlobalLeaderboard()
                    showMessage("Welcome, ${profile.name}")
                }
                .onFailure { err ->
                    _isSendingAuth.value = false
                    _authError.value = err.message ?: "Could not create account."
                }
        }
    }

    fun localLogin(rawUsername: String, password: String) {
        viewModelScope.launch {
            _authError.value = null
            _authNotice.value = null
            _isSendingAuth.value = true
            repository.localLogin(rawUsername, password)
                .onSuccess { profile ->
                    _isSendingAuth.value = false
                    _currentUserPhotoBase64.value = repository.loadProfilePhoto(profile.name)
                    refreshGlobalLeaderboard()
                    showMessage("Welcome, ${profile.name}")
                }
                .onFailure { err ->
                    _isSendingAuth.value = false
                    _authError.value = err.message ?: "Wrong username or password"
                }
        }
    }

    fun onGoogleAuthSuccess(user: FirebaseUser) {
        // Kept inactive when using local-only auth.
    }

    private fun completeEmailSignInFromUri(link: String) {
        // Disabled — Account uses local username + password only.
    }

    fun toggleFavourite(favId: String, kind: String, title: String, subtitle: String) {
        val uid = currentProfile.value?.id
        if (uid.isNullOrBlank()) {
            showMessage("Sign in to save favourites across your devices.")
            navigateTo(AppScreen.ACCOUNT)
            return
        }
        val exists = _favourites.value.any { it.favId == favId }
        viewModelScope.launch {
            repository.syncService.toggleFavourite(
                uid = uid,
                fav = SyncedFavourite(favId = favId, kind = kind, title = title, subtitle = subtitle),
                add = !exists
            )
            showMessage(if (exists) "Removed from favourites" else "Saved to favourites")
        }
    }

    fun logoutDevice(targetDeviceId: String) {
        val uid = currentProfile.value?.id ?: return
        viewModelScope.launch {
            if (targetDeviceId == _currentDeviceId.value) {
                logout()
                return@launch
            }
            repository.syncService.revokeDevice(uid, targetDeviceId)
                .onSuccess { showMessage("Device logged out.") }
                .onFailure { showMessage("Could not log out device right now.") }
        }
    }

    fun logoutAllOtherDevices() {
        val uid = currentProfile.value?.id ?: return
        val curId = _currentDeviceId.value
        viewModelScope.launch {
            repository.syncService.revokeOtherDevices(uid, curId)
                .onSuccess { count ->
                    showMessage(if (count == 0) "No other active devices." else "Logged out $count other device(s).")
                }
                .onFailure { showMessage("Could not log out other devices right now.") }
        }
    }

    fun setAuthError(message: String?) {
        _authError.value = message
    }

    fun updateProfile(name: String, joinChallenger: Boolean, enableAdmin: Boolean) {
        val profile = currentProfile.value ?: return
        viewModelScope.launch {
            repository.updateProfile(profile, name, joinChallenger, enableAdmin)
            showMessage("Profile updated.")
        }
    }

    fun logout() {
        viewModelScope.launch {
            stopAccountSync()
            repository.logout()
            showMessage("Signed out.")
        }
    }

    fun deleteAccount() {
        val profile = currentProfile.value ?: return
        viewModelScope.launch {
            stopAccountSync()
            repository.deleteAccount(profile.id)
            showMessage("Account permanently deleted.")
        }
    }

    // Admin actions
    fun setSlipStatus(slipId: Long, status: String) {
        viewModelScope.launch {
            val targetSlip = allSlips.value.firstOrNull { it.slip.id == slipId }
            val wasWon = targetSlip?.slip?.status.equals("WON", ignoreCase = true)
            repository.setSlipStatusAndRecalculate(slipId, status)
            if (status.equals("WON", ignoreCase = true) && !wasWon && targetSlip != null) {
                val authorName = targetSlip.slip.tipsterName.ifBlank { currentProfile.value?.name.orEmpty() }
                if (authorName.isNotBlank()) {
                    val winPts = maxOf(10, (targetSlip.slip.totalOdds * 10).roundToInt())
                    val (entries, isGlobal) = repository.recordLeaderboardActivity(
                        username = authorName,
                        addPoints = winPts,
                        addWins = 1,
                        addSlips = 0
                    )
                    _globalLeaderboard.value = entries
                    _leaderboardIsGlobal.value = isGlobal
                }
            }
            showMessage("Slip marked $status & leaderboard updated.")
        }
    }

    fun setSlipApproved(slipId: Long, approved: Boolean) {
        viewModelScope.launch {
            repository.setSlipApproved(slipId, approved)
            showMessage(if (approved) "Slip approved." else "Slip hidden for review.")
        }
    }

    fun setAsSlipOfDay(slipId: Long) {
        viewModelScope.launch {
            repository.setAsSlipOfDay(slipId)
            showMessage("Updated GOLDENODDS Slip of the Day!")
        }
    }

    fun updateBookingCode(slipId: Long, bookmaker: String, code: String) {
        viewModelScope.launch {
            repository.updateBookingCode(slipId, bookmaker, code)
            showMessage(
                if (code.isBlank()) "$bookmaker code cleared."
                else "$bookmaker code updated to $code"
            )
        }
    }

    fun sendNotification(title: String, body: String) {
        viewModelScope.launch {
            if (title.isBlank() || body.isBlank()) {
                showMessage("Enter both title and message.")
            } else {
                repository.sendNotification(title, body)
                showMessage("Notification published to inbox!")
            }
        }
    }

    fun markAllNotificationsRead() {
        viewModelScope.launch {
            repository.markAllNotificationsRead()
        }
    }

    fun testConnections() {
        viewModelScope.launch {
            _isTestingApis.value = true
            _apiTestResults.value = repository.testAllConnections()
            _isTestingApis.value = false
        }
    }

    class Factory(private val repository: GoldenOddsRepository) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return GoldenOddsViewModel(repository) as T
        }
    }
}

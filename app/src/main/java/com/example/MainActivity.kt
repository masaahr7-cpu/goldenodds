package com.example

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.data.model.AppScreen
import com.example.data.model.BookmakerInfo
import com.example.data.model.SlipWithDetails
import com.example.ui.GoldenOddsViewModel
import com.example.ui.components.BookieLaunchInstructionDialog
import com.example.ui.components.FloatingBottomNav
import com.example.ui.components.FloatingMyAccaBar
import com.example.ui.components.MyAccaBottomSheet
import com.example.ui.screens.AccountScreen
import com.example.ui.screens.AdminPanelScreen
import com.example.ui.screens.ComposeSlipScreen
import com.example.ui.screens.HomeScreen
import com.example.ui.screens.LegalInfoScreen
import com.example.ui.screens.LiveStatsScreen
import com.example.ui.screens.NotificationsScreen
import com.example.ui.screens.PasteSlipScreen
import com.example.ui.screens.RanksScreen
import com.example.ui.screens.SavedAccasScreen
import com.example.ui.screens.SlipDetailsScreen
import com.example.ui.screens.TipsterProfileScreen
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoldenOddsTheme
import com.example.ui.util.SlipImageShareUtil

import kotlinx.coroutines.flow.MutableStateFlow

class MainActivity : ComponentActivity() {
    private val deepLinkFlow = MutableStateFlow<Uri?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.Black.toArgb()),
            navigationBarStyle = SystemBarStyle.dark(Color.Black.toArgb())
        )
        val app = application as GoldenOddsApp
        deepLinkFlow.value = intent?.data
        setContent {
            GoldenOddsTheme {
                val vm: GoldenOddsViewModel = viewModel(
                    factory = GoldenOddsViewModel.Factory(app.repository)
                )
                val activeDeepLink by deepLinkFlow.collectAsStateWithLifecycle()
                GoldenOddsRoot(
                    vm = vm,
                    initialDeepLink = activeDeepLink,
                    onDeepLinkConsumed = { deepLinkFlow.value = null }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        intent.data?.let { deepLinkFlow.value = it }
    }
}

@Composable
private fun GoldenOddsRoot(
    vm: GoldenOddsViewModel,
    initialDeepLink: Uri?,
    onDeepLinkConsumed: () -> Unit
) {
    val context = LocalContext.current
    val snackbarHostState = remember { SnackbarHostState() }

    val screen by vm.currentScreen.collectAsStateWithLifecycle()
    val adminInitialTab by vm.adminInitialTab.collectAsStateWithLifecycle()
    val profile by vm.currentProfile.collectAsStateWithLifecycle()
    val defaultBookmaker by vm.defaultBookmaker.collectAsStateWithLifecycle()
    val myAccaSelections by vm.myAccaSelections.collectAsStateWithLifecycle()
    val myAccaStake by vm.myAccaStake.collectAsStateWithLifecycle()
    val savedAccas by vm.savedAccas.collectAsStateWithLifecycle()
    val isMyAccaOpen by vm.isMyAccaOpen.collectAsStateWithLifecycle()
    val bookieLaunchDialog by vm.bookieLaunchDialog.collectAsStateWithLifecycle()
    val config by vm.config.collectAsStateWithLifecycle()
    val allSlips by vm.allSlips.collectAsStateWithLifecycle()
    val tipsters by vm.tipsters.collectAsStateWithLifecycle()
    val foundingTipsters by vm.foundingTipsters.collectAsStateWithLifecycle()
    val hotTipsters by vm.hotTipsters.collectAsStateWithLifecycle()
    val napPicks by vm.napPicks.collectAsStateWithLifecycle()
    val oddsComparisons by vm.oddsComparisons.collectAsStateWithLifecycle()
    val followedIds by vm.followedTipsterIds.collectAsStateWithLifecycle()
    val fixtures by vm.fixtures.collectAsStateWithLifecycle()
    val notifications by vm.notifications.collectAsStateWithLifecycle()
    val unreadCount by vm.unreadCount.collectAsStateWithLifecycle()
    val selectedSlipId by vm.selectedSlipId.collectAsStateWithLifecycle()
    val selectedTipsterId by vm.selectedTipsterId.collectAsStateWithLifecycle()
    val comments by vm.activeSlipComments.collectAsStateWithLifecycle()
    val selectedBookmaker by vm.selectedBookmaker.collectAsStateWithLifecycle()
    val selectedLeague by vm.selectedLeague.collectAsStateWithLifecycle()
    val homeSearchQuery by vm.homeSearchQuery.collectAsStateWithLifecycle()
    val authError by vm.authError.collectAsStateWithLifecycle()
    val isRefreshingLive by vm.isRefreshingLive.collectAsStateWithLifecycle()
    val liveScoreboardState by vm.liveScoreboardState.collectAsStateWithLifecycle()
    val isTestingApis by vm.isTestingApis.collectAsStateWithLifecycle()
    val isSeedingFirestore by vm.isSeedingFirestore.collectAsStateWithLifecycle()
    val isBookingSlip by vm.isBookingSlip.collectAsStateWithLifecycle()
    val bookingStatusMessage by vm.bookingStatusMessage.collectAsStateWithLifecycle()
    val isConvertingCodes by vm.isConvertingCodes.collectAsStateWithLifecycle()
    val apiTestResults by vm.apiTestResults.collectAsStateWithLifecycle()
    val pasteSlipState by vm.pasteSlipState.collectAsStateWithLifecycle()
    val adminSystemMetrics by vm.adminSystemMetrics.collectAsStateWithLifecycle()
    val isLoadingSystemMetrics by vm.isLoadingSystemMetrics.collectAsStateWithLifecycle()
    val authNotice by vm.authNotice.collectAsStateWithLifecycle()
    val isSendingAuth by vm.isSendingAuth.collectAsStateWithLifecycle()
    val deviceSessions by vm.deviceSessions.collectAsStateWithLifecycle()
    val currentDeviceId by vm.currentDeviceId.collectAsStateWithLifecycle()
    val favourites by vm.favourites.collectAsStateWithLifecycle()
    val convertedCodes by vm.convertedCodes.collectAsStateWithLifecycle()
    val historyItems by vm.historyItems.collectAsStateWithLifecycle()
    val globalLeaderboard by vm.globalLeaderboard.collectAsStateWithLifecycle()
    val leaderboardIsGlobal by vm.leaderboardIsGlobal.collectAsStateWithLifecycle()
    val leaderboardLoading by vm.leaderboardLoading.collectAsStateWithLifecycle()
    val currentUserPhotoBase64 by vm.currentUserPhotoBase64.collectAsStateWithLifecycle()

    LaunchedEffect(initialDeepLink) {
        if (initialDeepLink != null) {
            vm.handleDeepLinkUri(initialDeepLink)
            onDeepLinkConsumed()
        }
    }

    LaunchedEffect(Unit) {
        vm.snackbarEvents.collect { msg ->
            snackbarHostState.showSnackbar(msg)
        }
    }

    val selectedAccaKeys = remember(myAccaSelections) { myAccaSelections.map { it.id }.toSet() }
    val myAccaTotalOdds = remember(myAccaSelections) { myAccaSelections.fold(1.0) { acc, l -> acc * l.odds } }

    val slipOfDay = remember(allSlips) {
        allSlips.firstOrNull { it.slip.isSlipOfDay } ?: allSlips.firstOrNull()
    }

    val upcomingSlips = remember(allSlips, selectedBookmaker, selectedLeague, homeSearchQuery) {
        val q = homeSearchQuery.trim()
        allSlips.filter { item ->
            if (item.slip.isSlipOfDay || !item.slip.approved) return@filter false
            val matchesBookie = selectedBookmaker == "All" ||
                item.bookingCodes.any {
                    it.bookmaker.equals(selectedBookmaker, ignoreCase = true) ||
                        it.bookmaker.startsWith(selectedBookmaker, ignoreCase = true)
                }
            val matchesLeague = selectedLeague == "All Football Leagues" ||
                item.legs.any { it.league.contains(selectedLeague, ignoreCase = true) }
            val matchesQuery = q.isEmpty() ||
                item.slip.title.contains(q, ignoreCase = true) ||
                item.slip.tipsterName.contains(q, ignoreCase = true) ||
                item.legs.any {
                    it.home.contains(q, ignoreCase = true) ||
                        it.away.contains(q, ignoreCase = true) ||
                        it.league.contains(q, ignoreCase = true) ||
                        it.selection.contains(q, ignoreCase = true)
                }
            matchesBookie && matchesLeague && matchesQuery
        }
    }

    val selectedSlip = remember(allSlips, selectedSlipId) {
        allSlips.firstOrNull { it.slip.id == selectedSlipId }
    }

    val selectedTipster = remember(tipsters, selectedTipsterId) {
        tipsters.firstOrNull { it.id == selectedTipsterId }
    }

    val avatarText = profile?.name?.firstOrNull()?.uppercaseChar()?.toString() ?: "GO"
    val headerUsername = profile?.name.orEmpty()
    val isAdminRole = profile?.role in listOf("founder", "admin")
    val showBottomNav = screen in listOf(
        AppScreen.HOME,
        AppScreen.LIVE,
        AppScreen.PASTE_SLIP,
        AppScreen.RANKS,
        AppScreen.ACCOUNT
    )
    val showFloatingAcca = myAccaSelections.isNotEmpty() && screen in listOf(
        AppScreen.HOME,
        AppScreen.LIVE,
        AppScreen.RANKS,
        AppScreen.SLIP_DETAILS,
        AppScreen.TIPSTER_PROFILE
    )

    val copyToClipboard: (String, String) -> Unit = { label, text ->
        val cb = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        cb?.setPrimaryClip(ClipData.newPlainText(label, text))
    }

    val launchBookmakerUrl: (BookmakerInfo, String?) -> Unit = { bookie, code ->
        val link = if (!code.isNullOrBlank()) bookie.buildDeepLink(code) else bookie.url
        runCatching {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(link))
            context.startActivity(intent)
        }.onFailure {
            vm.showMessage("Could not open ${bookie.name} — code copied.")
        }
    }

    val shareText: (String) -> Unit = { text ->
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, text)
        }
        runCatching {
            context.startActivity(Intent.createChooser(intent, "Share GOLDENODDS"))
        }.onFailure {
            copyToClipboard("GOLDENODDS", text)
            vm.showMessage("Copied text to clipboard!")
        }
    }

    val shareSlip: (SlipWithDetails) -> Unit = { slip -> shareText(slip.formatForShare()) }

    val shareCurrentAcca: () -> Unit = {
        val ret = Math.round(myAccaStake * myAccaTotalOdds)
        val sb = StringBuilder()
        sb.appendLine("GOLDENODDS — MY ACCA (${myAccaSelections.size} Legs)")
        myAccaSelections.forEachIndexed { idx, leg ->
            sb.appendLine("${idx + 1}. ${leg.matchLabel} · ${leg.selection} @ ${"%.2f".format(leg.odds)}")
        }
        sb.appendLine("Total Odds: ${"%.2f".format(myAccaTotalOdds)}")
        sb.appendLine("Stake: TZS ${"%,d".format(myAccaStake)} -> Est. Return TZS ${"%,d".format(ret)}")
        sb.appendLine("Bookie: $defaultBookmaker")
        sb.append("Informational predictions only. 18+ | GBT Tanzania: 0800 110 051")
        shareText(sb.toString())
    }

    Scaffold(
        modifier = Modifier
            .fillMaxSize()
            .background(GoBlack),
        containerColor = GoBlack,
        snackbarHost = {
            SnackbarHost(
                hostState = snackbarHostState,
                modifier = Modifier.padding(
                    bottom = when {
                        showBottomNav && showFloatingAcca -> 146.dp
                        showBottomNav -> 88.dp
                        showFloatingAcca -> 76.dp
                        else -> 16.dp
                    }
                )
            )
        }
    ) { _ ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(GoBlack)
                .windowInsetsPadding(WindowInsets.safeDrawing),
            contentAlignment = Alignment.TopCenter
        ) {
            Box(
                modifier = Modifier
                    .widthIn(max = 480.dp)
                    .fillMaxSize()
            ) {
                when (screen) {
                    AppScreen.HOME -> HomeScreen(
                        avatarText = avatarText,
                        avatarPhotoBase64 = currentUserPhotoBase64,
                        headerUsername = headerUsername,
                        unreadCount = unreadCount,
                        slipOfDay = slipOfDay,
                        upcomingSlips = upcomingSlips,
                        foundingTipsters = foundingTipsters,
                        hotTipsters = hotTipsters,
                        napPicks = napPicks,
                        quickFixtures = fixtures,
                        oddsComparisons = oddsComparisons,
                        followedTipsterIds = followedIds,
                        selectedAccaKeys = selectedAccaKeys,
                        defaultBookmaker = defaultBookmaker,
                        selectedBookmaker = selectedBookmaker,
                        selectedLeague = selectedLeague,
                        searchQuery = homeSearchQuery,
                        onSearchQueryChange = vm::updateHomeSearchQuery,
                        onSelectBookmaker = vm::selectBookmaker,
                        onSelectDefaultBookmaker = vm::setDefaultBookmaker,
                        onSelectLeague = vm::selectLeague,
                        onOpenSlipDetails = vm::openSlipDetails,
                        onOpenTipsterProfile = vm::openTipsterProfile,
                        onBetOnSlipBookie = { slip, bookie ->
                            vm.requestBetOnSlipBookie(slip, bookie, copyToClipboard)
                        },
                        onToggleAccaSelection = vm::toggleAccaSelection,
                        onAddAllLegsToAcca = vm::addAllLegsToAcca,
                        onShareSlip = shareSlip,
                        onToggleLike = vm::toggleLike,
                        onToggleFollow = vm::toggleFollow,
                        onBellClick = { vm.navigateTo(AppScreen.NOTIFICATIONS) },
                        onAvatarClick = { vm.navigateTo(AppScreen.ACCOUNT) },
                        onOpenResponsibleGaming = { vm.navigateTo(AppScreen.RESPONSIBLE_GAMING) },
                        onOpenPrivacy = { vm.navigateTo(AppScreen.PRIVACY) },
                        onOpenTerms = { vm.navigateTo(AppScreen.TERMS) },
                        liveStripMatches = remember(liveScoreboardState.matches) {
                            (liveScoreboardState.matches.filter { it.isLive } +
                                liveScoreboardState.matches.filter { it.isUpcoming }).take(3)
                        },
                        onOpenLive = { vm.navigateTo(AppScreen.LIVE) },
                        onOpenPasteSlip = { vm.navigateTo(AppScreen.PASTE_SLIP) }
                    )

                    AppScreen.LIVE -> LiveStatsScreen(
                        state = liveScoreboardState,
                        selectedAccaKeys = selectedAccaKeys,
                        featuredSlip = slipOfDay,
                        isAdminRole = isAdminRole,
                        onSelectDate = vm::selectLiveDate,
                        onSelectLeague = vm::selectLiveLeague,
                        onSearchQueryChange = vm::selectLiveSearchQuery,
                        onRefreshLive = { vm.refreshLiveStats(force = true) },
                        onToggleAccaSelection = vm::toggleAccaSelection,
                        onOpenFeaturedSlip = vm::openSlipDetails,
                        onSaveTanzaniaMatch = vm::saveManualTanzaniaFixture
                    )

                    AppScreen.PASTE_SLIP -> PasteSlipScreen(
                        state = pasteSlipState,
                        onInputChange = vm::updatePasteInput,
                        onSelectBookmaker = vm::selectPasteBookmaker,
                        onViewSlip = { vm.viewPastedSlip(forceRefresh = false) },
                        onRefreshSlip = { vm.viewPastedSlip(forceRefresh = true) },
                        onClearActiveSlip = vm::clearActivePastedSlip,
                        onOpenTrendingOrSaved = vm::openSavedOrTrendingSlip,
                        onRemoveLeg = vm::removePastedSlipLeg,
                        onEditLeg = vm::updatePastedSlipLeg,
                        onSaveEditedSlip = vm::saveEditedPastedSlip,
                        onCreateNewCode = vm::createNewSportyBetCodeFromEdited,
                        onStakeChange = vm::updatePastedSlipStake,
                        onAddLegsToAcca = vm::addPastedSlipLegsToAcca,
                        onSaveSlip = vm::saveActivePastedSlip,
                        onSaveManualSlip = vm::saveManualPastedSlip,
                        onToggleManualFallback = vm::toggleManualFallback,
                        onToggleFollowSlip = vm::toggleFollowActivePastedSlip,
                        onShareSlipLink = { slip -> shareText(slip.formatForWhiteLabelShare()) },
                        onShareSlipImage = { slip, stake ->
                            val shared = SlipImageShareUtil.shareSlipAsImage(context, slip, stake)
                            if (!shared) vm.showMessage("Could not generate slip image.")
                        },
                        onBetOriginalBookie = { bookie, code ->
                            vm.trackPastedSlipBetClick(bookie, code)
                            launchBookmakerUrl(bookie, code)
                        },
                        onConvertToBookie = vm::convertActiveSlipToBookie,
                        onCopyText = { label, text ->
                            copyToClipboard(label, text)
                            vm.showMessage("Copied!")
                        },
                        onOpenUrl = { url, bookieName ->
                            runCatching {
                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                            }.onFailure {
                                vm.showMessage("Could not open $bookieName")
                            }
                        },
                        onShowMessage = vm::showMessage
                    )

                    AppScreen.RANKS -> RanksScreen(
                        globalLeaderboard = globalLeaderboard,
                        leaderboardIsGlobal = leaderboardIsGlobal,
                        leaderboardLoading = leaderboardLoading,
                        currentUsername = profile?.name.orEmpty(),
                        onRefreshLeaderboard = vm::refreshGlobalLeaderboard
                    )

                    AppScreen.ACCOUNT -> {
                        val mySlips = remember(allSlips, profile) {
                            val uid = profile?.id
                            if (uid == null) emptyList() else allSlips.filter { it.slip.userId == uid }
                        }
                        AccountScreen(
                            currentProfile = profile,
                            currentUserPhotoBase64 = currentUserPhotoBase64,
                            globalLeaderboard = globalLeaderboard,
                            mySlips = mySlips,
                            savedAccasCount = savedAccas.size,
                            savedPastedSlips = pasteSlipState.savedSlips,
                            favourites = favourites,
                            convertedCodes = convertedCodes,
                            historyItems = historyItems,
                            deviceSessions = deviceSessions,
                            currentDeviceId = currentDeviceId,
                            defaultBookmaker = defaultBookmaker,
                            authError = authError,
                            authNotice = authNotice,
                            isSendingAuth = isSendingAuth,
                            onLocalCreateAccount = vm::localCreateAccount,
                            onLocalLogin = vm::localLogin,
                            onUpdateProfilePhoto = vm::updateProfilePhoto,
                            onLogoutDevice = vm::logoutDevice,
                            onLogoutAllOtherDevices = vm::logoutAllOtherDevices,
                            onOpenSavedSlip = { bookieName, code ->
                                vm.navigateTo(AppScreen.PASTE_SLIP)
                                vm.openSavedOrTrendingSlip(bookieName, code)
                            },
                            onSelectDefaultBookmaker = vm::setDefaultBookmaker,
                            onOpenSlipDetails = vm::openSlipDetails,
                            onUpdateProfile = vm::updateProfile,
                            onLogout = vm::logout,
                            onDeleteAccount = vm::deleteAccount,
                            onOpenSavedAccas = { vm.navigateTo(AppScreen.SAVED_ACCAS) },
                            onOpenAdminPanel = { vm.openAdminPanel("Slips") },
                            onOpenApiSettings = { vm.openAdminPanel("System") },
                            onOpenPrivacy = { vm.navigateTo(AppScreen.PRIVACY) },
                            onOpenTerms = { vm.navigateTo(AppScreen.TERMS) },
                            onOpenResponsibleGaming = { vm.navigateTo(AppScreen.RESPONSIBLE_GAMING) }
                        )
                    }

                    AppScreen.COMPOSE -> ComposeSlipScreen(
                        currentProfile = profile,
                        fixtures = fixtures,
                        isConvertingCodes = isConvertingCodes,
                        onConvertCode = vm::convertBookingCode,
                        onCancel = vm::navigateBack,
                        onGoToAccount = { vm.navigateTo(AppScreen.ACCOUNT) },
                        onPublish = vm::publishSlip,
                        onShowMessage = vm::showMessage
                    )

                    AppScreen.SLIP_DETAILS -> {
                        if (selectedSlip != null) {
                            SlipDetailsScreen(
                                item = selectedSlip,
                                comments = comments,
                                oddsComparisons = oddsComparisons,
                                selectedAccaKeys = selectedAccaKeys,
                                defaultBookmaker = defaultBookmaker,
                                isFollowingTipster = selectedSlip.slip.tipsterId in followedIds,
                                isSignedIn = profile != null,
                                onBack = vm::navigateBack,
                                onOpenTipsterProfile = vm::openTipsterProfile,
                                onSelectDefaultBookmaker = vm::setDefaultBookmaker,
                                onToggleLike = { vm.toggleLike(selectedSlip.slip.id) },
                                onToggleFollow = { vm.toggleFollow(selectedSlip.slip.tipsterId) },
                                onToggleAccaSelection = vm::toggleAccaSelection,
                                onAddAllLegsToAcca = { vm.addAllLegsToAcca(selectedSlip) },
                                onAddComment = { vm.addComment(selectedSlip.slip.id, it) },
                                onShareSlip = { shareSlip(selectedSlip) },
                                onBetOnBookie = { bookie ->
                                    vm.requestBetOnSlipBookie(selectedSlip, bookie, copyToClipboard)
                                }
                            )
                        } else {
                            vm.navigateBack()
                        }
                    }

                    AppScreen.TIPSTER_PROFILE -> {
                        if (selectedTipster != null) {
                            val tipsterSlips = remember(allSlips, selectedTipster.id) {
                                allSlips.filter { it.slip.tipsterId == selectedTipster.id }
                            }
                            val tipsterNap = remember(napPicks, selectedTipster.id) {
                                napPicks.firstOrNull { it.tipsterId == selectedTipster.id }
                            }
                            TipsterProfileScreen(
                                tipster = selectedTipster,
                                napPick = tipsterNap,
                                slips = tipsterSlips,
                                isFollowing = selectedTipster.id in followedIds,
                                defaultBookmaker = defaultBookmaker,
                                selectedAccaKeys = selectedAccaKeys,
                                onBack = vm::navigateBack,
                                onToggleFollow = { vm.toggleFollow(selectedTipster.id) },
                                onSelectDefaultBookmaker = vm::setDefaultBookmaker,
                                onBetOnSlipBookie = { slip, bookie ->
                                    vm.requestBetOnSlipBookie(slip, bookie, copyToClipboard)
                                },
                                onToggleAccaSelection = vm::toggleAccaSelection,
                                onAddAllLegsToAcca = vm::addAllLegsToAcca,
                                onShareSlip = shareSlip,
                                onOpenSlipDetails = vm::openSlipDetails,
                                onToggleLike = vm::toggleLike
                            )
                        } else {
                            vm.navigateBack()
                        }
                    }

                    AppScreen.SAVED_ACCAS -> SavedAccasScreen(
                        accas = savedAccas,
                        isSignedIn = profile != null,
                        onBack = vm::navigateBack,
                        onGoToAccount = { vm.navigateTo(AppScreen.ACCOUNT) },
                        onLoadIntoMyAcca = vm::loadSavedAcca,
                        onShareAcca = { acca -> shareText(acca.formatForShare()) },
                        onDeleteAcca = vm::deleteSavedAcca
                    )

                    AppScreen.ADMIN -> AdminPanelScreen(
                        initialTab = adminInitialTab,
                        slips = allSlips,
                        config = config,
                        firebaseProjectId = vm.firebaseProjectId,
                        firebaseDatabaseId = vm.firebaseDatabaseId,
                        isAdminRole = isAdminRole,
                        apiTestResults = apiTestResults,
                        isTestingApis = isTestingApis,
                        isSeedingFirestore = isSeedingFirestore,
                        systemMetrics = adminSystemMetrics,
                        isLoadingSystemMetrics = isLoadingSystemMetrics,
                        onBack = vm::navigateBack,
                        onOpenCompose = { vm.navigateTo(AppScreen.COMPOSE) },
                        onSetSlipStatus = vm::setSlipStatus,
                        onSetApproved = vm::setSlipApproved,
                        onSetSlipOfDay = vm::setAsSlipOfDay,
                        onUpdateBookingCode = vm::updateBookingCode,
                        onSendNotification = vm::sendNotification,
                        onTestConnections = vm::testConnections,
                        onRefreshSystemMetrics = vm::refreshAdminSystemMetrics,
                        onForceRefreshFixtures = vm::syncFixturesToFirestoreNow,
                        onSeedFirestore = vm::seedFirestoreNow,
                        onSaveManualFixture = vm::saveManualTanzaniaFixture
                    )

                    AppScreen.NOTIFICATIONS -> NotificationsScreen(
                        notifications = notifications,
                        onBack = vm::navigateBack,
                        onMarkAllRead = vm::markAllNotificationsRead
                    )

                    AppScreen.PRIVACY -> LegalInfoScreen(
                        title = "Privacy Policy",
                        sections = listOf(
                            "Data We Store" to "GOLDENODDS stores your display name, contact details, default bookmaker, My Acca selections, saved slips, favourites, converted codes, history, comments, likes, follows, and active devices so your account stays synced.",
                            "Live Match Data" to "Live match scores and fixtures are updated automatically for informational display. No personal contact details are shared with external match feeds.",
                            "Account Deletion" to "You may permanently delete your account and all associated synced data anytime from Account → Delete Account."
                        ),
                        onBack = vm::navigateBack
                    )

                    AppScreen.TERMS -> LegalInfoScreen(
                        title = "Terms of Service",
                        sections = listOf(
                            "Informational Predictions Only" to "GOLDENODDS provides football statistics, tactical previews, and community predictions solely for informational and entertainment purposes.",
                            "No Real-Money Wagering" to "GOLDENODDS does not accept bets, hold deposits, process payouts, or guarantee wins. External bookmaker links open third-party licensed sites.",
                            "Age Requirement" to "Users must be 18 years or older to register or participate in GOLDENODDS community leaderboards."
                        ),
                        onBack = vm::navigateBack
                    )

                    AppScreen.RESPONSIBLE_GAMING -> LegalInfoScreen(
                        title = "Responsible Gaming",
                        sections = listOf(
                            "18+ Strict Policy" to "Sports betting carries financial risk and is strictly prohibited for anyone under 18 years of age.",
                            "Play Safely" to "Only stake what you can afford to lose. Never chase losses or rely on predictions as guaranteed income.",
                            "GBT Tanzania Helpline" to "If gambling is affecting you or someone you know, contact the Gaming Board of Tanzania Responsible Gaming Helpline toll-free at 0800 110 051."
                        ),
                        showHelplineButton = true,
                        onCallHelpline = {
                            runCatching {
                                val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:0800110051"))
                                context.startActivity(intent)
                            }
                        },
                        onBack = vm::navigateBack
                    )
                }
            }

            // Floating gold "My Acca (3) - Odds 6.45" pill above bottom nav
            if (showFloatingAcca) {
                FloatingMyAccaBar(
                    count = myAccaSelections.size,
                    totalOdds = myAccaTotalOdds,
                    onClick = { vm.setMyAccaOpen(true) },
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .windowInsetsPadding(WindowInsets.navigationBars)
                        .padding(bottom = if (showBottomNav) 86.dp else 18.dp)
                )
            }

            if (showBottomNav) {
                FloatingBottomNav(
                    currentScreen = screen,
                    onSelect = { vm.navigateTo(it) },
                    modifier = Modifier.align(Alignment.BottomCenter)
                )
            }
        }
    }

    // My Acca Betslip Drawer
    if (isMyAccaOpen) {
        MyAccaBottomSheet(
            selections = myAccaSelections,
            stakeTzs = myAccaStake,
            defaultBookmaker = defaultBookmaker,
            isSignedIn = profile != null,
            isBookingLoading = isBookingSlip,
            bookingStatusText = bookingStatusMessage,
            onDismiss = { vm.setMyAccaOpen(false) },
            onRemoveLeg = vm::removeAccaLeg,
            onClearAll = vm::clearMyAcca,
            onStakeChange = vm::setMyAccaStake,
            onSelectBookmaker = vm::setDefaultBookmaker,
            onBetNow = { bookie, odds ->
                vm.requestBetOnMyAccaBookie(bookie, odds, copyToClipboard)
            },
            onSaveAcca = vm::saveCurrentAcca,
            onShareAcca = shareCurrentAcca
        )
    }

    // Choose Your Bookie Instruction Popup (zero manual copy)
    val launchState = bookieLaunchDialog
    if (launchState != null) {
        BookieLaunchInstructionDialog(
            state = launchState,
            onDismiss = vm::dismissBookieDialog,
            onOpenBookie = { bookie, code ->
                vm.dismissBookieDialog()
                launchBookmakerUrl(bookie, code)
            },
            onSwitchAndOpen = { altBookie, altCode ->
                copyToClipboard("${altBookie.name} Code", altCode)
                vm.setDefaultBookmaker(altBookie.name)
                vm.dismissBookieDialog()
                launchBookmakerUrl(altBookie, altCode)
            }
        )
    }
}

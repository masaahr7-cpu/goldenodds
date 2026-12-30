package com.example.ui.screens

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.NorthEast
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SportsSoccer
import androidx.compose.material.icons.filled.WifiOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.local.OddsComparisonEntity
import com.example.data.model.AccaSelection
import com.example.data.model.LiveDateOption
import com.example.data.model.LiveMatch
import com.example.data.model.LiveScoreboardUiState
import com.example.data.model.MORE_AFRICA_LEAGUES
import com.example.data.model.MORE_AFRICA_PILL
import com.example.data.model.ORDERED_LEAGUE_SECTIONS
import com.example.data.model.SlipWithDetails
import com.example.data.model.TANZANIA_LEAGUE_NAME
import com.example.data.model.formatEatTime
import com.example.data.model.formatEatTimeWithSeconds
import com.example.data.model.sortMatchesWithinLeague
import com.example.ui.components.BadgeTag
import com.example.ui.components.FilterPillButton
import com.example.ui.components.MatchOddsGrid
import com.example.ui.components.TeamLogoCrest
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoBorder
import com.example.ui.theme.GoBorderCode
import com.example.ui.theme.GoBorderStrong
import com.example.ui.theme.GoCard
import com.example.ui.theme.GoCardAlt
import com.example.ui.theme.GoCardInner
import com.example.ui.theme.GoGold
import com.example.ui.theme.GoGoldBorder
import com.example.ui.theme.GoGoldDeep
import com.example.ui.theme.GoGoldSelectedBg
import com.example.ui.theme.GoGreen
import com.example.ui.theme.GoMuted
import com.example.ui.theme.GoPillBg
import com.example.ui.theme.GoRed
import com.example.ui.theme.GoSub
import com.example.ui.theme.GoWhite
import com.example.ui.theme.OutfitFamily
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

@Composable
fun LiveStatsScreen(
    state: LiveScoreboardUiState,
    selectedAccaKeys: Set<String>,
    featuredSlip: SlipWithDetails?,
    isAdminRole: Boolean = false,
    onSelectDate: (LiveDateOption) -> Unit,
    onSelectLeague: (String) -> Unit,
    onSearchQueryChange: (String) -> Unit = {},
    onRefreshLive: () -> Unit,
    onToggleAccaSelection: (AccaSelection) -> Unit,
    onOpenFeaturedSlip: (Long) -> Unit,
    onSaveTanzaniaMatch: (
        fixtureId: String,
        home: String,
        away: String,
        homeScore: Int?,
        awayScore: Int?,
        status: String,
        minute: String,
        kickoff: String
    ) -> Unit = { _, _, _, _, _, _, _, _ -> }
) {
    // Refresh immediately when opening Live page
    LaunchedEffect(Unit) {
        onRefreshLive()
    }

    // Auto-refresh every 30s while on Live page; cancels cleanly on leave & restarts on return
    var secondsLeft by remember { mutableIntStateOf(30) }
    LaunchedEffect(state.selectedDate) {
        secondsLeft = 30
        while (true) {
            delay(1000L)
            secondsLeft -= 1
            if (secondsLeft <= 0) {
                secondsLeft = 30
                onRefreshLive()
            }
        }
    }

    var selectedMatch by remember { mutableStateOf<LiveMatch?>(null) }
    var showTzEditor by remember { mutableStateOf(false) }
    var editingTzMatch by remember { mutableStateOf<LiveMatch?>(null) }

    val activeDetailMatch = remember(selectedMatch, state.matches) {
        selectedMatch?.let { open ->
            state.matches.firstOrNull { it.fixtureId == open.fixtureId } ?: open
        }
    }

    // Filter by selected league pill + team search query
    val filteredMatches = remember(state.matches, state.selectedLeague, state.searchQuery) {
        val q = state.searchQuery.trim()
        state.matches.filter { m ->
            val leagueOk = when (state.selectedLeague) {
                "All" -> true
                MORE_AFRICA_PILL -> m.leagueName in MORE_AFRICA_LEAGUES
                else -> m.leagueName == state.selectedLeague
            }
            val searchOk = q.isEmpty() ||
                m.homeName.contains(q, ignoreCase = true) ||
                m.awayName.contains(q, ignoreCase = true) ||
                m.leagueName.contains(q, ignoreCase = true)
            leagueOk && searchOk
        }
    }

    // Group strictly by league order (Tanzania -> Europe big -> Africa); LIVE first inside each league
    val groupedSections = remember(filteredMatches) {
        val byLeague = filteredMatches.groupBy { it.leagueName }
        buildList {
            ORDERED_LEAGUE_SECTIONS.forEach { league ->
                val list = byLeague[league]
                if (!list.isNullOrEmpty()) {
                    add(league to sortMatchesWithinLeague(list))
                }
            }
            // Append any extra unexpected league defensively
            byLeague.forEach { (league, list) ->
                if (league !in ORDERED_LEAGUE_SECTIONS && list.isNotEmpty()) {
                    add(league to sortMatchesWithinLeague(list))
                }
            }
        }
    }

    val infiniteTransition = rememberInfiniteTransition(label = "live_animations")
    val pulseAlpha by infiniteTransition.animateFloat(
        initialValue = 1f,
        targetValue = 0.32f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 850, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulse_dot"
    )
    val spinDegrees by infiniteTransition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 900, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "refresh_spin"
    )

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(GoBlack),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 128.dp)
    ) {
        // Header: LIVE FOOTBALL + green pulsing dot + Last updated + Admin Add TZ + Refresh
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Box(
                        modifier = Modifier
                            .size(10.dp)
                            .alpha(if (state.isOffline) 0.5f else pulseAlpha)
                            .clip(CircleShape)
                            .background(if (state.isOffline) GoGold else GoGreen)
                    )
                    Column {
                        Text(
                            text = "LIVE FOOTBALL",
                            fontFamily = OutfitFamily,
                            fontWeight = FontWeight.Black,
                            fontSize = 18.sp,
                            color = GoWhite,
                            letterSpacing = 0.5.sp
                        )
                        val updatedText = remember(state.lastUpdatedMs) {
                            if (state.lastUpdatedMs > 0L) formatEatTimeWithSeconds(state.lastUpdatedMs) + " EAT"
                            else "Connecting to ESPN..."
                        }
                        Text(
                            text = if (state.isRefreshing) "Refreshing live scores..."
                            else "Updated $updatedText · Auto ${secondsLeft}s",
                            color = GoSub,
                            fontSize = 11.sp
                        )
                    }
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    if (isAdminRole) {
                        Box(
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .clip(RoundedCornerShape(10.dp))
                                .background(GoGoldSelectedBg)
                                .border(1.dp, GoGold, RoundedCornerShape(10.dp))
                                .testTag("admin_add_tz_match_button")
                                .clickable {
                                    editingTzMatch = null
                                    showTzEditor = true
                                }
                                .padding(horizontal = 9.dp, vertical = 7.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(3.dp)
                            ) {
                                Icon(Icons.Filled.Add, contentDescription = "Add Tanzania Match", tint = GoGold, modifier = Modifier.size(14.dp))
                                Text("TZ", color = GoGold, fontSize = 11.sp, fontWeight = FontWeight.Black)
                            }
                        }
                    }
                    Box(
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .clip(CircleShape)
                            .background(GoPillBg)
                            .border(1.dp, GoBorderCode, CircleShape)
                            .testTag("refresh_live_button")
                            .clickable {
                                secondsLeft = 30
                                onRefreshLive()
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Refresh,
                            contentDescription = "Refresh live scores",
                            tint = GoGold,
                            modifier = Modifier
                                .size(20.dp)
                                .rotate(if (state.isRefreshing) spinDegrees else 0f)
                        )
                    }
                }
            }
        }

        // Date Picker: Yesterday / Today / Tomorrow (Africa/Dar_es_Salaam)
        item {
            Spacer(modifier = Modifier.height(6.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                LiveDateOption.entries.forEach { option ->
                    val selected = state.selectedDate == option
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .minimumInteractiveComponentSize()
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (selected) GoGoldSelectedBg else GoCard)
                            .border(
                                width = if (selected) 1.5.dp else 1.dp,
                                color = if (selected) GoGold else GoBorder,
                                shape = RoundedCornerShape(12.dp)
                            )
                            .testTag("live_date_${option.name.lowercase()}")
                            .clickable { onSelectDate(option) }
                            .padding(vertical = 8.dp, horizontal = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = option.label,
                            fontSize = 12.sp,
                            fontWeight = if (selected) FontWeight.Black else FontWeight.Bold,
                            color = if (selected) GoGold else GoWhite,
                            maxLines = 1
                        )
                        Text(
                            text = option.displayDate(),
                            fontSize = 10.sp,
                            color = GoMuted,
                            maxLines = 1
                        )
                    }
                }
            }
        }

        // Team Search Bar
        item {
            Spacer(modifier = Modifier.height(10.dp))
            OutlinedTextField(
                value = state.searchQuery,
                onValueChange = onSearchQueryChange,
                placeholder = { Text("Search team or league...", color = GoMuted, fontSize = 13.sp) },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = "Search matches", tint = GoGold) },
                trailingIcon = {
                    if (state.searchQuery.isNotEmpty()) {
                        IconButton(onClick = { onSearchQueryChange("") }) {
                            Icon(Icons.Filled.Close, contentDescription = "Clear search", tint = GoMuted)
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = GoCard,
                    unfocusedContainerColor = GoCard,
                    focusedBorderColor = GoGold,
                    unfocusedBorderColor = GoBorder,
                    focusedTextColor = GoWhite,
                    unfocusedTextColor = GoWhite
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("live_search_input")
            )
        }

        // League Filter Pills in exact requested order (hides empty leagues)
        if (state.activeLeagues.size > 1) {
            item {
                Spacer(modifier = Modifier.height(10.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    state.activeLeagues.forEach { league ->
                        FilterPillButton(
                            text = league,
                            selected = state.selectedLeague == league,
                            onClick = { onSelectLeague(league) }
                        )
                    }
                }
            }
        }

        // Offline Banner with Retry
        if (state.isOffline) {
            item {
                Spacer(modifier = Modifier.height(12.dp))
                val lastHhMm = if (state.lastUpdatedMs > 0L) formatEatTime(state.lastUpdatedMs) else "--:--"
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, GoGoldBorder, RoundedCornerShape(12.dp)),
                    color = GoGoldSelectedBg,
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Filled.WifiOff, contentDescription = null, tint = GoGold, modifier = Modifier.size(18.dp))
                            Text(
                                text = "Offline - last updated $lastHhMm",
                                color = GoGold,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                        }
                        OutlinedButton(
                            onClick = {
                                secondsLeft = 30
                                onRefreshLive()
                            },
                            shape = RoundedCornerShape(8.dp),
                            border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                .copy(brush = SolidColor(GoGold)),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                            modifier = Modifier.height(34.dp)
                        ) {
                            Text("Retry", color = GoGold, fontSize = 11.sp, fontWeight = FontWeight.Black)
                        }
                    }
                }
            }
        }

        // Tomorrow Auto-fallback notice
        if (state.showedTomorrowFallback) {
            item {
                Spacer(modifier = Modifier.height(12.dp))
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, GoBorderCode, RoundedCornerShape(12.dp)),
                    color = GoCardAlt,
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "No matches today in top leagues",
                                color = GoWhite,
                                fontWeight = FontWeight.Bold,
                                fontSize = 13.sp
                            )
                            Text(
                                text = "Automatically showing Tomorrow's fixtures from ESPN.",
                                color = GoGold,
                                fontSize = 11.sp
                            )
                        }
                        BadgeTag("TOMORROW", textColor = GoGold)
                    }
                }
            }
        }

        // First-time Loading Skeleton
        if (state.isLoading && state.matches.isEmpty()) {
            items(5) {
                LiveMatchSkeletonCard(alpha = pulseAlpha)
            }
        } else if (groupedSections.isEmpty()) {
            item {
                Spacer(modifier = Modifier.height(20.dp))
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                    color = GoCard,
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.SportsSoccer,
                            contentDescription = null,
                            tint = GoGold,
                            modifier = Modifier.size(34.dp)
                        )
                        Text(
                            text = when {
                                state.searchQuery.isNotBlank() -> "No matches matching \"${state.searchQuery}\""
                                state.isOffline -> "No cached matches yet"
                                else -> "No matches scheduled for ${state.effectiveDateLabel}"
                            },
                            color = GoWhite,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp,
                            textAlign = TextAlign.Center
                        )
                        Text(
                            text = when {
                                state.searchQuery.isNotBlank() -> "Clear the search bar to see all available leagues."
                                state.isOffline -> "Reconnect to the internet and tap Retry to load live ESPN fixtures."
                                else -> "Try switching to Yesterday or Tomorrow above."
                            },
                            color = GoMuted,
                            fontSize = 12.sp,
                            textAlign = TextAlign.Center
                        )
                        if (state.isOffline) {
                            Spacer(modifier = Modifier.height(4.dp))
                            Button(
                                onClick = onRefreshLive,
                                colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack),
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Text("Retry", fontWeight = FontWeight.Black)
                            }
                        }
                    }
                }
            }
        } else {
            // Render grouped league sections strictly in order (Tanzania -> Europe big -> Africa)
            groupedSections.forEach { (leagueName, matchesInLeague) ->
                val hasLive = matchesInLeague.any { it.isLive }
                val isTanzania = leagueName == TANZANIA_LEAGUE_NAME
                item(key = "hdr_$leagueName") {
                    LeagueSectionHeading(
                        leagueName = leagueName,
                        matchCount = matchesInLeague.size,
                        hasLive = hasLive,
                        isTanzania = isTanzania,
                        pulseAlpha = pulseAlpha
                    )
                }
                items(matchesInLeague, key = { "${leagueName}_${it.fixtureId}" }) { match ->
                    LiveMatchCard(
                        match = match,
                        pulseAlpha = pulseAlpha,
                        canEdit = isAdminRole && match.isManualTanzania,
                        onEdit = {
                            editingTzMatch = match
                            showTzEditor = true
                        },
                        onClick = { selectedMatch = match }
                    )
                }
            }
        }

        // Featured Prediction Slip CTA
        if (featuredSlip != null) {
            item {
                Spacer(modifier = Modifier.height(18.dp))
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                    color = GoCard,
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "FEATURED PREDICTION SLIP",
                                color = GoGold,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                            Text(
                                text = "ODDS ${"%.2f".format(featuredSlip.slip.totalOdds)}",
                                color = GoGreen,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            text = featuredSlip.slip.title,
                            style = MaterialTheme.typography.titleLarge,
                            color = GoWhite
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedButton(
                            onClick = { onOpenFeaturedSlip(featuredSlip.slip.id) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                                .testTag("live_view_slip_button"),
                            shape = RoundedCornerShape(12.dp),
                            border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                .copy(brush = SolidColor(GoBorderCode)),
                            colors = ButtonDefaults.outlinedButtonColors(
                                containerColor = GoCardInner,
                                contentColor = GoWhite
                            )
                        ) {
                            Icon(Icons.Filled.NorthEast, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("View Match Slip Breakdown", fontWeight = FontWeight.ExtraBold)
                        }
                    }
                }
            }
        }
    }

    if (activeDetailMatch != null) {
        LiveMatchDetailSheet(
            match = activeDetailMatch,
            selectedAccaKeys = selectedAccaKeys,
            onDismiss = { selectedMatch = null },
            onToggleAccaSelection = onToggleAccaSelection
        )
    }

    if (showTzEditor) {
        AdminTanzaniaMatchDialog(
            existing = editingTzMatch,
            onDismiss = { showTzEditor = false },
            onSave = { id, home, away, hScore, aScore, status, minute, kickoff ->
                onSaveTanzaniaMatch(id, home, away, hScore, aScore, status, minute, kickoff)
                showTzEditor = false
            }
        )
    }
}

@Composable
private fun LeagueSectionHeading(
    leagueName: String,
    matchCount: Int,
    hasLive: Boolean,
    isTanzania: Boolean,
    pulseAlpha: Float
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 16.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (hasLive) {
                Box(
                    modifier = Modifier
                        .size(8.dp)
                        .alpha(pulseAlpha)
                        .clip(CircleShape)
                        .background(GoRed)
                )
            }
            Text(
                text = leagueName,
                fontFamily = OutfitFamily,
                fontWeight = FontWeight.Black,
                fontSize = 15.sp,
                color = if (isTanzania) GoGold else GoWhite
            )
            if (isTanzania) {
                BadgeTag("ADMIN LIVE", textColor = GoGold)
            }
        }
        Text(
            text = if (hasLive) "$matchCount · LIVE" else "$matchCount",
            color = if (hasLive) GoGreen else GoMuted,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold
        )
    }
}

@Composable
private fun LiveMatchCard(
    match: LiveMatch,
    pulseAlpha: Float,
    canEdit: Boolean = false,
    onEdit: () -> Unit = {},
    onClick: () -> Unit
) {
    val borderColor = when {
        match.isLive -> GoGreen.copy(alpha = 0.55f)
        match.isManualTanzania -> GoGoldBorder
        else -> GoBorder
    }
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 5.dp)
            .clip(RoundedCornerShape(16.dp))
            .border(1.dp, borderColor, RoundedCornerShape(16.dp))
            .testTag("live_match_card_${match.id}")
            .clickable(onClick = onClick),
        color = GoCard,
        shape = RoundedCornerShape(16.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Text(
                        text = if (match.isManualTanzania) "Tanzania Premier League" else match.leagueName,
                        color = GoMuted,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (canEdit) {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(GoGoldSelectedBg)
                                .clickable(onClick = onEdit)
                                .padding(horizontal = 6.dp, vertical = 2.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Icon(Icons.Filled.Edit, contentDescription = "Update live score", tint = GoGold, modifier = Modifier.size(10.dp))
                            Text("Edit", color = GoGold, fontSize = 9.sp, fontWeight = FontWeight.Black)
                        }
                    }
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    if (match.isLive) {
                        Box(
                            modifier = Modifier
                                .size(7.dp)
                                .alpha(pulseAlpha)
                                .clip(CircleShape)
                                .background(GoGreen)
                        )
                        Text(
                            text = match.badgeLabel,
                            color = GoGreen,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Black
                        )
                    } else if (match.isFinished) {
                        BadgeTag(text = match.badgeLabel, textColor = GoMuted)
                    } else {
                        Text(
                            text = match.kickoffEatLabel,
                            color = GoGold,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(
                    modifier = Modifier.weight(1f),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    TeamLogoCrest(
                        logoUrl = match.homeLogo,
                        fallbackText = match.homeShort,
                        borderColor = if (match.isLive) GoGreen.copy(alpha = 0.6f) else GoGoldDeep,
                        textColor = GoGold,
                        size = 40.dp
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = match.homeName,
                        color = GoWhite,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp,
                        textAlign = TextAlign.Center,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Column(
                    modifier = Modifier.padding(horizontal = 10.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    if (match.homeScore != null && match.awayScore != null) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = "${match.homeScore}",
                                fontFamily = OutfitFamily,
                                fontWeight = FontWeight.Black,
                                fontSize = 28.sp,
                                color = if (match.isLive) GoGreen else GoGold
                            )
                            Text(
                                text = " - ",
                                fontFamily = OutfitFamily,
                                fontWeight = FontWeight.Black,
                                fontSize = 22.sp,
                                color = GoMuted
                            )
                            Text(
                                text = "${match.awayScore}",
                                fontFamily = OutfitFamily,
                                fontWeight = FontWeight.Black,
                                fontSize = 28.sp,
                                color = if (match.isLive) GoGreen else GoWhite
                            )
                        }
                    } else {
                        Text(
                            text = "VS",
                            fontFamily = OutfitFamily,
                            fontWeight = FontWeight.Black,
                            fontSize = 22.sp,
                            color = GoGold
                        )
                    }
                    Text(
                        text = when {
                            match.isHalfTime -> "HT"
                            match.isLive -> "LIVE"
                            match.isFinished -> match.statusDetail
                            else -> "Tap odds"
                        },
                        color = if (match.isLive) GoGreen else GoMuted,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }

                Column(
                    modifier = Modifier.weight(1f),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    TeamLogoCrest(
                        logoUrl = match.awayLogo,
                        fallbackText = match.awayShort,
                        borderColor = GoBorderCode,
                        textColor = GoWhite,
                        size = 40.dp
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = match.awayName,
                        color = GoWhite,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp,
                        textAlign = TextAlign.Center,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

@Composable
private fun AdminTanzaniaMatchDialog(
    existing: LiveMatch?,
    onDismiss: () -> Unit,
    onSave: (
        fixtureId: String,
        home: String,
        away: String,
        homeScore: Int?,
        awayScore: Int?,
        status: String,
        minute: String,
        kickoff: String
    ) -> Unit
) {
    var home by remember { mutableStateOf(existing?.homeName ?: "Simba SC") }
    var away by remember { mutableStateOf(existing?.awayName ?: "Young Africans") }
    var homeScore by remember { mutableStateOf(existing?.homeScore?.toString() ?: "0") }
    var awayScore by remember { mutableStateOf(existing?.awayScore?.toString() ?: "0") }
    var status by remember {
        mutableStateOf(
            when {
                existing == null -> "LIVE"
                existing.isHalfTime -> "HT"
                existing.isLive -> "LIVE"
                existing.isFinished -> "FT"
                else -> "UPCOMING"
            }
        )
    }
    var minute by remember { mutableStateOf(existing?.displayClock ?: "1'") }
    var kickoff by remember { mutableStateOf(existing?.kickoffEatLabel ?: "Today 16:00 EAT") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = GoCard,
        title = {
            Text(
                text = if (existing == null) "Add Tanzania Match" else "Update Live Score",
                color = GoGold,
                fontFamily = OutfitFamily,
                fontWeight = FontWeight.Black
            )
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = home,
                        onValueChange = { home = it },
                        label = { Text("Home") },
                        singleLine = true,
                        colors = tzFieldColors(),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = away,
                        onValueChange = { away = it },
                        label = { Text("Away") },
                        singleLine = true,
                        colors = tzFieldColors(),
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    listOf("LIVE", "HT", "FT", "UPCOMING").forEach { st ->
                        FilterPillButton(st, status == st, { status = st })
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = homeScore,
                        onValueChange = { homeScore = it.filter(Char::isDigit).take(2) },
                        label = { Text("Home Goals") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        colors = tzFieldColors(),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = awayScore,
                        onValueChange = { awayScore = it.filter(Char::isDigit).take(2) },
                        label = { Text("Away Goals") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        colors = tzFieldColors(),
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = minute,
                        onValueChange = { minute = it },
                        label = { Text("Minute (e.g. 67')") },
                        singleLine = true,
                        colors = tzFieldColors(),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = kickoff,
                        onValueChange = { kickoff = it },
                        label = { Text("Kickoff EAT") },
                        singleLine = true,
                        colors = tzFieldColors(),
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val hs = if (status == "UPCOMING") null else homeScore.toIntOrNull() ?: 0
                    val ascore = if (status == "UPCOMING") null else awayScore.toIntOrNull() ?: 0
                    onSave(existing?.fixtureId.orEmpty(), home, away, hs, ascore, status, minute, kickoff)
                },
                colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack),
                shape = RoundedCornerShape(10.dp)
            ) {
                Text("Save Firebase", fontWeight = FontWeight.Black)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = GoMuted)
            }
        }
    )
}

@Composable
private fun tzFieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = GoGold,
    unfocusedBorderColor = GoBorderStrong,
    focusedTextColor = GoWhite,
    unfocusedTextColor = GoWhite,
    focusedLabelColor = GoGold,
    unfocusedLabelColor = GoMuted
)

@Composable
private fun LiveMatchSkeletonCard(alpha: Float) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 6.dp)
            .alpha(alpha)
            .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
        color = GoCard,
        shape = RoundedCornerShape(16.dp)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Box(modifier = Modifier.width(110.dp).height(12.dp).clip(RoundedCornerShape(6.dp)).background(GoCardInner))
                Box(modifier = Modifier.width(56.dp).height(12.dp).clip(RoundedCornerShape(6.dp)).background(GoCardInner))
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceEvenly,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(modifier = Modifier.size(40.dp).clip(CircleShape).background(GoCardInner))
                Box(modifier = Modifier.width(72.dp).height(26.dp).clip(RoundedCornerShape(8.dp)).background(GoCardInner))
                Box(modifier = Modifier.size(40.dp).clip(CircleShape).background(GoCardInner))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LiveMatchDetailSheet(
    match: LiveMatch,
    selectedAccaKeys: Set<String>,
    onDismiss: () -> Unit,
    onToggleAccaSelection: (AccaSelection) -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val est = remember(match.homeName, match.awayName, match.leagueName) {
        com.example.data.remote.TeamRatings.estimateMatchOdds(match.homeName, match.awayName, match.leagueName)
    }
    val oddsRow = remember(match, est) {
        if (match.hasRealOdds && match.oddsHome != null && match.oddsAway != null) {
            OddsComparisonEntity(
                fixtureId = match.fixtureId,
                bookmaker = match.oddsProvider.ifBlank { "Bet365" },
                homeOdds = match.oddsHome,
                drawOdds = match.oddsDraw ?: est.drawOdds,
                awayOdds = match.oddsAway,
                over25Odds = match.oddsOver25 ?: est.over25Odds,
                under25Odds = match.oddsUnder25 ?: est.under25Odds,
                bttsYesOdds = match.oddsBttsYes ?: est.bttsYesOdds,
                bttsNoOdds = match.oddsBttsNo ?: est.bttsNoOdds
            )
        } else null
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = GoCard,
        contentColor = GoWhite
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = match.leagueName,
                    color = GoGold,
                    fontWeight = FontWeight.Black,
                    fontSize = 13.sp
                )
                BadgeTag(
                    text = when {
                        match.isHalfTime -> "● HT"
                        match.isLive -> "● ${match.badgeLabel} LIVE"
                        match.isFinished -> match.badgeLabel
                        else -> match.kickoffEatLabel
                    },
                    textColor = if (match.isLive) GoGreen else GoGold
                )
            }

            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                color = GoCardInner,
                shape = RoundedCornerShape(16.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 18.dp, horizontal = 12.dp),
                    horizontalArrangement = Arrangement.SpaceEvenly,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        TeamLogoCrest(
                            logoUrl = match.homeLogo,
                            fallbackText = match.homeShort,
                            borderColor = GoGoldDeep,
                            textColor = GoGold
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = match.homeName,
                            color = GoWhite,
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.sp,
                            textAlign = TextAlign.Center,
                            maxLines = 2
                        )
                    }
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier.padding(horizontal = 8.dp)
                    ) {
                        if (match.homeScore != null && match.awayScore != null) {
                            Text(
                                text = "${match.homeScore} : ${match.awayScore}",
                                fontFamily = OutfitFamily,
                                fontWeight = FontWeight.Black,
                                fontSize = 36.sp,
                                color = if (match.isLive) GoGreen else GoGold
                            )
                        } else {
                            Text(
                                text = "VS",
                                fontFamily = OutfitFamily,
                                fontWeight = FontWeight.Black,
                                fontSize = 28.sp,
                                color = GoGold
                            )
                        }
                        Text(
                            text = match.kickoffEatLabel,
                            color = GoMuted,
                            fontSize = 11.sp
                        )
                    }
                    Column(
                        modifier = Modifier.weight(1f),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        TeamLogoCrest(
                            logoUrl = match.awayLogo,
                            fallbackText = match.awayShort,
                            borderColor = GoBorderCode,
                            textColor = GoWhite
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = match.awayName,
                            color = GoWhite,
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.sp,
                            textAlign = TextAlign.Center,
                            maxLines = 2
                        )
                    }
                }
            }

            if (match.venue.isNotBlank()) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Filled.LocationOn, contentDescription = null, tint = GoMuted, modifier = Modifier.size(16.dp))
                    Text(
                        text = match.venue,
                        color = GoMuted,
                        fontSize = 12.sp
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Odds · Tap to Add to My Acca",
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 14.sp,
                    color = GoWhite
                )
                BadgeTag(
                    text = if (match.hasRealOdds) "LIVE ODDS - ${match.oddsProvider.ifBlank { "BET365" }.uppercase()}" else "ESTIMATED · FORM",
                    textColor = if (match.hasRealOdds) GoGreen else GoGold
                )
            }
            MatchOddsGrid(
                fixtureId = match.fixtureId,
                matchLabel = "${match.homeName} vs ${match.awayName}",
                league = match.leagueName,
                kickoff = match.kickoffEatLabel,
                oddsRow = oddsRow,
                probHome = match.probHome,
                probDraw = match.probDraw,
                probAway = match.probAway,
                selectedKeys = selectedAccaKeys,
                onToggleSelection = onToggleAccaSelection
            )
            Text(
                text = if (match.hasRealOdds) {
                    "Odds by ${match.oddsProvider.ifBlank { "Bet365" }} via API-Football · Odds for analysis only, check bookmaker before betting"
                } else {
                    "Estimated Odds - Based on Form · Odds for analysis only, check bookmaker before betting"
                },
                color = GoMuted,
                fontSize = 10.sp
            )

            var summaryStats by remember(match.fixtureId) { mutableStateOf<Map<String, Pair<Int, Int>>>(emptyMap()) }
            var loadingStats by remember(match.fixtureId) { mutableStateOf(false) }

            LaunchedEffect(match.fixtureId, match.state) {
                if (!match.isUpcoming && !match.isManualTanzania) {
                    loadingStats = true
                    summaryStats = com.example.data.remote.fetchEspnMatchStatsBreakdown(match.leagueSlug, match.id)
                    loadingStats = false
                }
            }

            fun statPair(key: String, fallbackH: Int?, fallbackA: Int?): Pair<Int, Int>? {
                summaryStats[key]?.let { return it }
                return if (fallbackH != null && fallbackA != null) fallbackH to fallbackA else null
            }

            val possPair = statPair("possessionPct", match.possessionHome, match.possessionAway)
            val shotsPair = statPair("totalShots", match.shotsHome, match.shotsAway)
            val sotPair = statPair("shotsOnTarget", match.sotHome, match.sotAway)
            val foulsPair = statPair("foulsCommitted", match.foulsHome, match.foulsAway)
            val cornersPair = statPair("wonCorners", match.cornersHome, match.cornersAway)
            val yellowPair = statPair("yellowCards", match.yellowHome, match.yellowAway)
            val redPair = statPair("redCards", match.redHome, match.redAway)
            val offsidesPair = statPair("offsides", match.offsidesHome, match.offsidesAway)
            val savesPair = statPair("saves", match.savesHome, match.savesAway)

            val attackRows = buildList {
                shotsPair?.let { add(Triple("Total Shots", it.first, it.second)) }
                sotPair?.let { add(Triple("Shots on Target", it.first, it.second)) }
                cornersPair?.let { add(Triple("Corners", it.first, it.second)) }
                offsidesPair?.let { add(Triple("Offsides", it.first, it.second)) }
            }
            val disciplineRows = buildList {
                foulsPair?.let { add(Triple("Fouls Committed", it.first, it.second)) }
                yellowPair?.let { add(Triple("Yellow Cards", it.first, it.second)) }
                redPair?.let { add(Triple("Red Cards", it.first, it.second)) }
            }
            val accuracyPair: Pair<Int, Int>? = if (shotsPair != null && sotPair != null && (shotsPair.first > 0 || shotsPair.second > 0)) {
                val hAcc = if (shotsPair.first > 0) ((sotPair.first * 100f) / shotsPair.first).roundToInt().coerceIn(0, 100) else 0
                val aAcc = if (shotsPair.second > 0) ((sotPair.second * 100f) / shotsPair.second).roundToInt().coerceIn(0, 100) else 0
                hAcc to aAcc
            } else null

            val hasAnyStats = possPair != null || attackRows.isNotEmpty() || disciplineRows.isNotEmpty() || savesPair != null

            Spacer(modifier = Modifier.height(6.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Match Statistics Breakdown", fontWeight = FontWeight.ExtraBold, fontSize = 14.sp, color = GoWhite)
                BadgeTag(
                    text = if (loadingStats) "UPDATING" else if (match.isLive) "LIVE STATS" else if (match.isFinished) "FINAL STATS" else "PRE-MATCH",
                    textColor = if (match.isLive) GoGreen else GoGold
                )
            }

            if (hasAnyStats) {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("match_stats_breakdown_card")
                        .border(1.dp, GoBorder, RoundedCornerShape(14.dp)),
                    color = GoCardInner,
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
                        // Legend header
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(bottom = 6.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(match.homeShort, color = GoGold, fontSize = 11.sp, fontWeight = FontWeight.Black)
                            Text("COMPARISON", color = GoMuted, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.8.sp)
                            Text(match.awayShort, color = GoWhite, fontSize = 11.sp, fontWeight = FontWeight.Black)
                        }

                        if (possPair != null) {
                            MomentumRow(
                                leftLabel = "${possPair.first}%",
                                centerLabel = "Possession",
                                rightLabel = "${possPair.second}%",
                                leftValue = possPair.first,
                                rightValue = possPair.second,
                                showDivider = attackRows.isNotEmpty() || disciplineRows.isNotEmpty() || savesPair != null
                            )
                        }

                        if (attackRows.isNotEmpty()) {
                            Text(
                                text = "ATTACK",
                                color = GoGold,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                letterSpacing = 0.8.sp,
                                modifier = Modifier.padding(top = 6.dp)
                            )
                            attackRows.forEachIndexed { idx, (label, h, a) ->
                                MomentumRow(
                                    leftLabel = "$h",
                                    centerLabel = label,
                                    rightLabel = "$a",
                                    leftValue = h,
                                    rightValue = a,
                                    showDivider = idx < attackRows.lastIndex || accuracyPair != null || disciplineRows.isNotEmpty() || savesPair != null
                                )
                            }
                            if (accuracyPair != null) {
                                MomentumRow(
                                    leftLabel = "${accuracyPair.first}%",
                                    centerLabel = "Shot Accuracy",
                                    rightLabel = "${accuracyPair.second}%",
                                    leftValue = accuracyPair.first,
                                    rightValue = accuracyPair.second,
                                    showDivider = disciplineRows.isNotEmpty() || savesPair != null
                                )
                            }
                        }

                        if (disciplineRows.isNotEmpty()) {
                            Text(
                                text = "DISCIPLINE",
                                color = GoGold,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                letterSpacing = 0.8.sp,
                                modifier = Modifier.padding(top = 6.dp)
                            )
                            disciplineRows.forEachIndexed { idx, (label, h, a) ->
                                MomentumRow(
                                    leftLabel = "$h",
                                    centerLabel = label,
                                    rightLabel = "$a",
                                    leftValue = h,
                                    rightValue = a,
                                    showDivider = idx < disciplineRows.lastIndex || savesPair != null
                                )
                            }
                        }

                        if (savesPair != null) {
                            Text(
                                text = "GOALKEEPING",
                                color = GoGold,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                letterSpacing = 0.8.sp,
                                modifier = Modifier.padding(top = 6.dp)
                            )
                            MomentumRow(
                                leftLabel = "${savesPair.first}",
                                centerLabel = "Saves",
                                rightLabel = "${savesPair.second}",
                                leftValue = savesPair.first,
                                rightValue = savesPair.second,
                                showDivider = false
                            )
                        }
                    }
                }
            } else if (loadingStats) {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, GoBorder, RoundedCornerShape(14.dp)),
                    color = GoCardInner,
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text(
                        text = "Loading possession, shots on target, fouls & match stats...",
                        color = GoSub,
                        fontSize = 12.sp,
                        modifier = Modifier.padding(14.dp)
                    )
                }
            } else {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, GoBorder, RoundedCornerShape(14.dp)),
                    color = GoCardInner,
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text(
                        text = if (match.isUpcoming) {
                            "Detailed match stats (possession, shots on target, fouls, corners) appear live once kickoff begins."
                        } else {
                            "Detailed provider stats are not available for this fixture yet."
                        },
                        color = GoSub,
                        fontSize = 12.sp,
                        modifier = Modifier.padding(14.dp)
                    )
                }
            }
        }
    }
}

private fun probToOddsLocal(prob: Int): Double {
    val p = prob.coerceIn(10, 88) / 100.0
    return ((0.94 / p).coerceIn(1.12, 9.50) * 100.0).roundToInt() / 100.0
}

@Composable
private fun MomentumRow(
    leftLabel: String,
    centerLabel: String,
    rightLabel: String,
    leftValue: Int,
    rightValue: Int,
    showDivider: Boolean = true
) {
    val total = (leftValue + rightValue).coerceAtLeast(1).toFloat()
    val leftFraction = (leftValue / total).coerceIn(0.05f, 0.95f)

    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 10.dp, bottom = 5.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(leftLabel, color = GoGold, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Text(centerLabel, color = GoMuted, fontSize = 12.sp)
            Text(rightLabel, color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 13.sp)
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(4.dp)
                .clip(RoundedCornerShape(2.dp))
                .background(GoBorderStrong)
        ) {
            Box(
                modifier = Modifier
                    .weight(leftFraction)
                    .height(4.dp)
                    .background(GoGold)
            )
            Box(
                modifier = Modifier
                    .weight(1f - leftFraction)
                    .height(4.dp)
                    .background(GoWhite.copy(alpha = 0.65f))
            )
        }
        Spacer(modifier = Modifier.height(8.dp))
        if (showDivider) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(GoPillBg)
            )
        }
    }
}

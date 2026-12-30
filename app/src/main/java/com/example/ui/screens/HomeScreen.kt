package com.example.ui.screens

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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.LocalFireDepartment
import androidx.compose.material.icons.filled.NorthEast
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.SportsSoccer
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.local.CachedFixtureEntity
import com.example.data.local.NapPickEntity
import com.example.data.local.OddsComparisonEntity
import com.example.data.local.TipsterEntity
import com.example.data.model.AccaSelection
import com.example.data.model.BOOKMAKER_FILTERS
import com.example.data.model.BookmakerInfo
import com.example.data.model.LEAGUES_LIST
import com.example.data.model.LiveMatch
import com.example.data.model.SlipWithDetails
import com.example.ui.components.BadgeTag
import com.example.ui.components.ChooseBookieSection
import com.example.ui.components.CrownGlyph
import com.example.ui.components.FilterPillButton
import com.example.ui.components.GoldenOddsHeader
import com.example.ui.components.MatchOddsGrid
import com.example.ui.components.ResponsibleGamingBanner
import com.example.ui.components.StatusBadge
import com.example.ui.components.StreakRow
import com.example.ui.components.UpcomingSlipCard
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoBorder
import com.example.ui.theme.GoBorderCode
import com.example.ui.theme.GoCard
import com.example.ui.theme.GoCardAlt
import com.example.ui.theme.GoCardInner
import com.example.ui.theme.GoGold
import com.example.ui.theme.GoGoldAvatar
import com.example.ui.theme.GoGoldBorder
import com.example.ui.theme.GoGoldTintBg
import com.example.ui.theme.GoGreen
import com.example.ui.theme.GoGreenBg
import com.example.ui.theme.GoGreenBorder
import com.example.ui.theme.GoMuted
import com.example.ui.theme.GoWhite
import com.example.ui.theme.OutfitFamily
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun HomeScreen(
    avatarText: String,
    avatarPhotoBase64: String = "",
    headerUsername: String = "",
    unreadCount: Int,
    slipOfDay: SlipWithDetails?,
    upcomingSlips: List<SlipWithDetails>,
    foundingTipsters: List<TipsterEntity>,
    hotTipsters: List<TipsterEntity>,
    napPicks: List<NapPickEntity>,
    quickFixtures: List<CachedFixtureEntity>,
    oddsComparisons: List<OddsComparisonEntity>,
    followedTipsterIds: Set<String>,
    selectedAccaKeys: Set<String>,
    defaultBookmaker: String,
    selectedBookmaker: String,
    selectedLeague: String,
    searchQuery: String,
    onSearchQueryChange: (String) -> Unit,
    onSelectBookmaker: (String) -> Unit,
    onSelectDefaultBookmaker: (String) -> Unit,
    onSelectLeague: (String) -> Unit,
    onOpenSlipDetails: (Long) -> Unit,
    onOpenTipsterProfile: (String) -> Unit,
    onBetOnSlipBookie: (SlipWithDetails, BookmakerInfo) -> Unit,
    onToggleAccaSelection: (AccaSelection) -> Unit,
    onAddAllLegsToAcca: (SlipWithDetails) -> Unit,
    onShareSlip: (SlipWithDetails) -> Unit,
    onToggleLike: (Long) -> Unit,
    onToggleFollow: (String) -> Unit,
    onBellClick: () -> Unit,
    onAvatarClick: () -> Unit,
    onOpenResponsibleGaming: () -> Unit,
    onOpenPrivacy: () -> Unit,
    onOpenTerms: () -> Unit,
    liveStripMatches: List<LiveMatch> = emptyList(),
    onOpenLive: () -> Unit = {},
    onOpenPasteSlip: () -> Unit = {}
) {
    val todayLabel = remember {
        SimpleDateFormat("EEEE, d MMMM yyyy", Locale.UK).format(Date())
    }
    val oddsByFixture = remember(oddsComparisons) { oddsComparisons.groupBy { it.fixtureId } }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(GoBlack),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 168.dp)
    ) {
        item {
            GoldenOddsHeader(
                avatarText = avatarText,
                avatarPhotoBase64 = avatarPhotoBase64,
                headerUsername = headerUsername,
                unreadCount = unreadCount,
                onBellClick = onBellClick,
                onAvatarClick = onAvatarClick
            )
        }

        // Prominent PASTE SLIP / WEKA CODE quick action
        item {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 10.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .border(1.5.dp, GoGold, RoundedCornerShape(14.dp))
                    .testTag("home_paste_slip_button")
                    .clickable(onClick = onOpenPasteSlip),
                color = GoCard,
                shape = RoundedCornerShape(14.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            Brush.horizontalGradient(
                                listOf(GoGoldTintBg, GoCard)
                            )
                        )
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(GoGold),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Filled.ContentPaste,
                                contentDescription = "Paste Slip",
                                tint = GoBlack,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        Column {
                            Text(
                                text = "PASTE SLIP / WEKA CODE",
                                fontFamily = OutfitFamily,
                                fontWeight = FontWeight.Black,
                                fontSize = 14.sp,
                                color = GoGold,
                                letterSpacing = 0.4.sp
                            )
                            Text(
                                text = "View legs, live status & convert to 6 bookies",
                                color = GoMuted,
                                fontSize = 11.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                    Icon(
                        imageVector = Icons.Filled.NorthEast,
                        contentDescription = null,
                        tint = GoGold,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
        }

        // Mini Live Football strip (top 3 live/upcoming matches from ESPN)
        if (liveStripMatches.isNotEmpty()) {
            item {
                Spacer(modifier = Modifier.height(6.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable(onClick = onOpenLive)
                        .padding(vertical = 4.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(8.dp)
                                .clip(CircleShape)
                                .background(if (liveStripMatches.any { it.isLive }) GoGreen else GoGold)
                        )
                        Text(
                            text = if (liveStripMatches.any { it.isLive }) "LIVE FOOTBALL" else "TODAY'S MATCHES",
                            color = GoWhite,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Black,
                            letterSpacing = 0.5.sp
                        )
                    }
                    Text(
                        text = "See All ->",
                        color = GoGold,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    liveStripMatches.take(3).forEach { m ->
                        Surface(
                            modifier = Modifier
                                .width(188.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .border(
                                    1.dp,
                                    if (m.isLive) GoGreen.copy(alpha = 0.6f) else GoBorder,
                                    RoundedCornerShape(12.dp)
                                )
                                .testTag("home_live_strip_card_${m.id}")
                                .clickable(onClick = onOpenLive),
                            color = GoCard,
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Column(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = m.leagueName,
                                        color = GoMuted,
                                        fontSize = 9.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Text(
                                        text = m.badgeLabel,
                                        color = if (m.isLive) GoGreen else GoGold,
                                        fontSize = 9.sp,
                                        fontWeight = FontWeight.Black
                                    )
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "${m.homeShort} vs ${m.awayShort}",
                                        color = GoWhite,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 12.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f)
                                    )
                                    if (m.homeScore != null && m.awayScore != null) {
                                        Text(
                                            text = "${m.homeScore}-${m.awayScore}",
                                            fontFamily = OutfitFamily,
                                            fontWeight = FontWeight.Black,
                                            color = if (m.isLive) GoGreen else GoGold,
                                            fontSize = 13.sp
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))
            }
        }

        // GOLDENODDS Slip of the Day Hero Card
        if (slipOfDay != null) {
            item {
                SlipOfDayHeroCard(
                    slip = slipOfDay,
                    todayLabel = todayLabel,
                    defaultBookmaker = defaultBookmaker,
                    onSelectDefaultBookmaker = onSelectDefaultBookmaker,
                    onOpenDetails = { onOpenSlipDetails(slipOfDay.slip.id) },
                    onAddAllLegs = { onAddAllLegsToAcca(slipOfDay) },
                    onShareSlip = { onShareSlip(slipOfDay) },
                    onBetOnBookie = { b -> onBetOnSlipBookie(slipOfDay, b) }
                )
            }
        }

        // NAP of the Day (Magazi NAP, Nelly NAP, AI NAP)
        if (napPicks.isNotEmpty()) {
            item {
                Spacer(modifier = Modifier.height(20.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Filled.Star, contentDescription = null, tint = GoGold, modifier = Modifier.size(20.dp))
                    Text(
                        text = "NAP of the Day",
                        style = MaterialTheme.typography.headlineMedium,
                        color = GoGold
                    )
                    BadgeTag("BEST BET", textColor = GoBlack, backgroundColor = GoGold)
                }
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "Each tipster's single strongest pick today — tap to add straight to My Acca.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = GoMuted
                )
                Spacer(modifier = Modifier.height(10.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    napPicks.forEach { nap ->
                        val accaKey = AccaSelection.key(nap.fixtureId, nap.market, nap.selection)
                        val isAdded = accaKey in selectedAccaKeys
                        NapPickCard(
                            nap = nap,
                            isAdded = isAdded,
                            onAddToAcca = {
                                onToggleAccaSelection(
                                    AccaSelection(
                                        id = accaKey,
                                        fixtureId = nap.fixtureId,
                                        matchLabel = "${nap.home} vs ${nap.away}",
                                        league = nap.league,
                                        market = nap.market,
                                        selection = nap.selection,
                                        odds = nap.odds,
                                        kickoff = nap.kickoff
                                    )
                                )
                            },
                            onOpenTipster = { onOpenTipsterProfile(nap.tipsterId) }
                        )
                    }
                }
            }
        }

        // 🔥 Hot Tipsters Today
        if (hotTipsters.isNotEmpty()) {
            item {
                Spacer(modifier = Modifier.height(20.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Filled.LocalFireDepartment, contentDescription = null, tint = GoGold, modifier = Modifier.size(22.dp))
                    Text(
                        text = "Hot Tipsters Today",
                        style = MaterialTheme.typography.headlineMedium,
                        color = GoWhite
                    )
                    BadgeTag("7D PROFIT", textColor = GoGreen)
                }
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "Ranked by last 7 days profit units and live winning streak.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = GoMuted
                )
                Spacer(modifier = Modifier.height(10.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    hotTipsters.forEach { tipster ->
                        HotTipsterCard(
                            tipster = tipster,
                            isFollowing = tipster.id in followedTipsterIds,
                            onToggleFollow = { onToggleFollow(tipster.id) },
                            onViewTips = { onOpenTipsterProfile(tipster.id) }
                        )
                    }
                }
            }
        }

        // OLBG Quick Odds — Tap any button to add to My Acca
        if (quickFixtures.isNotEmpty()) {
            item {
                Spacer(modifier = Modifier.height(20.dp))
                Text(
                    text = "Quick Odds · Build My Acca",
                    style = MaterialTheme.typography.headlineMedium,
                    color = GoWhite
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "Tap 1, X, 2, O2.5, U2.5, BTTS Yes or BTTS No — turns gold when added.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = GoMuted
                )
                Spacer(modifier = Modifier.height(10.dp))
            }
            items(quickFixtures.take(4), key = { "qo_${it.fixtureId}" }) { fx ->
                val bestOddsRow = oddsByFixture[fx.fixtureId]?.firstOrNull()
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 5.dp)
                        .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                    color = GoCard,
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "${fx.home} vs ${fx.away}",
                                    color = GoWhite,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${fx.league} · ${fx.kickoff}",
                                    color = GoMuted,
                                    fontSize = 11.sp
                                )
                            }
                            if (fx.status == "LIVE") {
                                BadgeTag("● ${fx.minute.ifBlank { "LIVE" }}", textColor = GoGold)
                            } else if (bestOddsRow != null) {
                                BadgeTag("LIVE ODDS - ${bestOddsRow.bookmaker.uppercase()}", textColor = GoGreen)
                            } else {
                                BadgeTag("ESTIMATED · FORM", textColor = GoMuted)
                            }
                        }
                        Spacer(modifier = Modifier.height(10.dp))
                        MatchOddsGrid(
                            fixtureId = fx.fixtureId,
                            matchLabel = "${fx.home} vs ${fx.away}",
                            league = fx.league,
                            kickoff = fx.kickoff,
                            oddsRow = bestOddsRow,
                            probHome = fx.probHome,
                            probDraw = fx.probDraw,
                            probAway = fx.probAway,
                            selectedKeys = selectedAccaKeys,
                            onToggleSelection = onToggleAccaSelection
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = if (bestOddsRow != null) {
                                "Odds by ${bestOddsRow.bookmaker} · Odds for analysis only, check bookmaker before betting"
                            } else {
                                "Estimated Odds - Based on Form · Odds for analysis only, check bookmaker before betting"
                            },
                            color = GoMuted,
                            fontSize = 10.sp
                        )
                    }
                }
            }
        }

        // Founding Tipsters
        item {
            Spacer(modifier = Modifier.height(20.dp))
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = "Founding Tipsters",
                    style = MaterialTheme.typography.headlineMedium,
                    color = GoGold
                )
                BadgeTag(text = "● VERIFIED TRACK RECORD", textColor = GoGreen)
            }
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "Coaches #1 and #2 vetted on Tanzanian Premier League 1-unit flat stake ROI",
                style = MaterialTheme.typography.bodyMedium,
                color = GoMuted
            )
            Spacer(modifier = Modifier.height(10.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                foundingTipsters.forEachIndexed { idx, tipster ->
                    FoundingTipsterCard(
                        rank = idx + 1,
                        tipster = tipster,
                        isFollowing = tipster.id in followedTipsterIds,
                        onToggleFollow = { onToggleFollow(tipster.id) },
                        onOpenProfile = { onOpenTipsterProfile(tipster.id) }
                    )
                }
            }
        }

        // Search + Bookmaker Filter Pills
        item {
            Spacer(modifier = Modifier.height(16.dp))
            OutlinedTextField(
                value = searchQuery,
                onValueChange = onSearchQueryChange,
                placeholder = { Text("Search team, tipster, slip, or league...", color = GoMuted, fontSize = 13.sp) },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = "Search slips", tint = GoGold) },
                trailingIcon = {
                    if (searchQuery.isNotEmpty()) {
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
                    .testTag("home_search_input")
            )
            Spacer(modifier = Modifier.height(12.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                BOOKMAKER_FILTERS.forEach { bookie ->
                    FilterPillButton(
                        text = bookie,
                        selected = selectedBookmaker == bookie,
                        onClick = { onSelectBookmaker(bookie) }
                    )
                }
            }
        }

        // League Filter Pills
        item {
            Spacer(modifier = Modifier.height(10.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                LEAGUES_LIST.forEachIndexed { idx, league ->
                    val label = if (idx == 0) "All Football Leagues" else league
                    FilterPillButton(
                        text = label,
                        selected = selectedLeague == league,
                        onClick = { onSelectLeague(league) }
                    )
                }
            }
        }

        // Upcoming Slips Heading
        item {
            Spacer(modifier = Modifier.height(18.dp))
            Text(
                text = buildAnnotatedString {
                    withStyle(SpanStyle(color = GoWhite, fontWeight = FontWeight.ExtraBold)) {
                        append("Upcoming Slips ")
                    }
                    withStyle(SpanStyle(color = GoMuted, fontWeight = FontWeight.Normal, fontSize = 14.sp)) {
                        append("(${upcomingSlips.size} active)")
                    }
                },
                style = MaterialTheme.typography.headlineMedium
            )
            Spacer(modifier = Modifier.height(6.dp))
        }

        if (upcomingSlips.isEmpty()) {
            item {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 8.dp)
                        .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                    color = GoCard,
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(
                            imageVector = Icons.Filled.SportsSoccer,
                            contentDescription = null,
                            tint = GoGold,
                            modifier = Modifier.size(32.dp)
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Text("No slips match this filter yet.", color = GoWhite, fontWeight = FontWeight.Bold)
                        Spacer(modifier = Modifier.height(4.dp))
                        Text("Tap All Football Leagues to see all active slips.", color = GoMuted, fontSize = 12.sp)
                    }
                }
            }
        } else {
            items(upcomingSlips, key = { it.slip.id }) { item ->
                UpcomingSlipCard(
                    item = item,
                    defaultBookmaker = defaultBookmaker,
                    isFollowingTipster = item.slip.tipsterId in followedTipsterIds,
                    onOpenDetails = { onOpenSlipDetails(item.slip.id) },
                    onSelectBookmaker = onSelectDefaultBookmaker,
                    onBetOnBookie = { b -> onBetOnSlipBookie(item, b) },
                    onAddAllLegsToAcca = { onAddAllLegsToAcca(item) },
                    onToggleFollow = { onToggleFollow(item.slip.tipsterId) },
                    onShareSlip = { onShareSlip(item) },
                    onToggleLike = { onToggleLike(item.slip.id) }
                )
            }
        }

        item {
            ResponsibleGamingBanner(
                onOpenResponsibleGaming = onOpenResponsibleGaming,
                onOpenPrivacy = onOpenPrivacy,
                onOpenTerms = onOpenTerms
            )
        }
    }
}

@Composable
private fun SlipOfDayHeroCard(
    slip: SlipWithDetails,
    todayLabel: String,
    defaultBookmaker: String,
    onSelectDefaultBookmaker: (String) -> Unit,
    onOpenDetails: () -> Unit,
    onAddAllLegs: () -> Unit,
    onShareSlip: () -> Unit,
    onBetOnBookie: (BookmakerInfo) -> Unit
) {
    val returnTzs = Math.round(2000.0 * slip.slip.totalOdds)
    val availableBookieNames = slip.availableBookmakerCodes().map { it.first.name }.toSet()

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(
                Brush.verticalGradient(
                    colors = listOf(GoGoldTintBg, GoCard)
                )
            )
            .border(2.dp, GoGold, RoundedCornerShape(16.dp))
            .testTag("slip_of_day_card")
            .clickable(onClick = onOpenDetails)
            .padding(16.dp)
    ) {
        Column {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    CrownGlyph(color = GoGold, size = 14.dp)
                    Text(
                        text = "GOLDENODDS OFFICIAL",
                        color = GoGold,
                        fontWeight = FontWeight.Black,
                        fontSize = 12.sp,
                        letterSpacing = 0.5.sp
                    )
                }
                if (slip.slip.status != "PENDING") {
                    StatusBadge(slip.slip.status)
                } else {
                    BadgeTag(text = "● TODAY", textColor = GoGreen)
                }
            }

            Spacer(modifier = Modifier.height(10.dp))
            Text(
                text = "GOLDENODDS Slip of the Day",
                fontFamily = OutfitFamily,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 22.sp,
                color = GoWhite
            )
            Text(
                text = "Made by GOLDENODDS for $todayLabel",
                style = MaterialTheme.typography.bodyMedium,
                color = GoMuted
            )

            Spacer(modifier = Modifier.height(12.dp))
            slip.legs.forEachIndexed { idx, leg ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(GoCardInner)
                        .padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "${idx + 1}. ${leg.home} vs ${leg.away}",
                            color = GoWhite,
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "${leg.league} · ${leg.selection}",
                            color = GoMuted,
                            fontSize = 12.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "%.2f".format(leg.odds),
                        fontFamily = OutfitFamily,
                        fontWeight = FontWeight.Black,
                        fontSize = 18.sp,
                        color = GoGold
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(GoCardInner)
                    .padding(13.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("TOTAL ODDS", color = GoMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    Text(
                        text = "%.2f".format(slip.slip.totalOdds),
                        fontFamily = OutfitFamily,
                        fontWeight = FontWeight.Black,
                        fontSize = 26.sp,
                        color = GoGold
                    )
                }
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("LEGS", color = GoMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "${slip.legs.size} Matches",
                        color = GoWhite,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 14.sp
                    )
                }
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("STAKE TZS 2,000", color = GoMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "TZS ${"%,d".format(returnTzs)}",
                        color = GoGreen,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 14.sp
                    )
                }
            }

            Spacer(modifier = Modifier.height(12.dp))
            ChooseBookieSection(
                defaultBookmaker = defaultBookmaker,
                totalOdds = slip.slip.totalOdds,
                availableBookieNames = availableBookieNames,
                onSelectBookmaker = onSelectDefaultBookmaker,
                onBetNow = onBetOnBookie
            )
            Spacer(modifier = Modifier.height(10.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onAddAllLegs,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("add_all_day_legs_button"),
                    shape = RoundedCornerShape(12.dp),
                    border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                        .copy(brush = SolidColor(GoGoldBorder)),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = GoCardInner,
                        contentColor = GoGold
                    )
                ) {
                    Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Add to My Acca", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp, maxLines = 1)
                }

                Button(
                    onClick = onShareSlip,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("share_slip_day_button"),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = GoCardInner,
                        contentColor = GoWhite
                    )
                ) {
                    Icon(Icons.Filled.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("WhatsApp", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp, maxLines = 1)
                }
            }
        }
    }
}

@Composable
private fun NapPickCard(
    nap: NapPickEntity,
    isAdded: Boolean,
    onAddToAcca: () -> Unit,
    onOpenTipster: () -> Unit
) {
    Surface(
        modifier = Modifier
            .width(248.dp)
            .clip(RoundedCornerShape(16.dp))
            .border(
                width = 1.5.dp,
                color = if (nap.isAi) GoGreenBorder else GoGold,
                shape = RoundedCornerShape(16.dp)
            )
            .clickable(onClick = onOpenTipster),
        color = GoCard,
        shape = RoundedCornerShape(16.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                BadgeTag(
                    text = "★ ${nap.label.uppercase()}",
                    textColor = if (nap.isAi) GoGreen else GoBlack,
                    backgroundColor = if (nap.isAi) GoGreenBg else GoGold
                )
                Text(
                    text = "%.2f".format(nap.odds),
                    fontFamily = OutfitFamily,
                    fontWeight = FontWeight.Black,
                    fontSize = 20.sp,
                    color = GoGold
                )
            }
            Spacer(modifier = Modifier.height(10.dp))
            Text(
                text = "${nap.home} vs ${nap.away}",
                color = GoWhite,
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = "${nap.league} · ${nap.selection}",
                color = GoGold,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold
            )
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = nap.confidenceNote,
                color = GoMuted,
                fontSize = 11.sp,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(modifier = Modifier.height(10.dp))
            Button(
                onClick = onAddToAcca,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp),
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (isAdded) GoGreenBg else GoGold,
                    contentColor = if (isAdded) GoGreen else GoBlack
                )
            ) {
                Icon(
                    imageVector = if (isAdded) Icons.Filled.Check else Icons.Filled.Add,
                    contentDescription = null,
                    modifier = Modifier.size(16.dp)
                )
                Spacer(modifier = Modifier.width(4.dp))
                Text(
                    text = if (isAdded) "In My Acca" else "Add to My Acca",
                    fontWeight = FontWeight.Black,
                    fontSize = 12.sp
                )
            }
        }
    }
}

@Composable
private fun HotTipsterCard(
    tipster: TipsterEntity,
    isFollowing: Boolean,
    onToggleFollow: () -> Unit,
    onViewTips: () -> Unit
) {
    Surface(
        modifier = Modifier
            .width(244.dp)
            .clip(RoundedCornerShape(16.dp))
            .border(1.dp, if (tipster.isAi) GoGreenBorder else GoGoldBorder, RoundedCornerShape(16.dp))
            .clickable(onClick = onViewTips),
        color = GoCardAlt,
        shape = RoundedCornerShape(16.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .background(if (tipster.isAi) GoGreenBg else GoGoldAvatar)
                        .border(1.dp, if (tipster.isAi) GoGreen else GoGold, CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    val initials = tipster.name.split(" ")
                        .filter { it.isNotBlank() && it != "Coach" }
                        .take(2)
                        .joinToString("") { it.take(1) }
                        .uppercase()
                        .ifBlank { "GO" }
                    Text(initials, color = GoWhite, fontWeight = FontWeight.Black, fontSize = 13.sp)
                }
                Spacer(modifier = Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = tipster.name,
                        color = GoWhite,
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "${if (tipster.weeklyProfit >= 0) "+" else ""}${"%.1f".format(tipster.weeklyProfit)}u (7d)",
                        color = if (tipster.weeklyProfit >= 0) GoGreen else GoGold,
                        fontWeight = FontWeight.Black,
                        fontSize = 12.sp
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                StreakRow(streak = tipster.streak)
                Text(
                    text = "${tipster.followersCount} followers",
                    color = GoMuted,
                    fontSize = 10.sp
                )
            }

            Spacer(modifier = Modifier.height(10.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(GoCardInner)
                    .padding(10.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text("ROI", color = GoMuted, fontSize = 10.sp)
                    Text(
                        "${if (tipster.roi >= 0) "+" else ""}${"%.1f".format(tipster.roi)}%",
                        color = GoGreen,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 13.sp
                    )
                }
                Column {
                    Text("HIT", color = GoMuted, fontSize = 10.sp)
                    Text("${tipster.hitRate}%", color = GoWhite, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
                }
                Column {
                    Text("7D", color = GoMuted, fontSize = 10.sp)
                    Text(
                        "${if (tipster.weeklyProfit >= 0) "+" else ""}${"%.1f".format(tipster.weeklyProfit)}u",
                        color = GoGold,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 13.sp
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .minimumInteractiveComponentSize()
                        .height(38.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (isFollowing) GoGreenBg else GoCardInner)
                        .border(1.dp, if (isFollowing) GoGreen else GoBorderCode, RoundedCornerShape(10.dp))
                        .clickable(onClick = onToggleFollow),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        if (isFollowing) "Following" else "Follow",
                        color = if (isFollowing) GoGreen else GoWhite,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp
                    )
                }
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .minimumInteractiveComponentSize()
                        .height(38.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(GoGold)
                        .clickable(onClick = onViewTips),
                    contentAlignment = Alignment.Center
                ) {
                    Text("View Tips", color = GoBlack, fontWeight = FontWeight.Black, fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
private fun FoundingTipsterCard(
    rank: Int,
    tipster: TipsterEntity,
    isFollowing: Boolean,
    onToggleFollow: () -> Unit,
    onOpenProfile: () -> Unit
) {
    Surface(
        modifier = Modifier
            .width(230.dp)
            .clip(RoundedCornerShape(14.dp))
            .border(1.dp, GoGoldBorder, RoundedCornerShape(14.dp))
            .clickable(onClick = onOpenProfile),
        color = GoCardAlt,
        shape = RoundedCornerShape(14.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(
                text = buildAnnotatedString {
                    withStyle(SpanStyle(color = GoGold, fontWeight = FontWeight.Black)) {
                        append("#$rank ")
                    }
                    withStyle(SpanStyle(color = GoWhite, fontWeight = FontWeight.Bold)) {
                        append(tipster.name)
                    }
                },
                fontSize = 14.sp,
                maxLines = 2
            )
            Text(text = tipster.title, color = GoGold, fontSize = 12.sp)
            Spacer(modifier = Modifier.height(10.dp))
            Box(
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .height(34.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(if (isFollowing) GoGold else GoCardInner)
                    .border(1.dp, GoGoldBorder, RoundedCornerShape(8.dp))
                    .clickable(onClick = onToggleFollow)
                    .padding(horizontal = 12.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = if (isFollowing) "Following" else "+ Follow",
                    color = if (isFollowing) GoBlack else GoGold,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold
                )
            }
            Spacer(modifier = Modifier.height(12.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(GoCardInner)
                    .padding(10.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text("ROI", color = GoMuted, fontSize = 10.sp)
                    Text(
                        text = "${if (tipster.roi >= 0) "+" else ""}${"%.1f".format(tipster.roi)}%",
                        color = GoGreen,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 13.sp
                    )
                }
                Column {
                    Text("HIT RATE", color = GoMuted, fontSize = 10.sp)
                    Text(
                        text = "${tipster.hitRate}%",
                        color = GoWhite,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 13.sp
                    )
                }
                Column {
                    Text("SETTLED", color = GoMuted, fontSize = 10.sp)
                    Text(
                        text = tipster.settled.toString(),
                        color = GoWhite,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 13.sp
                    )
                }
            }
        }
    }
}

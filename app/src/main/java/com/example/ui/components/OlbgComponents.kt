package com.example.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BookmarkAdd
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.NorthEast
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.local.OddsComparisonEntity
import com.example.data.model.AccaSelection
import com.example.data.model.BOOKIES
import com.example.data.model.BookieLaunchDialogState
import com.example.data.model.BookmakerInfo
import com.example.data.model.QuickOddsOption
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoBorder
import com.example.ui.theme.GoBorderCode
import com.example.ui.theme.GoBorderStrong
import com.example.ui.theme.GoCard
import com.example.ui.theme.GoCardAlt
import com.example.ui.theme.GoCardInner
import com.example.ui.theme.GoGold
import com.example.ui.theme.GoGoldBorder
import com.example.ui.theme.GoGoldSelectedBg
import com.example.ui.theme.GoGreen
import com.example.ui.theme.GoGreenBg
import com.example.ui.theme.GoMuted
import com.example.ui.theme.GoPillBg
import com.example.ui.theme.GoRed
import com.example.ui.theme.GoWhite
import com.example.ui.theme.OutfitFamily

/**
 * Clickable OLBG-style odds button. Turns solid GOLD when selected in My Acca.
 */
@Composable
fun OddsChipButton(
    label: String,
    odds: Double,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .minimumInteractiveComponentSize()
            .clip(RoundedCornerShape(10.dp))
            .background(if (selected) GoGold else GoCardInner)
            .border(
                width = 1.dp,
                color = if (selected) GoGold else GoBorderCode,
                shape = RoundedCornerShape(10.dp)
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 7.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Text(
            text = label,
            fontSize = 10.sp,
            fontWeight = FontWeight.Bold,
            color = if (selected) GoBlack.copy(alpha = 0.78f) else GoMuted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = "%.2f".format(odds),
            fontFamily = OutfitFamily,
            fontSize = 14.sp,
            fontWeight = FontWeight.Black,
            color = if (selected) GoBlack else GoGold,
            maxLines = 1
        )
    }
}

/**
 * Full OLBG selection strip for a match: 1, X, 2, Over 2.5, Under 2.5, BTTS Yes, BTTS No.
 */
@Composable
fun MatchOddsGrid(
    fixtureId: String,
    matchLabel: String,
    league: String,
    kickoff: String,
    oddsRow: OddsComparisonEntity?,
    probHome: Int,
    probDraw: Int,
    probAway: Int,
    selectedKeys: Set<String>,
    onToggleSelection: (AccaSelection) -> Unit
) {
    val (homeTeam, awayTeam) = com.example.data.remote.TeamRatings.splitMatchLabel(matchLabel)
    val est = remember(homeTeam, awayTeam, league) {
        com.example.data.remote.TeamRatings.estimateMatchOdds(homeTeam, awayTeam, league)
    }
    val hOdds = oddsRow?.homeOdds ?: est.homeOdds
    val dOdds = oddsRow?.drawOdds ?: est.drawOdds
    val aOdds = oddsRow?.awayOdds ?: est.awayOdds
    val o25 = oddsRow?.over25Odds ?: est.over25Odds
    val u25 = oddsRow?.under25Odds ?: est.under25Odds
    val bYes = oddsRow?.bttsYesOdds ?: est.bttsYesOdds
    val bNo = oddsRow?.bttsNoOdds ?: est.bttsNoOdds

    val row1 = listOf(
        QuickOddsOption("1X2", "1", "1", hOdds),
        QuickOddsOption("1X2", "X", "X", dOdds),
        QuickOddsOption("1X2", "2", "2", aOdds)
    )
    val row2 = listOf(
        QuickOddsOption("Goals 2.5", "O2.5", "Over 2.5", o25),
        QuickOddsOption("Goals 2.5", "U2.5", "Under 2.5", u25),
        QuickOddsOption("BTTS", "BTTS Y", "BTTS Yes", bYes),
        QuickOddsOption("BTTS", "BTTS N", "BTTS No", bNo)
    )

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            row1.forEach { opt ->
                val key = AccaSelection.key(fixtureId, opt.market, opt.selection)
                OddsChipButton(
                    label = opt.shortLabel,
                    odds = opt.odds,
                    selected = key in selectedKeys,
                    onClick = {
                        onToggleSelection(
                            AccaSelection(
                                id = key,
                                fixtureId = fixtureId,
                                matchLabel = matchLabel,
                                league = league,
                                market = opt.market,
                                selection = opt.selection,
                                odds = opt.odds,
                                kickoff = kickoff
                            )
                        )
                    },
                    modifier = Modifier.weight(1f)
                )
            }
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            row2.forEach { opt ->
                val key = AccaSelection.key(fixtureId, opt.market, opt.selection)
                OddsChipButton(
                    label = opt.shortLabel,
                    odds = opt.odds,
                    selected = key in selectedKeys,
                    onClick = {
                        onToggleSelection(
                            AccaSelection(
                                id = key,
                                fixtureId = fixtureId,
                                matchLabel = matchLabel,
                                league = league,
                                market = opt.market,
                                selection = opt.selection,
                                odds = opt.odds,
                                kickoff = kickoff
                            )
                        )
                    },
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}

private fun probabilityToOdds(prob: Int): Double {
    val p = prob.coerceIn(10, 88) / 100.0
    val raw = (0.94 / p).coerceIn(1.12, 9.50)
    return Math.round(raw * 100.0) / 100.0
}

/**
 * "Choose Bookie to Bet" selector grid + single big gold BET ON {BOOKIE} @ {ODDS} CTA button.
 * Strictly displays the 6 supported bookmakers (SportyBet TZ Direct Link + 5 Auto Load bookies).
 */
@Composable
fun ChooseBookieSection(
    defaultBookmaker: String,
    totalOdds: Double,
    availableBookieNames: Set<String>? = null, // null means all bookies eligible (e.g. My Acca)
    isBookingLoading: Boolean = false,
    bookingStatusText: String? = null,
    onSelectBookmaker: (String) -> Unit,
    onBetNow: (BookmakerInfo) -> Unit
) {
    val selectedInfo = BOOKIES.firstOrNull {
        it.name.equals(defaultBookmaker, ignoreCase = true) ||
            it.shortLabel.equals(defaultBookmaker, ignoreCase = true)
    } ?: BOOKIES.first()
    val hasCode = availableBookieNames == null || selectedInfo.name in availableBookieNames

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Choose Bookie to Bet",
                color = GoWhite,
                fontWeight = FontWeight.Bold,
                fontSize = 12.sp
            )
            Text(
                text = "Default: ${selectedInfo.name}",
                color = GoGold,
                fontWeight = FontWeight.SemiBold,
                fontSize = 11.sp
            )
        }

        // 2x3 grid of the 6 supported bookies with initial badge + Direct Link / Auto Load badge
        BOOKIES.chunked(3).forEach { triple ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                triple.forEach { b ->
                    val isSelected = b.name.equals(selectedInfo.name, ignoreCase = true)
                    val available = availableBookieNames == null || b.name in availableBookieNames
                    val badgeColor = if (b.supportsDirectShareLink) GoGreen else GoGold
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .minimumInteractiveComponentSize()
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (isSelected) GoGoldSelectedBg else GoCardInner)
                            .border(
                                width = if (isSelected) 1.5.dp else 1.dp,
                                color = when {
                                    isSelected -> GoGold
                                    !available -> GoBorder
                                    else -> GoBorderCode
                                },
                                shape = RoundedCornerShape(10.dp)
                            )
                            .clickable(enabled = !isBookingLoading) { onSelectBookmaker(b.name) }
                            .padding(horizontal = 6.dp, vertical = 8.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(26.dp)
                                    .clip(CircleShape)
                                    .background(if (isSelected) GoGold else GoCardAlt)
                                    .border(1.dp, if (isSelected) GoGold else GoBorderCode, CircleShape),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = b.shortPrefix,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Black,
                                    color = if (isSelected) GoBlack else GoGold
                                )
                            }
                            Text(
                                text = b.name,
                                fontSize = 11.sp,
                                fontWeight = if (isSelected) FontWeight.Black else FontWeight.Bold,
                                color = when {
                                    isSelected -> GoGold
                                    !available -> GoMuted
                                    else -> GoWhite
                                },
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .background(
                                        if (available) badgeColor.copy(alpha = 0.14f) else GoCardAlt
                                    )
                                    .padding(horizontal = 5.dp, vertical = 2.dp)
                            ) {
                                Text(
                                    text = if (availableBookieNames != null && available) {
                                        "● ${b.badgeLabel}"
                                    } else {
                                        b.badgeLabel
                                    },
                                    fontSize = 8.sp,
                                    color = if (available) badgeColor else GoMuted,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1
                                )
                            }
                        }
                    }
                }
            }
        }

        Button(
            onClick = { onBetNow(selectedInfo) },
            enabled = !isBookingLoading,
            modifier = Modifier
                .fillMaxWidth()
                .height(50.dp)
                .testTag("bet_on_default_bookie_button"),
            shape = RoundedCornerShape(12.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = if (hasCode) GoGold else GoCardInner,
                contentColor = if (hasCode) GoBlack else GoGold,
                disabledContainerColor = GoGold.copy(alpha = 0.65f),
                disabledContentColor = GoBlack
            )
        ) {
            if (isBookingLoading) {
                CircularProgressIndicator(
                    color = GoBlack,
                    modifier = Modifier.size(16.dp),
                    strokeWidth = 2.dp
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                    text = bookingStatusText ?: "Creating your slip on ${selectedInfo.name}...",
                    fontFamily = OutfitFamily,
                    fontWeight = FontWeight.Bold,
                    fontSize = 13.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            } else {
                Text(
                    text = "BET ON ${selectedInfo.name} @ ${"%.2f".format(totalOdds)}",
                    fontFamily = OutfitFamily,
                    fontWeight = FontWeight.Black,
                    fontSize = 15.sp,
                    maxLines = 1
                )
                Spacer(modifier = Modifier.width(6.dp))
                Icon(
                    imageVector = Icons.Filled.NorthEast,
                    contentDescription = null,
                    modifier = Modifier.size(16.dp)
                )
            }
        }
    }
}

/**
 * Popup shown before opening a bookmaker — zero manual copy needed!
 */
@Composable
fun BookieLaunchInstructionDialog(
    state: BookieLaunchDialogState,
    onDismiss: () -> Unit,
    onOpenBookie: (BookmakerInfo, String?) -> Unit,
    onSwitchAndOpen: (BookmakerInfo, String) -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = GoCard,
        title = {
            Text(
                text = when {
                    state.code != null -> "Ready for ${state.bookmaker.name}"
                    state.accaSummaryCopied -> "Acca Copied for ${state.bookmaker.name}"
                    else -> "Code Unavailable"
                },
                color = if (state.code != null || state.accaSummaryCopied) GoGold else GoRed,
                fontFamily = OutfitFamily,
                fontWeight = FontWeight.Black
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (state.code != null) {
                    val instructionText = if (state.bookmaker.supportsDirectShareLink) {
                        "Slip ready (${state.code}) copied automatically! Tap Open Now to load it directly on ${state.bookmaker.name} via share link, or paste it in the booking code box."
                    } else {
                        "Slip ready, paste code in booking code box: ${state.code} is already copied for ${state.bookmaker.name}."
                    }
                    Text(
                        text = instructionText,
                        color = GoWhite,
                        fontSize = 14.sp
                    )
                    Surface(
                        color = GoGreenBg,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, GoGreen.copy(alpha = 0.4f), RoundedCornerShape(10.dp))
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(
                                    text = "${state.bookmaker.name} · ${state.code}",
                                    color = GoGreen,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = if (state.autoLoaded) "Auto-loaded · ${"%.2f".format(state.odds)}x" else "${state.bookmaker.badgeLabel} · ${"%.2f".format(state.odds)}x",
                                    color = GoMuted,
                                    fontSize = 11.sp
                                )
                            }
                            Icon(Icons.Filled.Check, contentDescription = null, tint = GoGreen, modifier = Modifier.size(18.dp))
                        }
                    }
                } else if (state.accaSummaryCopied) {
                    Text(
                        text = "Code copied! Your selections and total odds (${"%.2f".format(state.odds)}x) are copied to your clipboard — open ${state.bookmaker.name} to place your slip.",
                        color = GoWhite,
                        fontSize = 14.sp
                    )
                    Surface(
                        color = GoGreenBg,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, GoGreen.copy(alpha = 0.4f), RoundedCornerShape(10.dp))
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Slip Copied", color = GoGreen, fontWeight = FontWeight.Bold)
                            Icon(Icons.Filled.Check, contentDescription = null, tint = GoGreen, modifier = Modifier.size(18.dp))
                        }
                    }
                } else {
                    val firstAlt = state.availableBookies.firstOrNull()?.first?.name ?: "SportyBet TZ"
                    Text(
                        text = "Code not available for ${state.bookmaker.name}, try $firstAlt.",
                        color = GoWhite,
                        fontSize = 14.sp
                    )
                    if (state.availableBookies.isNotEmpty()) {
                        Text(
                            text = "Available bookies for this slip:",
                            color = GoMuted,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            state.availableBookies.forEach { (altInfo, altCode) ->
                                Box(
                                    modifier = Modifier
                                        .minimumInteractiveComponentSize()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(GoGoldSelectedBg)
                                        .border(1.dp, GoGold, RoundedCornerShape(10.dp))
                                        .clickable { onSwitchAndOpen(altInfo, altCode) }
                                        .padding(horizontal = 12.dp, vertical = 8.dp)
                                ) {
                                    Text(
                                        text = altInfo.name,
                                        color = GoGold,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 12.sp
                                    )
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            if (state.code != null || state.accaSummaryCopied) {
                Button(
                    onClick = { onOpenBookie(state.bookmaker, state.code) },
                    colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text("Open Now", fontWeight = FontWeight.Black)
                }
            } else {
                TextButton(onClick = onDismiss) {
                    Text("OK", color = GoGold, fontWeight = FontWeight.Bold)
                }
            }
        },
        dismissButton = {
            if (state.code != null || state.accaSummaryCopied) {
                TextButton(onClick = onDismiss) {
                    Text("Cancel", color = GoMuted)
                }
            }
        }
    )
}

/**
 * Floating gold My Acca pill right above the bottom floating nav bar.
 */
@Composable
fun FloatingMyAccaBar(
    count: Int,
    totalOdds: Double,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    if (count <= 0) return
    Box(
        modifier = modifier
            .widthIn(max = 460.dp)
            .fillMaxWidth()
            .padding(horizontal = 20.dp)
            .clip(RoundedCornerShape(28.dp))
            .background(
                Brush.horizontalGradient(
                    listOf(GoGold, Color(0xFFE0A922))
                )
            )
            .border(1.5.dp, GoBlack, RoundedCornerShape(28.dp))
            .testTag("floating_my_acca_bar")
            .clickable(onClick = onClick)
            .padding(horizontal = 18.dp, vertical = 12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "My Acca ($count) - Odds ${"%.2f".format(totalOdds)}",
                fontFamily = OutfitFamily,
                fontWeight = FontWeight.Black,
                fontSize = 15.sp,
                color = GoBlack
            )
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(12.dp))
                    .background(GoBlack)
                    .padding(horizontal = 10.dp, vertical = 4.dp)
            ) {
                Text("OPEN", color = GoGold, fontSize = 10.sp, fontWeight = FontWeight.Black)
            }
        }
    }
}

/**
 * OLBG-style bottom betslip drawer for MY ACCA.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MyAccaBottomSheet(
    selections: List<AccaSelection>,
    stakeTzs: Long,
    defaultBookmaker: String,
    isSignedIn: Boolean,
    isBookingLoading: Boolean = false,
    bookingStatusText: String? = null,
    onDismiss: () -> Unit,
    onRemoveLeg: (String) -> Unit,
    onClearAll: () -> Unit,
    onStakeChange: (Long) -> Unit,
    onSelectBookmaker: (String) -> Unit,
    onBetNow: (BookmakerInfo, Double) -> Unit,
    onSaveAcca: (String) -> Unit,
    onShareAcca: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val totalOdds = remember(selections) { selections.fold(1.0) { acc, s -> acc * s.odds } }
    val potentialReturn = Math.round(stakeTzs * totalOdds)
    var stakeInput by remember(stakeTzs) { mutableStateOf(stakeTzs.toString()) }
    var accaTitle by remember { mutableStateOf("") }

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
                Column {
                    Text(
                        text = "MY ACCA (${selections.size})",
                        fontFamily = OutfitFamily,
                        fontWeight = FontWeight.Black,
                        fontSize = 20.sp,
                        color = GoGold
                    )
                    Text(
                        text = "Build your slip & pick your bookie",
                        color = GoMuted,
                        fontSize = 12.sp
                    )
                }
                TextButton(onClick = onClearAll) {
                    Icon(Icons.Filled.DeleteOutline, contentDescription = null, tint = GoRed, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Clear All", color = GoRed, fontWeight = FontWeight.Bold)
                }
            }

            if (selections.isEmpty()) {
                Surface(
                    color = GoCardInner,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = "Tap any odds button (1, X, 2, Over/Under 2.5, BTTS) or 'Add All Legs to My Acca' to build your betslip.",
                        color = GoMuted,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(24.dp)
                    )
                }
            } else {
                selections.forEach { leg ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(GoCardInner)
                            .border(1.dp, GoBorder, RoundedCornerShape(12.dp))
                            .padding(start = 12.dp, end = 4.dp, top = 8.dp, bottom = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = leg.matchLabel,
                                color = GoWhite,
                                fontWeight = FontWeight.Bold,
                                fontSize = 13.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "${leg.market} · ${leg.selection}",
                                color = GoGold,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                        Text(
                            text = "%.2f".format(leg.odds),
                            fontFamily = OutfitFamily,
                            fontWeight = FontWeight.Black,
                            fontSize = 16.sp,
                            color = GoGold,
                            modifier = Modifier.padding(horizontal = 6.dp)
                        )
                        IconButton(onClick = { onRemoveLeg(leg.id) }) {
                            Icon(Icons.Filled.Close, contentDescription = "Remove leg", tint = GoMuted, modifier = Modifier.size(18.dp))
                        }
                    }
                }

                // Stake & Return Summary
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(GoCardAlt)
                        .border(1.dp, GoGoldBorder, RoundedCornerShape(12.dp))
                        .padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("TOTAL ODDS", color = GoMuted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                        Text(
                            text = "%.2f".format(totalOdds),
                            fontFamily = OutfitFamily,
                            fontWeight = FontWeight.Black,
                            fontSize = 26.sp,
                            color = GoGold
                        )
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text("POTENTIAL RETURN", color = GoMuted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                        Text(
                            text = "TZS ${"%,d".format(potentialReturn)}",
                            fontFamily = OutfitFamily,
                            fontWeight = FontWeight.Black,
                            fontSize = 20.sp,
                            color = GoGreen
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = stakeInput,
                        onValueChange = { raw ->
                            val digits = raw.filter { it.isDigit() }
                            stakeInput = digits
                            onStakeChange(digits.toLongOrNull() ?: 0L)
                        },
                        label = { Text("Stake (TZS)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = GoGold,
                            unfocusedBorderColor = GoBorderStrong,
                            focusedTextColor = GoWhite,
                            unfocusedTextColor = GoWhite
                        ),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = accaTitle,
                        onValueChange = { accaTitle = it },
                        label = { Text("Acca Name (Optional)") },
                        singleLine = true,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = GoGold,
                            unfocusedBorderColor = GoBorderStrong,
                            focusedTextColor = GoWhite,
                            unfocusedTextColor = GoWhite
                        ),
                        modifier = Modifier.weight(1f)
                    )
                }

                // Choose Your Bookie
                ChooseBookieSection(
                    defaultBookmaker = defaultBookmaker,
                    totalOdds = totalOdds,
                    availableBookieNames = null,
                    isBookingLoading = isBookingLoading,
                    bookingStatusText = bookingStatusText,
                    onSelectBookmaker = onSelectBookmaker,
                    onBetNow = { bookie -> onBetNow(bookie, totalOdds) }
                )

                // Save & Share Buttons
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = { onSaveAcca(accaTitle) },
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp)
                            .testTag("save_my_acca_button"),
                        shape = RoundedCornerShape(12.dp),
                        border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                            .copy(brush = SolidColor(GoGoldBorder))
                    ) {
                        Icon(Icons.Filled.BookmarkAdd, contentDescription = null, tint = GoGold, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = if (isSignedIn) "Save Acca" else "Sign in & Save",
                            color = GoGold,
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.sp,
                            maxLines = 1
                        )
                    }
                    Button(
                        onClick = onShareAcca,
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp)
                            .testTag("share_my_acca_button"),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = GoCardInner, contentColor = GoWhite)
                    ) {
                        Icon(Icons.Filled.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("WhatsApp", fontWeight = FontWeight.Bold, fontSize = 12.sp, maxLines = 1)
                    }
                }
            }
        }
    }
}

/**
 * Colored W / L / D hot streak badges like W-W-W-L-W.
 */
@Composable
fun StreakRow(streak: String) {
    val tokens = streak.split("-").filter { it.isNotBlank() }.takeLast(5)
    Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        tokens.forEach { t ->
            val bg = when (t.uppercase()) {
                "W" -> GoGreen
                "L" -> GoRed
                else -> GoGold
            }
            Box(
                modifier = Modifier
                    .size(18.dp)
                    .clip(CircleShape)
                    .background(bg),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = t.take(1).uppercase(),
                    color = GoBlack,
                    fontSize = 9.sp,
                    fontWeight = FontWeight.Black
                )
            }
        }
    }
}

/**
 * Bookmaker Odds Comparison table highlighting best odds per market column in GOLD.
 */
@Composable
fun OddsComparisonTable(
    fixtureId: String,
    matchLabel: String,
    league: String,
    kickoff: String,
    rows: List<OddsComparisonEntity>,
    selectedKeys: Set<String>,
    onToggleSelection: (AccaSelection) -> Unit
) {
    if (rows.isEmpty()) return
    val best1 = rows.maxOf { it.homeOdds }
    val bestX = rows.maxOf { it.drawOdds }
    val best2 = rows.maxOf { it.awayOdds }
    val bestO25 = rows.maxOf { it.over25Odds }
    val bestU25 = rows.maxOf { it.under25Odds }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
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
                Text("Odds Comparison", style = MaterialTheme.typography.titleLarge, color = GoWhite)
                BadgeTag("BEST IN GOLD", textColor = GoGold)
            }
            Spacer(modifier = Modifier.height(8.dp))
            Row(modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp)) {
                Text("Bookie", color = GoMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1.4f))
                listOf("1", "X", "2", "O2.5", "U2.5").forEach { col ->
                    Text(
                        col,
                        color = GoMuted,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
            rows.forEachIndexed { idx, row ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = row.bookmaker,
                        color = GoWhite,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1.4f)
                    )
                    OddsCompareCell(row.homeOdds, row.homeOdds == best1, Modifier.weight(1f)) {
                        val key = AccaSelection.key(fixtureId, "1X2", "1")
                        onToggleSelection(AccaSelection(key, fixtureId, matchLabel, league, "1X2", "1", row.homeOdds, kickoff))
                    }
                    OddsCompareCell(row.drawOdds, row.drawOdds == bestX, Modifier.weight(1f)) {
                        val key = AccaSelection.key(fixtureId, "1X2", "X")
                        onToggleSelection(AccaSelection(key, fixtureId, matchLabel, league, "1X2", "X", row.drawOdds, kickoff))
                    }
                    OddsCompareCell(row.awayOdds, row.awayOdds == best2, Modifier.weight(1f)) {
                        val key = AccaSelection.key(fixtureId, "1X2", "2")
                        onToggleSelection(AccaSelection(key, fixtureId, matchLabel, league, "1X2", "2", row.awayOdds, kickoff))
                    }
                    OddsCompareCell(row.over25Odds, row.over25Odds == bestO25, Modifier.weight(1f)) {
                        val key = AccaSelection.key(fixtureId, "Goals 2.5", "Over 2.5")
                        onToggleSelection(AccaSelection(key, fixtureId, matchLabel, league, "Goals 2.5", "Over 2.5", row.over25Odds, kickoff))
                    }
                    OddsCompareCell(row.under25Odds, row.under25Odds == bestU25, Modifier.weight(1f)) {
                        val key = AccaSelection.key(fixtureId, "Goals 2.5", "Under 2.5")
                        onToggleSelection(AccaSelection(key, fixtureId, matchLabel, league, "Goals 2.5", "Under 2.5", row.under25Odds, kickoff))
                    }
                }
                if (idx < rows.lastIndex) {
                    Box(modifier = Modifier.fillMaxWidth().height(1.dp).background(GoPillBg))
                }
            }
        }
    }
}

@Composable
private fun OddsCompareCell(
    odds: Double,
    isBest: Boolean,
    modifier: Modifier,
    onClick: () -> Unit
) {
    Box(
        modifier = modifier
            .padding(horizontal = 2.dp)
            .clip(RoundedCornerShape(6.dp))
            .background(if (isBest) GoGoldSelectedBg else Color.Transparent)
            .border(1.dp, if (isBest) GoGold else Color.Transparent, RoundedCornerShape(6.dp))
            .clickable(onClick = onClick)
            .padding(vertical = 6.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = "%.2f".format(odds),
            fontSize = 11.sp,
            fontWeight = if (isBest) FontWeight.Black else FontWeight.Medium,
            color = if (isBest) GoGold else GoWhite,
            maxLines = 1
        )
    }
}

/**
 * Custom Canvas trend chart for Tipster Profit (units).
 */
@Composable
fun TipsterSparklineChart(
    csvPoints: String,
    modifier: Modifier = Modifier
) {
    val points = remember(csvPoints) {
        csvPoints.split(",").mapNotNull { it.trim().toFloatOrNull() }.ifEmpty { listOf(0f, 1f, 2f) }
    }
    val isPositive = points.last() >= points.first()
    val strokeColor = if (isPositive) GoGold else GoRed

    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .height(110.dp)
    ) {
        if (points.size < 2) return@Canvas
        val minVal = points.minOrNull() ?: 0f
        val maxVal = points.maxOrNull() ?: 1f
        val span = (maxVal - minVal).takeIf { it > 0.01f } ?: 1f
        val pad = 14f
        val w = size.width - pad * 2
        val h = size.height - pad * 2

        val coords = points.mapIndexed { idx, v ->
            val x = pad + (idx.toFloat() / (points.size - 1)) * w
            val y = pad + h - ((v - minVal) / span) * h
            Offset(x, y)
        }

        val linePath = Path().apply {
            moveTo(coords.first().x, coords.first().y)
            for (i in 1 until coords.size) lineTo(coords[i].x, coords[i].y)
        }

        val fillPath = Path().apply {
            addPath(linePath)
            lineTo(coords.last().x, size.height - pad)
            lineTo(coords.first().x, size.height - pad)
            close()
        }

        drawPath(
            path = fillPath,
            brush = Brush.verticalGradient(
                listOf(strokeColor.copy(alpha = 0.30f), Color.Transparent)
            )
        )
        drawPath(
            path = linePath,
            color = strokeColor,
            style = Stroke(width = 5f, cap = StrokeCap.Round)
        )
        coords.forEach { pt ->
            drawCircle(color = GoBlack, radius = 7f, center = pt)
            drawCircle(color = strokeColor, radius = 4.5f, center = pt)
        }
    }
}

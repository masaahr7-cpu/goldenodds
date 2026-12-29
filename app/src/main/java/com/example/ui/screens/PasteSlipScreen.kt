package com.example.ui.screens

import android.content.ClipboardManager
import android.content.Context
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
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.BookmarkBorder
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.NotificationsNone
import androidx.compose.material.icons.filled.NorthEast
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.SportsSoccer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.BOOKIES
import com.example.data.model.BookmakerInfo
import com.example.data.model.PasteSlipUiState
import com.example.data.model.PastedSlipData
import com.example.data.model.PastedSlipLeg
import com.example.data.model.SlipConversionResult
import com.example.data.model.SlipLegStatus
import com.example.data.model.SlipLinkParser
import com.example.data.model.TrendingPastedSlip
import com.example.ui.components.BadgeTag
import com.example.ui.components.CrownGlyph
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
import com.example.ui.theme.GoGoldTintBg
import com.example.ui.theme.GoGreen
import com.example.ui.theme.GoGreenBg
import com.example.ui.theme.GoGreenBorder
import com.example.ui.theme.GoMuted
import com.example.ui.theme.GoPillBg
import com.example.ui.theme.GoRed
import com.example.ui.theme.GoWhite
import com.example.ui.theme.OutfitFamily

@Composable
fun PasteSlipScreen(
    state: PasteSlipUiState,
    onInputChange: (String) -> Unit,
    onSelectBookmaker: (String) -> Unit,
    onViewSlip: () -> Unit,
    onRefreshSlip: () -> Unit,
    onClearActiveSlip: () -> Unit,
    onOpenTrendingOrSaved: (bookieName: String, code: String) -> Unit,
    onRemoveLeg: (PastedSlipLeg) -> Unit,
    onEditLeg: (PastedSlipLeg, String, String, Double) -> Unit = { _, _, _, _ -> },
    onSaveEditedSlip: () -> Unit = {},
    onCreateNewCode: () -> Unit = {},
    onStakeChange: (Long) -> Unit,
    onAddLegsToAcca: (PastedSlipData) -> Unit,
    onSaveSlip: (PastedSlipData) -> Unit,
    onSaveManualSlip: (code: String, bookmakerName: String, country: String, legs: List<PastedSlipLeg>, totalOdds: Double, stakeTzs: Long) -> Unit = { _, _, _, _, _, _ -> },
    onToggleManualFallback: (Boolean) -> Unit = {},
    onToggleFollowSlip: (PastedSlipData) -> Unit,
    onShareSlipLink: (PastedSlipData) -> Unit,
    onShareSlipImage: (PastedSlipData, Long) -> Unit,
    onBetOriginalBookie: (BookmakerInfo, String) -> Unit,
    onConvertToBookie: (BookmakerInfo) -> Unit,
    onCopyText: (String, String) -> Unit,
    onOpenUrl: (String, String) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val activeSlip = state.activeSlip
    var stakeText by remember(state.stakeTzs) { mutableStateOf(state.stakeTzs.toString()) }
    var pasteInstructionPopup by remember { mutableStateOf<Pair<BookmakerInfo, String>?>(null) }
    var editingLeg by remember { mutableStateOf<PastedSlipLeg?>(null) }

    val selectedBookieInfo = BOOKIES.firstOrNull {
        it.name.equals(state.selectedBookmakerName, ignoreCase = true) ||
            it.shortLabel.equals(state.selectedBookmakerName, ignoreCase = true)
    } ?: BOOKIES.first()

    val spinTransition = rememberInfiniteTransition(label = "slip_refresh_spin")
    val spinDeg by spinTransition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(900, easing = LinearEasing), RepeatMode.Restart),
        label = "spin"
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(GoBlack)
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(
                start = 16.dp,
                end = 16.dp,
                top = 10.dp,
                bottom = if (activeSlip != null) 210.dp else 118.dp
            ),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Screen Title Header
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        CrownGlyph(color = GoGold, size = 20.dp)
                        Column {
                            Text(
                                text = "PASTE SLIP / WEKA CODE",
                                fontFamily = OutfitFamily,
                                fontWeight = FontWeight.Black,
                                fontSize = 18.sp,
                                color = GoGold
                            )
                            Text(
                                text = "View legs, live status & switch bookmaker",
                                color = GoMuted,
                                fontSize = 11.sp
                            )
                        }
                    }
                    BadgeTag(
                        text = if (state.isUnlimitedQuota) "UNLIMITED" else "${state.guestViewsRemaining}/5 LEFT",
                        textColor = if (state.isUnlimitedQuota || state.guestViewsRemaining > 0) GoGreen else GoRed,
                        backgroundColor = GoCardInner
                    )
                }
            }

            // Input Card (always accessible so user can paste a new slip anytime)
            item {
                PasteInputCard(
                    rawInput = state.rawInput,
                    parsedCode = state.parsedInput?.code,
                    detectedBookie = state.parsedInput?.bookmaker,
                    detectedCountry = state.parsedInput?.country ?: "tz",
                    isPlainCode = state.parsedInput?.isPlainCode == true,
                    selectedBookmaker = selectedBookieInfo,
                    isLoading = state.isLoading,
                    onInputChange = onInputChange,
                    onSelectBookmaker = onSelectBookmaker,
                    onPasteClipboard = {
                        val cb = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                        val clipText = cb?.primaryClip?.getItemAt(0)?.coerceToText(context)?.toString().orEmpty().trim()
                        if (clipText.isBlank()) {
                            onShowMessage("Clipboard iko tupu — copy link au code kwanza.")
                        } else {
                            onInputChange(clipText)
                            onShowMessage("Pasted! Tap View Slip.")
                        }
                    },
                    onViewSlip = onViewSlip
                )
            }

            // Auto-read failed notice (compact — manual form stays hidden unless user taps small link)
            if (!state.showManualFallback && !state.errorMessage.isNullOrBlank()) {
                item {
                    val codeShown = state.lastAttemptedCode.ifBlank { state.parsedInput?.code.orEmpty() }
                    val countryShown = state.parsedInput?.country ?: "tz"
                    val openLink = if (codeShown.isNotBlank()) {
                        val base = selectedBookieInfo.buildDeepLink(codeShown)
                        if (selectedBookieInfo.supportsDirectShareLink && !base.contains("c=")) {
                            "$base&c=$countryShown"
                        } else base
                    } else selectedBookieInfo.url
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, GoGoldBorder, RoundedCornerShape(12.dp)),
                        color = GoCard,
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = state.errorMessage,
                                color = GoGold,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = onViewSlip,
                                    modifier = Modifier.weight(1f).height(48.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                        .copy(brush = SolidColor(GoGoldBorder))
                                ) {
                                    Text("Retry", color = GoGold, fontWeight = FontWeight.Bold)
                                }
                                Button(
                                    onClick = { onOpenUrl(openLink, selectedBookieInfo.name) },
                                    modifier = Modifier.weight(1f).height(48.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                                ) {
                                    Text("Open ${selectedBookieInfo.shortLabel}", fontWeight = FontWeight.Black)
                                }
                            }
                        }
                    }
                }
            }

            // Small toggle link for manual entry — NOT shown as default screen
            if (!state.showManualFallback) {
                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .minimumInteractiveComponentSize()
                            .clickable { onToggleManualFallback(true) }
                            .padding(vertical = 4.dp)
                            .testTag("toggle_manual_slip_link"),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "SportyBet blocked? Add manually",
                            color = GoMuted,
                            fontSize = 11.sp,
                            textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline
                        )
                    }
                }
            }

            // Manual entry form — ONLY shown after tapping "SportyBet blocked? Add manually"
            if (state.showManualFallback) {
                item {
                    val codeShown = state.lastAttemptedCode.ifBlank { state.parsedInput?.code.orEmpty() }
                    val countryShown = state.parsedInput?.country ?: "tz"
                    val openLink = if (codeShown.isNotBlank()) {
                        val base = selectedBookieInfo.buildDeepLink(codeShown)
                        if (selectedBookieInfo.supportsDirectShareLink && !base.contains("c=")) {
                            "$base&c=$countryShown"
                        } else base
                    } else selectedBookieInfo.url

                    var matchInput by remember(codeShown) { mutableStateOf("") }
                    var marketInput by remember(codeShown) { mutableStateOf("") }
                    var legOddsInput by remember(codeShown) { mutableStateOf("") }
                    var totalOddsInput by remember(codeShown) { mutableStateOf("") }
                    var manualStakeInput by remember(codeShown) { mutableStateOf(state.stakeTzs.toString()) }
                    var manualLegs by remember(codeShown) { mutableStateOf<List<PastedSlipLeg>>(emptyList()) }

                    val fieldColors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = GoGold,
                        unfocusedBorderColor = GoGoldBorder,
                        focusedTextColor = GoWhite,
                        unfocusedTextColor = GoWhite,
                        focusedContainerColor = GoCardInner,
                        unfocusedContainerColor = GoCardInner,
                        cursorColor = GoGold,
                        focusedLabelColor = GoGold,
                        unfocusedLabelColor = GoMuted
                    )

                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.5.dp, GoGold, RoundedCornerShape(14.dp))
                            .testTag("sportybet_manual_fallback_card"),
                        color = GoGoldTintBg,
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.Top,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    Icons.Filled.ErrorOutline,
                                    contentDescription = null,
                                    tint = GoGold,
                                    modifier = Modifier.size(20.dp).padding(top = 2.dp)
                                )
                                Text(
                                    text = if (codeShown.isNotBlank()) {
                                        "${selectedBookieInfo.shortLabel} blocked auto-read for code $codeShown (${selectedBookieInfo.shortLabel} doesn't allow other apps to read slips directly). Paste your legs manually - it takes 10 sec:"
                                    } else {
                                        "${selectedBookieInfo.shortLabel} blocked auto-read. Paste your legs manually - it takes 10 sec:"
                                    },
                                    color = GoGold,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.sp,
                                    lineHeight = 18.sp
                                )
                            }

                            if (codeShown.isNotBlank()) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    OutlinedButton(
                                        onClick = {
                                            onCopyText("${selectedBookieInfo.name} Code", codeShown)
                                            onShowMessage("Code copied: $codeShown")
                                        },
                                        modifier = Modifier.weight(1f).height(48.dp).testTag("copy_code_button"),
                                        shape = RoundedCornerShape(10.dp),
                                        border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                            .copy(brush = SolidColor(GoGoldBorder))
                                    ) {
                                        Icon(Icons.Filled.ContentCopy, contentDescription = null, tint = GoGold, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("Copy Code ($codeShown)", color = GoGold, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                    Button(
                                        onClick = {
                                            onCopyText("${selectedBookieInfo.name} Code", codeShown)
                                            onOpenUrl(openLink, selectedBookieInfo.name)
                                        },
                                        modifier = Modifier.weight(1f).height(48.dp).testTag("open_bookie_fallback_button"),
                                        shape = RoundedCornerShape(10.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                                    ) {
                                        Text("Open ${selectedBookieInfo.shortLabel}", fontWeight = FontWeight.Black, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                }
                            }

                            OutlinedTextField(
                                value = matchInput,
                                onValueChange = { matchInput = it },
                                label = { Text("Team 1 vs Team 2") },
                                singleLine = true,
                                colors = fieldColors,
                                modifier = Modifier.fillMaxWidth().testTag("manual_match_input"),
                                shape = RoundedCornerShape(10.dp)
                            )

                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = marketInput,
                                    onValueChange = { marketInput = it },
                                    label = { Text("Market (e.g. Over 2.5)") },
                                    singleLine = true,
                                    colors = fieldColors,
                                    modifier = Modifier.weight(1.2f).testTag("manual_market_input"),
                                    shape = RoundedCornerShape(10.dp)
                                )
                                OutlinedTextField(
                                    value = legOddsInput,
                                    onValueChange = { legOddsInput = it },
                                    label = { Text("Odds per leg") },
                                    singleLine = true,
                                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                    colors = fieldColors,
                                    modifier = Modifier.weight(0.8f).testTag("manual_leg_odds_input"),
                                    shape = RoundedCornerShape(10.dp)
                                )
                            }

                            OutlinedButton(
                                onClick = {
                                    val m = matchInput.trim()
                                    val o = legOddsInput.trim().toDoubleOrNull() ?: 0.0
                                    if (m.isBlank() || o < 1.01) {
                                        onShowMessage("Enter Team 1 vs Team 2 and valid Odds (e.g. 1.85).")
                                    } else {
                                        val parts = m.split(Regex("\\s+vs\\s+", RegexOption.IGNORE_CASE), limit = 2)
                                        val leg = PastedSlipLeg(
                                            index = manualLegs.size + 1,
                                            matchTitle = m,
                                            homeTeam = parts.getOrNull(0).orEmpty().trim(),
                                            awayTeam = parts.getOrNull(1).orEmpty().trim(),
                                            league = selectedBookieInfo.name,
                                            market = marketInput.trim().ifBlank { "1X2" },
                                            pick = marketInput.trim().ifBlank { "Pick" },
                                            odds = o
                                        )
                                        manualLegs = manualLegs + leg
                                        val prod = manualLegs.fold(1.0) { acc, l -> acc * l.odds }
                                        totalOddsInput = "%.2f".format(prod)
                                        matchInput = ""
                                        marketInput = ""
                                        legOddsInput = ""
                                    }
                                },
                                modifier = Modifier.fillMaxWidth().height(48.dp),
                                shape = RoundedCornerShape(10.dp),
                                border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                    .copy(brush = SolidColor(GoGoldBorder))
                            ) {
                                Icon(Icons.Filled.Add, contentDescription = null, tint = GoGold, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Add Leg (${manualLegs.size})", color = GoGold, fontWeight = FontWeight.Bold)
                            }

                            if (manualLegs.isNotEmpty()) {
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    manualLegs.forEachIndexed { idx, l ->
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .background(GoCardInner, RoundedCornerShape(8.dp))
                                                .padding(horizontal = 10.dp, vertical = 6.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = "${idx + 1}. ${l.matchTitle} · ${l.market}",
                                                color = GoWhite,
                                                fontSize = 12.sp,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                                modifier = Modifier.weight(1f)
                                            )
                                            Text(
                                                text = "%.2f".format(l.odds),
                                                color = GoGold,
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 12.sp
                                            )
                                        }
                                    }
                                }
                            }

                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = totalOddsInput,
                                    onValueChange = { totalOddsInput = it },
                                    label = { Text("Total Odds") },
                                    singleLine = true,
                                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                    colors = fieldColors,
                                    modifier = Modifier.weight(1f).testTag("manual_total_odds_input"),
                                    shape = RoundedCornerShape(10.dp)
                                )
                                OutlinedTextField(
                                    value = manualStakeInput,
                                    onValueChange = { manualStakeInput = it.filter { c -> c.isDigit() } },
                                    label = { Text("Stake (TZS)") },
                                    singleLine = true,
                                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = KeyboardType.Number),
                                    colors = fieldColors,
                                    modifier = Modifier.weight(1f).testTag("manual_stake_input"),
                                    shape = RoundedCornerShape(10.dp)
                                )
                            }

                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = onViewSlip,
                                    modifier = Modifier.weight(0.7f).height(48.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                        .copy(brush = SolidColor(GoGoldBorder))
                                ) {
                                    Text("Retry", color = GoGold, fontWeight = FontWeight.Bold)
                                }
                                Button(
                                    onClick = {
                                        val finalLegs = manualLegs.toMutableList()
                                        val pendingMatch = matchInput.trim()
                                        val pendingOdds = legOddsInput.trim().toDoubleOrNull()
                                        if (pendingMatch.isNotBlank() && pendingOdds != null && pendingOdds >= 1.01) {
                                            val parts = pendingMatch.split(Regex("\\s+vs\\s+", RegexOption.IGNORE_CASE), limit = 2)
                                            finalLegs.add(
                                                PastedSlipLeg(
                                                    index = finalLegs.size + 1,
                                                    matchTitle = pendingMatch,
                                                    homeTeam = parts.getOrNull(0).orEmpty().trim(),
                                                    awayTeam = parts.getOrNull(1).orEmpty().trim(),
                                                    league = selectedBookieInfo.name,
                                                    market = marketInput.trim().ifBlank { "1X2" },
                                                    pick = marketInput.trim().ifBlank { "Pick" },
                                                    odds = pendingOdds
                                                )
                                            )
                                        }
                                        val parsedTotal = totalOddsInput.trim().toDoubleOrNull()
                                            ?: if (finalLegs.isNotEmpty()) finalLegs.fold(1.0) { a, l -> a * l.odds } else 0.0
                                        if (parsedTotal < 1.01) {
                                            onShowMessage("Enter Total Odds or at least one leg with odds.")
                                            return@Button
                                        }
                                        val legsToSave = if (finalLegs.isNotEmpty()) finalLegs else listOf(
                                            PastedSlipLeg(
                                                index = 1,
                                                matchTitle = if (codeShown.isNotBlank()) "${selectedBookieInfo.shortLabel} Slip $codeShown" else "Manual Slip",
                                                homeTeam = selectedBookieInfo.shortLabel,
                                                awayTeam = codeShown.ifBlank { "Slip" },
                                                league = selectedBookieInfo.name,
                                                market = marketInput.trim().ifBlank { "Bet Code" },
                                                pick = codeShown.ifBlank { "Manual" },
                                                odds = parsedTotal
                                            )
                                        )
                                        onSaveManualSlip(
                                            codeShown.ifBlank { "MANUAL" },
                                            selectedBookieInfo.name,
                                            countryShown,
                                            legsToSave,
                                            parsedTotal,
                                            manualStakeInput.toLongOrNull() ?: state.stakeTzs
                                        )
                                    },
                                    modifier = Modifier.weight(1.3f).height(48.dp).testTag("save_manual_slip_button"),
                                    shape = RoundedCornerShape(10.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                                ) {
                                    Text("Save My Slip", fontWeight = FontWeight.Black)
                                }
                            }
                        }
                    }
                }
            }

            // Loading Skeleton / Spinner
            if (state.isLoading && activeSlip == null) {
                item {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, GoGoldBorder, RoundedCornerShape(16.dp)),
                        color = GoCard,
                        shape = RoundedCornerShape(16.dp)
                    ) {
                        Row(
                            modifier = Modifier.padding(20.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            CircularProgressIndicator(color = GoGold, modifier = Modifier.size(22.dp), strokeWidth = 2.5.dp)
                            Column {
                                Text("Inasoma slip yako kutoka SportyBet... (3 sec)", color = GoGold, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                Text("Fetching games, odds & live status", color = GoMuted, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }

            // ACTIVE VIEW SLIP
            if (activeSlip != null) {
                item {
                    ViewSlipHeaderCard(
                        slip = activeSlip,
                        isRefreshing = state.isRefreshing,
                        spinDeg = if (state.isRefreshing) spinDeg else 0f,
                        onRefresh = onRefreshSlip,
                        onClose = onClearActiveSlip
                    )
                }

                // Extra Actions Strip
                item {
                    val isFollowed = activeSlip.cacheKey in state.followedSlipKeys || activeSlip.isFollowing
                    val isSaved = activeSlip.isSaved || state.savedSlips.any { it.cacheKey == activeSlip.cacheKey }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        ActionChip(
                            icon = if (isSaved) Icons.Filled.Bookmark else Icons.Filled.BookmarkBorder,
                            label = if (isSaved) "Saved" else "Save Slip",
                            highlighted = isSaved,
                            testTag = "paste_save_button",
                            onClick = { onSaveSlip(activeSlip) }
                        )
                        ActionChip(
                            icon = Icons.Filled.Share,
                            label = "Share Link",
                            testTag = "paste_share_link_button",
                            onClick = { onShareSlipLink(activeSlip) }
                        )
                        ActionChip(
                            icon = Icons.Filled.Image,
                            label = "Share Image",
                            testTag = "paste_share_image_button",
                            onClick = { onShareSlipImage(activeSlip, state.stakeTzs) }
                        )
                        ActionChip(
                            icon = Icons.Filled.Add,
                            label = "Add to My Acca",
                            highlighted = true,
                            testTag = "paste_add_acca_button",
                            onClick = { onAddLegsToAcca(activeSlip) }
                        )
                        ActionChip(
                            icon = if (isFollowed) Icons.Filled.NotificationsActive else Icons.Filled.NotificationsNone,
                            label = if (isFollowed) "Following Live" else "Follow Live",
                            highlighted = isFollowed,
                            testTag = "paste_follow_button",
                            onClick = { onToggleFollowSlip(activeSlip) }
                        )
                    }
                }

                // Status Groups: UPCOMING, LIVE, WON, LOST with count badge
                val groupedOrder = listOf(
                    SlipLegStatus.LIVE,
                    SlipLegStatus.UPCOMING,
                    SlipLegStatus.WON,
                    SlipLegStatus.LOST
                )
                groupedOrder.forEach { st ->
                    val groupLegs = activeSlip.legs.filter { it.status == st }
                    if (groupLegs.isNotEmpty()) {
                        item(key = "hdr_${st.name}") {
                            StatusGroupHeader(status = st, count = groupLegs.size)
                        }
                        items(groupLegs, key = { "leg_${it.index}_${it.stableId}" }) { leg ->
                            SlipLegCard(
                                leg = leg,
                                displayNumber = activeSlip.legs.indexOf(leg) + 1,
                                canRemove = activeSlip.legs.size > 1,
                                onEdit = { editingLeg = leg },
                                onRemove = { onRemoveLeg(leg) }
                            )
                        }
                    }
                }

                // Editable Stake + Save Slip to My Slips + Leaderboard
                item {
                    val retTzs = (state.stakeTzs * activeSlip.totalOdds).toLong()
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, GoGoldBorder, RoundedCornerShape(14.dp)),
                        color = GoCard,
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                OutlinedTextField(
                                    value = stakeText,
                                    onValueChange = { raw ->
                                        val digits = raw.filter { it.isDigit() }
                                        stakeText = digits
                                        onStakeChange(digits.toLongOrNull() ?: 0L)
                                    },
                                    label = { Text("Stake (TZS)") },
                                    singleLine = true,
                                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = KeyboardType.Number),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = GoGold,
                                        unfocusedBorderColor = GoGoldBorder,
                                        focusedTextColor = GoWhite,
                                        unfocusedTextColor = GoWhite,
                                        focusedContainerColor = GoCardInner,
                                        unfocusedContainerColor = GoCardInner,
                                        focusedLabelColor = GoGold,
                                        unfocusedLabelColor = GoMuted
                                    ),
                                    modifier = Modifier.weight(1f).testTag("auto_slip_stake_input"),
                                    shape = RoundedCornerShape(10.dp)
                                )
                                Column(horizontalAlignment = Alignment.End) {
                                    Text("Est. Return", color = GoMuted, fontSize = 11.sp)
                                    Text(
                                        text = "TZS ${"%,d".format(retTzs)}",
                                        color = GoGreen,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 14.sp
                                    )
                                }
                            }
                            Button(
                                onClick = onSaveEditedSlip,
                                modifier = Modifier.fillMaxWidth().height(48.dp).testTag("save_edited_slip_button"),
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                            ) {
                                Text("Save Edited", fontWeight = FontWeight.Black)
                            }
                            if (state.editedSlipSaved) {
                                Button(
                                    onClick = onCreateNewCode,
                                    enabled = !state.isCreatingNewCode,
                                    modifier = Modifier.fillMaxWidth().height(48.dp).testTag("create_new_sportybet_code_button"),
                                    shape = RoundedCornerShape(10.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                                ) {
                                    Text(
                                        text = if (state.isCreatingNewCode) {
                                            "Inatengeneza code mpya ya SportyBet..."
                                        } else {
                                            "Tengeneza Code Mpya ya SportyBet"
                                        },
                                        fontWeight = FontWeight.Black
                                    )
                                }
                            }
                            OutlinedButton(
                                onClick = { onSaveSlip(activeSlip) },
                                modifier = Modifier.fillMaxWidth().height(48.dp).testTag("save_auto_slip_leaderboard_button"),
                                shape = RoundedCornerShape(10.dp),
                                border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                    .copy(brush = SolidColor(GoGoldBorder))
                            ) {
                                Text("Save Slip to My Slips + Leaderboard", color = GoGold, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }

                // Result card for newly created SportyBet code (GREEN on success, yellow with failedLeg on error)
                state.createdSlipResult?.let { res ->
                    item {
                        if (res.success && res.newCode.isNotBlank()) {
                            val waText = "GOLDENODDS Slip Mpya!\nCode Mpya: ${res.newCode}\nTotal Odds: ${"%.2f".format(res.totalOdds)}\nOpen: ${res.newLink}"
                            Surface(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .border(1.5.dp, GoGreen, RoundedCornerShape(14.dp))
                                    .testTag("created_new_code_success_card"),
                                color = GoGreenBg,
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Column(
                                    modifier = Modifier.padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        text = "Code Mpya: ${res.newCode}",
                                        color = GoGreen,
                                        fontFamily = OutfitFamily,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 18.sp
                                    )
                                    Text(
                                        text = "Total Odds: ${"%.2f".format(res.totalOdds)} (updated)",
                                        color = GoWhite,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 13.sp
                                    )
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        OutlinedButton(
                                            onClick = {
                                                onCopyText("SportyBet Code Mpya", res.newCode)
                                                onShowMessage("Copied ${res.newCode}")
                                            },
                                            modifier = Modifier.weight(1f).height(48.dp),
                                            shape = RoundedCornerShape(10.dp),
                                            border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                                .copy(brush = SolidColor(GoGreenBorder))
                                        ) {
                                            Text("Copy Code", color = GoGreen, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                                        }
                                        Button(
                                            onClick = { onOpenUrl(res.newLink, "SportyBet TZ") },
                                            modifier = Modifier.weight(1f).height(48.dp),
                                            shape = RoundedCornerShape(10.dp),
                                            colors = ButtonDefaults.buttonColors(containerColor = GoGreen, contentColor = GoBlack)
                                        ) {
                                            Text("Open in SportyBet", fontSize = 11.sp, fontWeight = FontWeight.Black, maxLines = 1)
                                        }
                                    }
                                    Button(
                                        onClick = {
                                            val waUrl = "https://wa.me/?text=" + android.net.Uri.encode(waText)
                                            onOpenUrl(waUrl, "WhatsApp")
                                        },
                                        modifier = Modifier.fillMaxWidth().height(48.dp),
                                        shape = RoundedCornerShape(10.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                                    ) {
                                        Text("Share on WhatsApp", fontWeight = FontWeight.Black)
                                    }
                                    Text(
                                        text = "Hii ni code mpya, sio ${res.originalCode.ifBlank { activeSlip.code }} ya zamani. Tumia hii kuweka beti.",
                                        color = GoMuted,
                                        fontSize = 11.sp
                                    )
                                }
                            }
                        } else {
                            Surface(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .border(1.5.dp, GoGold, RoundedCornerShape(14.dp))
                                    .testTag("created_new_code_error_card"),
                                color = GoGoldTintBg,
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Column(
                                    modifier = Modifier.padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        text = res.reason.ifBlank { "Odds changed, game started, or market closed" },
                                        color = GoGold,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 13.sp
                                    )
                                    if (res.failedLeg.isNotBlank()) {
                                        Text(
                                            text = "Failed leg: ${res.failedLeg}",
                                            color = GoWhite,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Button(
                                            onClick = onCreateNewCode,
                                            modifier = Modifier.weight(0.9f).height(48.dp),
                                            shape = RoundedCornerShape(10.dp),
                                            colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                                        ) {
                                            Text("Try Again", fontWeight = FontWeight.Black)
                                        }
                                        OutlinedButton(
                                            onClick = { onOpenUrl(activeSlip.directShareLink(), activeSlip.bookmakerName) },
                                            modifier = Modifier.weight(1.1f).height(48.dp),
                                            shape = RoundedCornerShape(10.dp),
                                            border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                                .copy(brush = SolidColor(GoGoldBorder))
                                        ) {
                                            Text("Open SportyBet to Rebuild Manually", color = GoGold, fontSize = 10.sp, maxLines = 2)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // BET WITH (Convert to Bookie User Wants)
                item {
                    BetWithConvertSection(
                        slip = activeSlip,
                        convertingToBookie = state.convertingToBookie,
                        conversionsByBookie = state.conversionsByBookie,
                        onBetOriginal = {
                            onBetOriginalBookie(activeSlip.bookmakerInfo, activeSlip.directShareLink())
                        },
                        onSelectConvertTarget = { target ->
                            onConvertToBookie(target)
                        },
                        onCopyCode = { bookieName, code ->
                            onCopyText("$bookieName Code", code)
                            onShowMessage("Code copied: $code")
                        },
                        onOpenConverted = { target, conv ->
                            val code = conv.convertedCode ?: return@BetWithConvertSection
                            onCopyText("${target.name} Code", code)
                            if (target.supportsDirectShareLink) {
                                onOpenUrl(conv.deepLink ?: target.buildDeepLink(code), target.name)
                            } else {
                                pasteInstructionPopup = target to code
                            }
                        }
                    )
                }
            } else {
                // Saved Slips & Trending Pasted Slips when idle
                if (state.savedSlips.isNotEmpty()) {
                    item {
                        Text(
                            text = "MY SAVED SLIPS",
                            color = GoGold,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Black,
                            letterSpacing = 0.6.sp
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            state.savedSlips.forEach { saved ->
                                Surface(
                                    modifier = Modifier
                                        .width(176.dp)
                                        .clip(RoundedCornerShape(12.dp))
                                        .border(1.dp, GoGoldBorder, RoundedCornerShape(12.dp))
                                        .clickable {
                                            onOpenTrendingOrSaved(saved.bookmakerName, saved.code)
                                        },
                                    color = GoCard,
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Text(
                                            text = saved.bookmakerInfo.shortLabel,
                                            color = GoGold,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Black
                                        )
                                        Text(
                                            text = saved.code,
                                            fontFamily = OutfitFamily,
                                            color = GoWhite,
                                            fontSize = 16.sp,
                                            fontWeight = FontWeight.Black
                                        )
                                        Text(
                                            text = "${saved.legs.size} legs · ${"%.2f".format(saved.computedTotalOdds)}x",
                                            color = GoGreen,
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                if (state.trendingSlips.isNotEmpty()) {
                    item {
                        Text(
                            text = "TRENDING PASTED SLIPS",
                            color = GoWhite,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Black,
                            letterSpacing = 0.6.sp
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            state.trendingSlips.forEach { tr ->
                                TrendingSlipRow(
                                    item = tr,
                                    onClick = { onOpenTrendingOrSaved(tr.bookmakerName, tr.code) }
                                )
                            }
                        }
                    }
                } else {
                    item {
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                            color = GoCard,
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Column(
                                modifier = Modifier.padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(Icons.Filled.SportsSoccer, contentDescription = null, tint = GoGold, modifier = Modifier.size(32.dp))
                                Text("Paste a slip link or code above", color = GoWhite, fontWeight = FontWeight.Bold)
                                Text(
                                    text = "Works with full links, WhatsApp messages containing links, or plain booking codes across SportyBet, 1xBet, Melbet, BetWinner, MSport & Betway.",
                                    color = GoMuted,
                                    fontSize = 12.sp,
                                    textAlign = TextAlign.Center
                                )
                            }
                        }
                    }
                }
            }
        }

        // STICKY FOOTER (when slip is loaded)
        if (activeSlip != null) {
            val totalOdds = activeSlip.computedTotalOdds
            val potentialWin = Math.round(state.stakeTzs * totalOdds)
            Surface(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .windowInsetsPadding(WindowInsets.navigationBars)
                    .padding(bottom = 80.dp)
                    .border(1.dp, GoGold, RoundedCornerShape(topStart = 18.dp, topEnd = 18.dp)),
                color = GoCardAlt,
                shape = RoundedCornerShape(topStart = 18.dp, topEnd = 18.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Column {
                        Text("TOTAL ODDS (${activeSlip.legs.size})", color = GoMuted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                        Text(
                            text = "%.2f".format(totalOdds),
                            fontFamily = OutfitFamily,
                            fontWeight = FontWeight.Black,
                            fontSize = 24.sp,
                            color = GoGold
                        )
                    }
                    OutlinedTextField(
                        value = stakeText,
                        onValueChange = { raw ->
                            val digits = raw.filter(Char::isDigit).take(9)
                            stakeText = digits
                            onStakeChange(digits.toLongOrNull() ?: 0L)
                        },
                        label = { Text("TSh", fontSize = 10.sp) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = GoGold,
                            unfocusedBorderColor = GoBorderStrong,
                            focusedTextColor = GoWhite,
                            unfocusedTextColor = GoWhite,
                            focusedLabelColor = GoGold,
                            unfocusedLabelColor = GoMuted
                        ),
                        modifier = Modifier
                            .weight(1f)
                            .testTag("paste_stake_input")
                    )
                    Column(horizontalAlignment = Alignment.End) {
                        Text("POTENTIAL WIN", color = GoMuted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                        Text(
                            text = "TSh ${"%,d".format(potentialWin)}",
                            fontFamily = OutfitFamily,
                            fontWeight = FontWeight.Black,
                            fontSize = 15.sp,
                            color = GoGreen
                        )
                    }
                }
            }
        }
    }

    // Non-direct bookie popup: Copy + Open + Paste Instruction
    val popupTarget = pasteInstructionPopup
    if (popupTarget != null) {
        val (targetBookie, code) = popupTarget
        AlertDialog(
            onDismissRequest = { pasteInstructionPopup = null },
            containerColor = GoCard,
            title = {
                Text(
                    text = "Ready for ${targetBookie.name}",
                    color = GoGold,
                    fontFamily = OutfitFamily,
                    fontWeight = FontWeight.Black
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "Code copied automatically! Open ${targetBookie.shortLabel} and paste it in the Booking Code box.",
                        color = GoWhite,
                        fontSize = 14.sp
                    )
                    Surface(
                        color = GoGreenBg,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, GoGreenBorder, RoundedCornerShape(10.dp))
                    ) {
                        Text(
                            text = code,
                            fontFamily = OutfitFamily,
                            fontWeight = FontWeight.Black,
                            fontSize = 22.sp,
                            color = GoGreen,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.padding(14.dp)
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        pasteInstructionPopup = null
                        onOpenUrl(targetBookie.url, targetBookie.name)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text("Open ${targetBookie.shortLabel}", fontWeight = FontWeight.Black)
                }
            },
            dismissButton = {
                TextButton(onClick = { pasteInstructionPopup = null }) {
                    Text("Close", color = GoMuted)
                }
            }
        )
    }

    val legToEdit = editingLeg
    if (legToEdit != null) {
        var marketDraft by remember(legToEdit.stableId, legToEdit.index) { mutableStateOf(legToEdit.market) }
        var pickDraft by remember(legToEdit.stableId, legToEdit.index) { mutableStateOf(legToEdit.pick) }
        var oddsDraft by remember(legToEdit.stableId, legToEdit.index) { mutableStateOf("%.2f".format(legToEdit.odds)) }
        AlertDialog(
            onDismissRequest = { editingLeg = null },
            containerColor = GoCard,
            title = {
                Text(
                    text = "Edit Leg · ${legToEdit.matchTitle}",
                    color = GoGold,
                    fontFamily = OutfitFamily,
                    fontWeight = FontWeight.Black,
                    fontSize = 15.sp
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        listOf("1X2", "Double Chance", "Over/Under", "Both Teams To Score").forEach { m ->
                            val active = marketDraft.equals(m, ignoreCase = true)
                            Box(
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(if (active) GoGold else GoCardInner)
                                    .clickable { marketDraft = m }
                                    .padding(horizontal = 10.dp, vertical = 6.dp)
                            ) {
                                Text(m, color = if (active) GoBlack else GoWhite, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                    OutlinedTextField(
                        value = marketDraft,
                        onValueChange = { marketDraft = it },
                        label = { Text("Market") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = pickDraft,
                        onValueChange = { pickDraft = it },
                        label = { Text("Pick (e.g. Home, Away, X2, Over 1.5)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = oddsDraft,
                        onValueChange = { oddsDraft = it },
                        label = { Text("Odds") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val parsedOdds = oddsDraft.trim().toDoubleOrNull() ?: legToEdit.odds
                        if (parsedOdds < 1.01) {
                            onShowMessage("Enter valid odds (e.g. 2.40)")
                        } else {
                            onEditLeg(legToEdit, marketDraft, pickDraft, parsedOdds)
                            editingLeg = null
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text("Save Leg", fontWeight = FontWeight.Black)
                }
            },
            dismissButton = {
                TextButton(onClick = { editingLeg = null }) {
                    Text("Cancel", color = GoMuted)
                }
            }
        )
    }
}

@Composable
private fun PasteInputCard(
    rawInput: String,
    parsedCode: String?,
    detectedBookie: BookmakerInfo?,
    detectedCountry: String,
    isPlainCode: Boolean,
    selectedBookmaker: BookmakerInfo,
    isLoading: Boolean,
    onInputChange: (String) -> Unit,
    onSelectBookmaker: (String) -> Unit,
    onPasteClipboard: () -> Unit,
    onViewSlip: () -> Unit
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.5.dp, GoGoldBorder, RoundedCornerShape(16.dp)),
        color = GoCard,
        shape = RoundedCornerShape(16.dp)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            OutlinedTextField(
                value = rawInput,
                onValueChange = onInputChange,
                placeholder = {
                    Text(
                        "Paste link, WhatsApp text, or code (e.g. 5YDDMK)",
                        color = GoMuted,
                        fontSize = 12.sp
                    )
                },
                minLines = 2,
                maxLines = 4,
                shape = RoundedCornerShape(12.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = GoCardInner,
                    unfocusedContainerColor = GoCardInner,
                    focusedBorderColor = GoGold,
                    unfocusedBorderColor = GoBorderCode,
                    focusedTextColor = GoWhite,
                    unfocusedTextColor = GoWhite
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("paste_slip_input")
            )

            // Auto-detection feedback chip
            if (!parsedCode.isNullOrBlank()) {
                val detectText = if (detectedBookie != null) {
                    "Detected: ${detectedBookie.shortLabel} ${SlipLinkParser.countryLabel(detectedCountry)} · $parsedCode"
                } else {
                    "Code: $parsedCode — select bookie below"
                }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (detectedBookie != null) GoGreenBg else GoGoldSelectedBg)
                        .border(
                            1.dp,
                            if (detectedBookie != null) GoGreenBorder else GoGoldBorder,
                            RoundedCornerShape(8.dp)
                        )
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = detectText,
                        color = if (detectedBookie != null) GoGreen else GoGold,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold
                    )
                    if (isPlainCode) {
                        Text("Plain Code", color = GoMuted, fontSize = 10.sp)
                    }
                }
            }

            // 6 Bookie Pills
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                BOOKIES.forEach { b ->
                    val selected = b.name.equals(selectedBookmaker.name, ignoreCase = true)
                    Box(
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .clip(RoundedCornerShape(20.dp))
                            .background(if (selected) GoGold else GoPillBg)
                            .border(1.dp, if (selected) GoGold else GoBorderCode, RoundedCornerShape(20.dp))
                            .clickable { onSelectBookmaker(b.name) }
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = b.shortLabel,
                            color = if (selected) GoBlack else GoWhite,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1
                        )
                    }
                }
            }

            // Paste + View Slip Buttons
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = onPasteClipboard,
                    modifier = Modifier
                        .height(48.dp)
                        .testTag("paste_clipboard_button"),
                    shape = RoundedCornerShape(12.dp),
                    border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                        .copy(brush = SolidColor(GoGoldBorder)),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = GoCardInner,
                        contentColor = GoGold
                    )
                ) {
                    Icon(Icons.Filled.ContentPaste, contentDescription = "Paste", modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Paste", fontWeight = FontWeight.Bold)
                }

                Button(
                    onClick = onViewSlip,
                    enabled = !isLoading,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("paste_view_slip_button"),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = GoGold,
                        contentColor = GoBlack
                    )
                ) {
                    if (isLoading) {
                        CircularProgressIndicator(color = GoBlack, modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                    } else {
                        Text(
                            text = "View Slip",
                            fontFamily = OutfitFamily,
                            fontWeight = FontWeight.Black,
                            fontSize = 15.sp
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ViewSlipHeaderCard(
    slip: PastedSlipData,
    isRefreshing: Boolean,
    spinDeg: Float,
    onRefresh: () -> Unit,
    onClose: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Brush.verticalGradient(listOf(GoGoldTintBg, GoCard)))
            .border(2.dp, GoGold, RoundedCornerShape(16.dp))
            .padding(14.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    CrownGlyph(color = GoGold, size = 16.dp)
                    Text(
                        text = "GOLDENODDS SLIP",
                        color = GoGold,
                        fontFamily = OutfitFamily,
                        fontWeight = FontWeight.Black,
                        fontSize = 14.sp,
                        letterSpacing = 0.8.sp
                    )
                    if (slip.fromCache) {
                        BadgeTag("CACHED", textColor = GoGreen, backgroundColor = GoGreenBg)
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(
                        onClick = onRefresh,
                        modifier = Modifier.testTag("paste_refresh_button")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Refresh,
                            contentDescription = "Refresh live status",
                            tint = GoGold,
                            modifier = Modifier.size(20.dp).rotate(spinDeg)
                        )
                    }
                    IconButton(onClick = onClose) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Close slip",
                            tint = GoMuted,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }
            Text(
                text = slip.displayHeaderSubtitle,
                fontFamily = OutfitFamily,
                fontWeight = FontWeight.Black,
                fontSize = 20.sp,
                color = GoWhite
            )
            if (slip.startsLabelEat.isNotBlank()) {
                Text(
                    text = "Starts: ${slip.startsLabelEat}",
                    color = GoMuted,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium
                )
            }
        }
    }
}

@Composable
private fun ActionChip(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    highlighted: Boolean = false,
    testTag: String,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .minimumInteractiveComponentSize()
            .clip(RoundedCornerShape(10.dp))
            .background(if (highlighted) GoGold else GoCard)
            .border(1.dp, if (highlighted) GoGold else GoBorderCode, RoundedCornerShape(10.dp))
            .testTag(testTag)
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = if (highlighted) GoBlack else GoGold,
            modifier = Modifier.size(15.dp)
        )
        Text(
            text = label,
            color = if (highlighted) GoBlack else GoWhite,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1
        )
    }
}

@Composable
private fun StatusGroupHeader(status: SlipLegStatus, count: Int) {
    val (color, bg) = when (status) {
        SlipLegStatus.LIVE -> GoGreen to GoGreenBg
        SlipLegStatus.WON -> GoGreen to GoGreenBg
        SlipLegStatus.LOST -> GoRed to Color(0xFF280D0D)
        SlipLegStatus.UPCOMING -> GoGold to GoGoldSelectedBg
    }
    Row(
        modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text(
            text = status.label,
            color = color,
            fontSize = 12.sp,
            fontWeight = FontWeight.Black,
            letterSpacing = 0.8.sp
        )
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(10.dp))
                .background(bg)
                .border(1.dp, color.copy(alpha = 0.45f), RoundedCornerShape(10.dp))
                .padding(horizontal = 8.dp, vertical = 2.dp)
        ) {
            Text(text = "$count", color = color, fontSize = 11.sp, fontWeight = FontWeight.Black)
        }
    }
}

@Composable
private fun SlipLegCard(
    leg: PastedSlipLeg,
    displayNumber: Int,
    canRemove: Boolean,
    onEdit: () -> Unit = {},
    onRemove: () -> Unit
) {
    val borderColor = when (leg.status) {
        SlipLegStatus.WON -> GoGreenBorder
        SlipLegStatus.LOST -> GoRed.copy(alpha = 0.55f)
        SlipLegStatus.LIVE -> GoGreen.copy(alpha = 0.7f)
        SlipLegStatus.UPCOMING -> GoBorder
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, borderColor, RoundedCornerShape(14.dp)),
        color = GoCard,
        shape = RoundedCornerShape(14.dp)
    ) {
        Row(
            modifier = Modifier.padding(start = 12.dp, top = 12.dp, bottom = 12.dp, end = 6.dp),
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Number badge
            Box(
                modifier = Modifier
                    .size(28.dp)
                    .clip(CircleShape)
                    .background(
                        when (leg.status) {
                            SlipLegStatus.WON -> GoGreen
                            SlipLegStatus.LOST -> GoRed
                            else -> GoGold
                        }
                    ),
                contentAlignment = Alignment.Center
            ) {
                when (leg.status) {
                    SlipLegStatus.WON -> Icon(Icons.Filled.Check, contentDescription = "Won", tint = GoBlack, modifier = Modifier.size(16.dp))
                    SlipLegStatus.LOST -> Icon(Icons.Filled.Close, contentDescription = "Lost", tint = GoWhite, modifier = Modifier.size(16.dp))
                    else -> Text(
                        text = "$displayNumber",
                        color = GoBlack,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Black
                    )
                }
            }

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = leg.matchTitle,
                        color = GoWhite,
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = "@${"%.2f".format(leg.odds)}",
                        fontFamily = OutfitFamily,
                        fontWeight = FontWeight.Black,
                        fontSize = 16.sp,
                        color = GoGold
                    )
                }

                Text(
                    text = "${leg.market}: ${leg.pick}",
                    color = GoGold,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold
                )

                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    BadgeTag(leg.sport, textColor = GoWhite, backgroundColor = GoCardInner)
                    if (leg.kickoffEat.isNotBlank()) {
                        BadgeTag(leg.kickoffEat, textColor = GoMuted, backgroundColor = GoCardInner)
                    }
                    if (leg.status == SlipLegStatus.LIVE && !leg.liveScore.isNullOrBlank()) {
                        BadgeTag(
                            text = "LIVE ${leg.liveScore} ${leg.liveMinute.orEmpty()}".trim(),
                            textColor = GoGreen,
                            backgroundColor = GoGreenBg
                        )
                    }
                }
            }

            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                IconButton(onClick = onEdit, modifier = Modifier.testTag("edit_leg_button_${displayNumber}")) {
                    Icon(
                        imageVector = Icons.Filled.Edit,
                        contentDescription = "Edit leg",
                        tint = GoGold,
                        modifier = Modifier.size(16.dp)
                    )
                }
                if (canRemove) {
                    IconButton(onClick = onRemove) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Remove leg",
                            tint = GoMuted,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun BetWithConvertSection(
    slip: PastedSlipData,
    convertingToBookie: String?,
    conversionsByBookie: Map<String, SlipConversionResult>,
    onBetOriginal: () -> Unit,
    onSelectConvertTarget: (BookmakerInfo) -> Unit,
    onCopyCode: (String, String) -> Unit,
    onOpenConverted: (BookmakerInfo, SlipConversionResult) -> Unit
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.5.dp, GoGoldBorder, RoundedCornerShape(16.dp)),
        color = GoCard,
        shape = RoundedCornerShape(16.dp)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(
                text = "BET WITH",
                fontFamily = OutfitFamily,
                fontWeight = FontWeight.Black,
                fontSize = 15.sp,
                color = GoGold,
                letterSpacing = 0.8.sp
            )
            Text(
                text = "Open directly on ${slip.bookmakerInfo.shortLabel} or tap another bookie to switch this slip.",
                color = GoMuted,
                fontSize = 12.sp
            )

            // 6 Bookie Buttons Grid (2x3)
            BOOKIES.chunked(3).forEach { triple ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    triple.forEach { b ->
                        val isOriginal = b.name.equals(slip.bookmakerName, ignoreCase = true)
                        val isConverting = convertingToBookie == b.name
                        val conv = conversionsByBookie[b.name]
                        val isReady = conv?.success == true && !conv.convertedCode.isNullOrBlank()

                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .minimumInteractiveComponentSize()
                                .clip(RoundedCornerShape(12.dp))
                                .background(
                                    when {
                                        isOriginal -> GoGold
                                        isReady -> GoGreenBg
                                        else -> GoCardInner
                                    }
                                )
                                .border(
                                    width = if (isOriginal || isReady) 1.5.dp else 1.dp,
                                    color = when {
                                        isOriginal -> GoGold
                                        isReady -> GoGreen
                                        else -> GoBorderCode
                                    },
                                    shape = RoundedCornerShape(12.dp)
                                )
                                .testTag("bet_with_bookie_${b.shortPrefix.lowercase()}")
                                .clickable(enabled = !isConverting) {
                                    if (isOriginal) onBetOriginal()
                                    else onSelectConvertTarget(b)
                                }
                                .padding(horizontal = 6.dp, vertical = 10.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                if (isConverting) {
                                    CircularProgressIndicator(
                                        color = GoGold,
                                        modifier = Modifier.size(22.dp),
                                        strokeWidth = 2.dp
                                    )
                                } else {
                                    Box(
                                        modifier = Modifier
                                            .size(28.dp)
                                            .clip(CircleShape)
                                            .background(if (isOriginal) GoBlack else if (isReady) GoGreen else GoCardAlt),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        if (isReady) {
                                            Icon(Icons.Filled.Check, contentDescription = null, tint = GoBlack, modifier = Modifier.size(16.dp))
                                        } else {
                                            Text(
                                                text = b.shortPrefix,
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.Black,
                                                color = if (isOriginal) GoGold else GoWhite
                                            )
                                        }
                                    }
                                }
                                Text(
                                    text = b.shortLabel,
                                    color = if (isOriginal) GoBlack else if (isReady) GoGreen else GoWhite,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1
                                )
                                Text(
                                    text = when {
                                        isOriginal -> "BET NOW"
                                        isConverting -> "Converting..."
                                        isReady -> conv?.convertedCode.orEmpty()
                                        else -> "Switch"
                                    },
                                    color = if (isOriginal) GoBlack.copy(alpha = 0.8f) else if (isReady) GoGreen else GoGold,
                                    fontSize = 9.sp,
                                    fontWeight = FontWeight.Black,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }
            }

            // Show conversion results or failed legs inline
            conversionsByBookie.values.forEach { conv ->
                val target = BOOKIES.firstOrNull { it.name == conv.toBookieName } ?: return@forEach
                Surface(
                    color = if (conv.success) GoGreenBg else Color(0xFF221010),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(
                            1.dp,
                            if (conv.success) GoGreenBorder else GoRed.copy(alpha = 0.5f),
                            RoundedCornerShape(12.dp)
                        )
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = if (conv.success) Icons.Filled.CheckCircle else Icons.Filled.ErrorOutline,
                                    contentDescription = null,
                                    tint = if (conv.success) GoGreen else GoRed,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = if (conv.success) "${target.shortLabel} Code Ready" else "${target.shortLabel} Failed",
                                    color = if (conv.success) GoGreen else GoRed,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.sp
                                )
                            }
                            if (conv.fromCache) {
                                BadgeTag("CACHED", textColor = GoGold, backgroundColor = GoCardInner)
                            }
                        }

                        if (conv.success && !conv.convertedCode.isNullOrBlank()) {
                            Text(
                                text = conv.convertedCode,
                                fontFamily = OutfitFamily,
                                fontWeight = FontWeight.Black,
                                fontSize = 26.sp,
                                color = GoGold
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = { onCopyCode(target.name, conv.convertedCode) },
                                    modifier = Modifier.weight(1f).height(48.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                        .copy(brush = SolidColor(GoGoldBorder))
                                ) {
                                    Icon(Icons.Filled.ContentCopy, contentDescription = null, tint = GoGold, modifier = Modifier.size(15.dp))
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Text("Copy Code", color = GoGold, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                }
                                Button(
                                    onClick = { onOpenConverted(target, conv) },
                                    modifier = Modifier.weight(1f).height(48.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                                ) {
                                    Text("Open ${target.shortLabel}", fontWeight = FontWeight.Black, fontSize = 12.sp)
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Icon(Icons.Filled.NorthEast, contentDescription = null, modifier = Modifier.size(14.dp))
                                }
                            }
                        } else {
                            Text(conv.message, color = GoWhite, fontSize = 12.sp)
                            Button(
                                onClick = onBetOriginal,
                                modifier = Modifier.fillMaxWidth().height(48.dp),
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                            ) {
                                Text("Bet Original (${slip.bookmakerInfo.shortLabel})", fontWeight = FontWeight.Black)
                            }
                        }

                        if (conv.failedLegs.isNotEmpty()) {
                            Text(
                                text = "Not matched on ${target.shortLabel}: ${conv.failedLegs.joinToString(", ")}",
                                color = GoMuted,
                                fontSize = 11.sp
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TrendingSlipRow(
    item: TrendingPastedSlip,
    onClick: () -> Unit
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .border(1.dp, GoBorder, RoundedCornerShape(12.dp))
            .clickable(onClick = onClick),
        color = GoCard,
        shape = RoundedCornerShape(12.dp)
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "${item.bookmakerName} · ${item.code}",
                    color = GoWhite,
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp
                )
                Text(
                    text = "${item.legsCount} legs · ${item.views} views",
                    color = GoMuted,
                    fontSize = 11.sp
                )
            }
            Text(
                text = "%.2f".format(item.totalOdds),
                fontFamily = OutfitFamily,
                fontWeight = FontWeight.Black,
                fontSize = 18.sp,
                color = GoGold
            )
        }
    }
}

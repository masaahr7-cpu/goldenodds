package com.example.ui.screens

import androidx.activity.compose.BackHandler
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
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.local.CachedFixtureEntity
import com.example.data.local.ProfileEntity
import com.example.data.model.BOOKIES
import com.example.data.model.ComposeLegDraft
import com.example.data.model.MARKET_OPTIONS
import com.example.ui.components.BadgeTag
import com.example.ui.components.FilterPillButton
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoBorder
import com.example.ui.theme.GoBorderCode
import com.example.ui.theme.GoCard
import com.example.ui.theme.GoCardInner
import com.example.ui.theme.GoGold
import com.example.ui.theme.GoGreen
import com.example.ui.theme.GoMuted
import com.example.ui.theme.GoRed
import com.example.ui.theme.GoWhite
import com.example.ui.theme.OutfitFamily

@Composable
fun ComposeSlipScreen(
    currentProfile: ProfileEntity?,
    fixtures: List<CachedFixtureEntity>,
    isConvertingCodes: Boolean = false,
    onConvertCode: (sourceBookie: String, sourceCode: String, onResult: (Map<String, String>) -> Unit) -> Unit = { _, _, _ -> },
    onCancel: () -> Unit,
    onGoToAccount: () -> Unit,
    onPublish: (
        title: String,
        legs: List<ComposeLegDraft>,
        codes: Map<String, String>,
        isSlipOfDay: Boolean,
        asAiBot: Boolean
    ) -> Unit,
    onShowMessage: (String) -> Unit
) {
    BackHandler(onBack = onCancel)

    val canCompose = currentProfile != null
    val isAdmin = currentProfile?.role in listOf("founder", "admin")

    if (!canCompose) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(GoBlack)
                .padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(Icons.Filled.Lock, contentDescription = null, tint = GoGold, modifier = Modifier.size(48.dp))
            Spacer(modifier = Modifier.height(14.dp))
            Text(
                text = "Sign In Required",
                style = MaterialTheme.typography.headlineMedium,
                color = GoWhite
            )
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = "Sign in with Google on the Account tab to compose and publish football accumulator slips to the live Home feed.",
                color = GoMuted,
                style = MaterialTheme.typography.bodyMedium
            )
            Spacer(modifier = Modifier.height(20.dp))
            Button(
                onClick = onGoToAccount,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
            ) {
                Text("Go to Account", fontWeight = FontWeight.ExtraBold)
            }
            Spacer(modifier = Modifier.height(10.dp))
            OutlinedButton(
                onClick = onCancel,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp),
                shape = RoundedCornerShape(12.dp),
                border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                    .copy(brush = SolidColor(GoBorderCode))
            ) {
                Text("Back to Home", color = GoWhite, fontWeight = FontWeight.Bold)
            }
        }
        return
    }

    var nextLegId by remember { mutableLongStateOf(3L) }
    var slipTitle by remember { mutableStateOf("") }
    var publishAsSlipOfDay by remember { mutableStateOf(false) }
    var publishAsAi by remember { mutableStateOf(false) }
    var pickerForLegId by remember { mutableStateOf<Long?>(null) }

    var legs by remember {
        val f1 = fixtures.getOrNull(0)
        val f2 = fixtures.getOrNull(1)
        mutableStateOf(
            listOf(
                ComposeLegDraft(
                    id = 1L,
                    fixtureId = f1?.fixtureId.orEmpty(),
                    home = f1?.home.orEmpty(),
                    away = f1?.away.orEmpty(),
                    league = f1?.league ?: "Tanzania Premier League",
                    market = "Home Win",
                    selection = f1?.let { "${it.home} Win" } ?: "Home Win",
                    oddsText = "1.95",
                    kickoff = f1?.kickoff ?: "Today"
                ),
                ComposeLegDraft(
                    id = 2L,
                    fixtureId = f2?.fixtureId.orEmpty(),
                    home = f2?.home.orEmpty(),
                    away = f2?.away.orEmpty(),
                    league = f2?.league ?: "Premier League",
                    market = "Over 2.5 Goals",
                    selection = "Over 2.5 Goals",
                    oddsText = "1.97",
                    kickoff = f2?.kickoff ?: "Today"
                )
            )
        )
    }

    val bookingCodes = remember { mutableStateMapOf<String, String>() }
    val totalOdds = remember(legs) { legs.fold(1.0) { acc, l -> acc * l.oddsValue } }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(GoBlack),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 112.dp)
    ) {
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedButton(
                    onClick = onCancel,
                    shape = RoundedCornerShape(20.dp),
                    border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                        .copy(brush = SolidColor(GoBorderCode)),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = GoCardInner,
                        contentColor = GoWhite
                    )
                ) {
                    Text("Cancel", fontWeight = FontWeight.Bold)
                }
                Text(
                    text = "Compose Slip",
                    fontFamily = OutfitFamily,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 18.sp,
                    color = GoWhite
                )
                Spacer(modifier = Modifier.width(64.dp))
            }
            Spacer(modifier = Modifier.height(10.dp))
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "ACCUMULATOR ODDS",
                    color = GoGold,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 13.sp
                )
                BadgeTag(text = "${legs.size} LEGS", textColor = GoGold)
            }
            Text(
                text = "%.2f".format(totalOdds),
                fontFamily = OutfitFamily,
                fontWeight = FontWeight.Black,
                fontSize = 44.sp,
                color = GoGold
            )
            Text(
                text = "Combined Odds · Football Only · TZS 2,000 -> TZS ${"%,d".format(Math.round(2000.0 * totalOdds))}",
                color = GoMuted,
                fontSize = 13.sp
            )
            Spacer(modifier = Modifier.height(16.dp))

            Text("SLIP DETAILS", color = GoWhite, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            Spacer(modifier = Modifier.height(4.dp))
            OutlinedTextField(
                value = slipTitle,
                onValueChange = { slipTitle = it },
                placeholder = { Text("Slip title (e.g. Weekend Value Treble)", color = GoMuted) },
                singleLine = true,
                colors = fieldColors(),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("compose_title_input")
            )

            if (isAdmin) {
                Spacer(modifier = Modifier.height(8.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(
                        checked = publishAsSlipOfDay,
                        onCheckedChange = { publishAsSlipOfDay = it },
                        colors = CheckboxDefaults.colors(checkedColor = GoGold, checkmarkColor = GoBlack)
                    )
                    Text("Set as GOLDENODDS Slip of the Day", color = GoGold, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(
                        checked = publishAsAi,
                        onCheckedChange = { publishAsAi = it },
                        colors = CheckboxDefaults.colors(checkedColor = GoGreen, checkmarkColor = GoBlack)
                    )
                    Text("Publish under GOLDENODDS AI Tipster", color = GoGreen, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                }
            }

            Spacer(modifier = Modifier.height(14.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("MATCH LEGS", color = GoMuted, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Row(
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .clickable {
                            legs = legs + ComposeLegDraft(
                                id = nextLegId++,
                                market = "BTTS Yes",
                                selection = "Both Teams to Score",
                                oddsText = "1.80"
                            )
                        }
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(Icons.Filled.Add, contentDescription = null, tint = GoGold, modifier = Modifier.size(16.dp))
                    Text("Add Leg", color = GoGold, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
            }
        }

        items(legs, key = { it.id }) { leg ->
            val idx = legs.indexOfFirst { it.id == leg.id }
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 6.dp)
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
                        Text("Leg #${idx + 1}", color = GoGold, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp)
                        IconButton(
                            onClick = {
                                if (legs.size > 1) legs = legs.filterNot { it.id == leg.id }
                            }
                        ) {
                            Icon(Icons.Filled.Delete, contentDescription = "Remove leg", tint = GoMuted)
                        }
                    }

                    // Fixture Picker Dropdown Trigger
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(GoCardInner)
                            .border(1.dp, GoBorderCode, RoundedCornerShape(10.dp))
                            .clickable { pickerForLegId = leg.id }
                            .padding(14.dp)
                    ) {
                        Column {
                            Text(
                                text = if (leg.home.isNotBlank() && leg.away.isNotBlank()) {
                                    "${leg.home} vs ${leg.away}"
                                } else {
                                    "Tap to select live/upcoming fixture..."
                                },
                                color = if (leg.home.isNotBlank()) GoWhite else GoMuted,
                                fontWeight = FontWeight.Bold,
                                fontSize = 14.sp
                            )
                            Text(
                                text = "${leg.league} · ${leg.kickoff}",
                                color = GoMuted,
                                fontSize = 11.sp
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))
                    Text("Market", color = GoWhite, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Spacer(modifier = Modifier.height(6.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        MARKET_OPTIONS.forEach { market ->
                            FilterPillButton(
                                text = market,
                                selected = leg.market == market,
                                onClick = {
                                    val sel = when (market) {
                                        "Home Win" -> if (leg.home.isNotBlank()) "${leg.home} Win" else "Home Win"
                                        "Away Win" -> if (leg.away.isNotBlank()) "${leg.away} Win" else "Away Win"
                                        else -> market
                                    }
                                    legs = legs.map {
                                        if (it.id == leg.id) it.copy(market = market, selection = sel) else it
                                    }
                                }
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))
                    Text("Odds", color = GoWhite, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Spacer(modifier = Modifier.height(4.dp))
                    OutlinedTextField(
                        value = leg.oddsText,
                        onValueChange = { txt ->
                            legs = legs.map { if (it.id == leg.id) it.copy(oddsText = txt) else it }
                        },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        colors = fieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("BOOKMAKER CODES (6 BOOKIES)", color = GoWhite, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                if (isAdmin) {
                    OutlinedButton(
                        enabled = !isConvertingCodes,
                        onClick = {
                            val sportyCode = bookingCodes["SportyBet TZ"]?.trim().orEmpty()
                            val oneXCode = bookingCodes["1xBet TZ"]?.trim().orEmpty()
                            val (sourceBookie, sourceCode) = when {
                                sportyCode.isNotEmpty() -> "SportyBet TZ" to sportyCode
                                oneXCode.isNotEmpty() -> "1xBet TZ" to oneXCode
                                else -> "SportyBet TZ" to ""
                            }
                            if (sourceCode.isEmpty()) {
                                onShowMessage("Enter a SportyBet TZ or 1xBet TZ code first to convert.")
                            } else {
                                onConvertCode(sourceBookie, sourceCode) { converted ->
                                    converted.forEach { (bookieName, code) ->
                                        bookingCodes[bookieName] = code
                                    }
                                }
                            }
                        },
                        shape = RoundedCornerShape(10.dp),
                        border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                            .copy(brush = SolidColor(GoGold)),
                        modifier = Modifier.testTag("convert_all_bookies_button")
                    ) {
                        if (isConvertingCodes) {
                            CircularProgressIndicator(color = GoGold, modifier = Modifier.size(14.dp), strokeWidth = 2.dp)
                            Spacer(modifier = Modifier.width(6.dp))
                        }
                        Text("Convert to All Bookies", color = GoGold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
            Spacer(modifier = Modifier.height(6.dp))
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                color = GoCard,
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    BOOKIES.forEach { b ->
                        OutlinedTextField(
                            value = bookingCodes[b.name].orEmpty(),
                            onValueChange = { bookingCodes[b.name] = it },
                            label = { Text("${b.name} (${b.badgeLabel}) · ${b.codeKey}") },
                            singleLine = true,
                            colors = fieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
            Button(
                onClick = {
                    val hasValidFixture = legs.any { it.home.isNotBlank() && it.away.isNotBlank() }
                    val invalidOdds = legs.any {
                        it.home.isNotBlank() && (it.oddsText.toDoubleOrNull() ?: 0.0) < 1.01
                    }
                    when {
                        slipTitle.trim().isEmpty() -> onShowMessage("Enter a title for your slip.")
                        !hasValidFixture -> onShowMessage("Select at least one football fixture from the picker.")
                        invalidOdds -> onShowMessage("Every selected leg needs valid odds (1.01 or higher).")
                        else -> onPublish(slipTitle.trim(), legs, bookingCodes.toMap(), publishAsSlipOfDay, publishAsAi)
                    }
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp)
                    .testTag("publish_slip_button"),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
            ) {
                Text("Publish Slip", fontWeight = FontWeight.Black, fontSize = 16.sp)
            }
        }
    }

    // Fixture Search Picker Dialog
    val activeLegId = pickerForLegId
    if (activeLegId != null) {
        var search by remember { mutableStateOf("") }
        val filteredFixtures = remember(fixtures, search) {
            fixtures.filter {
                search.isBlank() ||
                    it.home.contains(search, true) ||
                    it.away.contains(search, true) ||
                    it.league.contains(search, true)
            }
        }
        AlertDialog(
            onDismissRequest = { pickerForLegId = null },
            containerColor = GoCard,
            title = { Text("Select Fixture", color = GoWhite, fontWeight = FontWeight.Bold) },
            text = {
                Column(modifier = Modifier.fillMaxWidth()) {
                    OutlinedTextField(
                        value = search,
                        onValueChange = { search = it },
                        placeholder = { Text("Search team or league...", color = GoMuted) },
                        leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null, tint = GoMuted) },
                        singleLine = true,
                        colors = fieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    LazyColumn(modifier = Modifier.height(280.dp)) {
                        items(filteredFixtures, key = { it.fixtureId }) { fx ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable {
                                        legs = legs.map { l ->
                                            if (l.id == activeLegId) {
                                                val sel = when (l.market) {
                                                    "Home Win" -> "${fx.home} Win"
                                                    "Away Win" -> "${fx.away} Win"
                                                    else -> l.selection
                                                }
                                                l.copy(
                                                    fixtureId = fx.fixtureId,
                                                    home = fx.home,
                                                    away = fx.away,
                                                    league = fx.league,
                                                    kickoff = fx.kickoff,
                                                    selection = sel
                                                )
                                            } else l
                                        }
                                        pickerForLegId = null
                                    }
                                    .padding(vertical = 10.dp, horizontal = 8.dp)
                            ) {
                                Text(
                                    text = "${fx.home} vs ${fx.away}",
                                    color = GoWhite,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp
                                )
                                Text(
                                    text = "${fx.league} · ${fx.kickoff} · ${fx.sourceApi}",
                                    color = GoMuted,
                                    fontSize = 11.sp
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(1.dp)
                                    .background(GoBorder)
                            )
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { pickerForLegId = null }) {
                    Text("Close", color = GoGold, fontWeight = FontWeight.Bold)
                }
            }
        )
    }
}

package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.local.NapPickEntity
import com.example.data.local.TipsterEntity
import com.example.data.model.AccaSelection
import com.example.data.model.BookmakerInfo
import com.example.data.model.SlipWithDetails
import com.example.ui.components.BadgeTag
import com.example.ui.components.StreakRow
import com.example.ui.components.TipsterSparklineChart
import com.example.ui.components.UpcomingSlipCard
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoBorder
import com.example.ui.theme.GoCard
import com.example.ui.theme.GoCardInner
import com.example.ui.theme.GoGold
import com.example.ui.theme.GoGoldAvatar
import com.example.ui.theme.GoGoldBorder
import com.example.ui.theme.GoGreen
import com.example.ui.theme.GoGreenBg
import com.example.ui.theme.GoGreenBorder
import com.example.ui.theme.GoMuted
import com.example.ui.theme.GoWhite
import com.example.ui.theme.OutfitFamily

@Composable
fun TipsterProfileScreen(
    tipster: TipsterEntity,
    napPick: NapPickEntity?,
    slips: List<SlipWithDetails>,
    isFollowing: Boolean,
    defaultBookmaker: String,
    selectedAccaKeys: Set<String>,
    onBack: () -> Unit,
    onToggleFollow: () -> Unit,
    onSelectDefaultBookmaker: (String) -> Unit,
    onBetOnSlipBookie: (SlipWithDetails, BookmakerInfo) -> Unit,
    onToggleAccaSelection: (AccaSelection) -> Unit,
    onAddAllLegsToAcca: (SlipWithDetails) -> Unit,
    onShareSlip: (SlipWithDetails) -> Unit,
    onOpenSlipDetails: (Long) -> Unit,
    onToggleLike: (Long) -> Unit
) {
    BackHandler(onBack = onBack)

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(GoBlack),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 140.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = GoWhite)
                }
                Text(
                    text = "Tipster Profile",
                    fontFamily = OutfitFamily,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 18.sp,
                    color = GoWhite
                )
            }
            Spacer(modifier = Modifier.height(8.dp))
        }

        // Header Card
        item {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.5.dp, if (tipster.isAi) GoGreenBorder else GoGold, RoundedCornerShape(16.dp)),
                color = GoCard,
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            modifier = Modifier
                                .size(54.dp)
                                .clip(CircleShape)
                                .background(if (tipster.isAi) GoGreenBg else GoGoldAvatar)
                                .border(2.dp, if (tipster.isAi) GoGreen else GoGold, CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            val initials = tipster.name.split(" ")
                                .filter { it.isNotBlank() && it != "Coach" }
                                .take(2)
                                .joinToString("") { it.take(1) }
                                .uppercase()
                                .ifBlank { "GO" }
                            Text(initials, color = GoWhite, fontWeight = FontWeight.Black, fontSize = 18.sp)
                        }
                        Spacer(modifier = Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(tipster.name, style = MaterialTheme.typography.titleLarge, color = GoWhite)
                            Text(
                                text = "${tipster.title} · ${tipster.followersCount} followers",
                                color = if (tipster.isAi) GoGreen else GoGold,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            StreakRow(streak = tipster.streak)
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))
                    Button(
                        onClick = onToggleFollow,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(46.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (isFollowing) GoGreenBg else GoGold,
                            contentColor = if (isFollowing) GoGreen else GoBlack
                        )
                    ) {
                        Text(
                            if (isFollowing) "✓ Following ${tipster.name}" else "+ Follow Tipster",
                            fontWeight = FontWeight.Black
                        )
                    }

                    Spacer(modifier = Modifier.height(14.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(GoCardInner)
                            .padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        StatMini("ROI", "${if (tipster.roi >= 0) "+" else ""}${"%.1f".format(tipster.roi)}%", GoGreen)
                        StatMini("HIT RATE", "${tipster.hitRate}%", GoWhite)
                        StatMini("7D PROFIT", "${if (tipster.weeklyProfit >= 0) "+" else ""}${"%.1f".format(tipster.weeklyProfit)}u", GoGold)
                        StatMini("WON/SET", "${tipster.won}/${tipster.settled}", GoWhite)
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(GoCardInner)
                            .padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        StatMini("NAP PROFIT", "${if (tipster.napProfit >= 0) "+" else ""}${"%.1f".format(tipster.napProfit)}u", GoGold)
                        StatMini("NAP REC", tipster.napRecord, GoWhite)
                        StatMini("ACCA PROF", "${if (tipster.accaProfit >= 0) "+" else ""}${"%.1f".format(tipster.accaProfit)}u", GoGreen)
                        StatMini("ACCA REC", tipster.accaRecord, GoWhite)
                    }
                }
            }
        }

        // Profit Trend Chart
        item {
            Spacer(modifier = Modifier.height(16.dp))
            Text("7-Day Profit Trend (Units)", style = MaterialTheme.typography.headlineMedium, color = GoWhite)
            Spacer(modifier = Modifier.height(8.dp))
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                color = GoCard,
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    TipsterSparklineChart(csvPoints = tipster.sparklineCsv)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Day 1", color = GoMuted, fontSize = 10.sp)
                        Text("Flat 1-Unit Stake", color = GoGold, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                        Text("Today", color = GoMuted, fontSize = 10.sp)
                    }
                }
            }
        }

        // NAP of the Day
        if (napPick != null) {
            val accaKey = AccaSelection.key(napPick.fixtureId, napPick.market, napPick.selection)
            val isAdded = accaKey in selectedAccaKeys
            item {
                Spacer(modifier = Modifier.height(16.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Filled.Star, contentDescription = null, tint = GoGold, modifier = Modifier.size(18.dp))
                    Text("NAP of the Day", style = MaterialTheme.typography.headlineMedium, color = GoGold)
                }
                Spacer(modifier = Modifier.height(8.dp))
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.5.dp, GoGold, RoundedCornerShape(16.dp)),
                    color = GoCard,
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            BadgeTag(napPick.label.uppercase(), textColor = GoBlack, backgroundColor = GoGold)
                            Text(
                                "%.2f".format(napPick.odds),
                                fontFamily = OutfitFamily,
                                fontWeight = FontWeight.Black,
                                fontSize = 22.sp,
                                color = GoGold
                            )
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        Text("${napPick.home} vs ${napPick.away}", color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        Text("${napPick.league} · ${napPick.selection}", color = GoGold, fontSize = 12.sp)
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(napPick.confidenceNote, color = GoMuted, fontSize = 12.sp)
                        Spacer(modifier = Modifier.height(10.dp))
                        Button(
                            onClick = {
                                onToggleAccaSelection(
                                    AccaSelection(
                                        id = accaKey,
                                        fixtureId = napPick.fixtureId,
                                        matchLabel = "${napPick.home} vs ${napPick.away}",
                                        league = napPick.league,
                                        market = napPick.market,
                                        selection = napPick.selection,
                                        odds = napPick.odds,
                                        kickoff = napPick.kickoff
                                    )
                                )
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(46.dp),
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (isAdded) GoGreenBg else GoGold,
                                contentColor = if (isAdded) GoGreen else GoBlack
                            )
                        ) {
                            Icon(if (isAdded) Icons.Filled.Check else Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(if (isAdded) "Added to My Acca" else "Add NAP to My Acca", fontWeight = FontWeight.Black)
                        }
                    }
                }
            }
        }

        // All Slips
        item {
            Spacer(modifier = Modifier.height(18.dp))
            Text("All Tips & Slips (${slips.size})", style = MaterialTheme.typography.headlineMedium, color = GoWhite)
            Spacer(modifier = Modifier.height(6.dp))
        }
        if (slips.isEmpty()) {
            item {
                Text("No active slips published by this tipster yet.", color = GoMuted, modifier = Modifier.padding(vertical = 12.dp))
            }
        } else {
            items(slips, key = { it.slip.id }) { item ->
                UpcomingSlipCard(
                    item = item,
                    defaultBookmaker = defaultBookmaker,
                    isFollowingTipster = isFollowing,
                    onOpenDetails = { onOpenSlipDetails(item.slip.id) },
                    onSelectBookmaker = onSelectDefaultBookmaker,
                    onBetOnBookie = { b -> onBetOnSlipBookie(item, b) },
                    onAddAllLegsToAcca = { onAddAllLegsToAcca(item) },
                    onToggleFollow = onToggleFollow,
                    onShareSlip = { onShareSlip(item) },
                    onToggleLike = { onToggleLike(item.slip.id) }
                )
            }
        }
    }
}

@Composable
private fun StatMini(label: String, value: String, valueColor: androidx.compose.ui.graphics.Color) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(label, color = GoMuted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
        Text(value, color = valueColor, fontWeight = FontWeight.Black, fontSize = 13.sp)
    }
}

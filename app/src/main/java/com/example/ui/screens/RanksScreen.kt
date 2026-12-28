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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.local.TipsterEntity
import com.example.ui.components.BadgeTag
import com.example.ui.components.FilterPillButton
import com.example.ui.components.StreakRow
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoBorder
import com.example.ui.theme.GoBorderStrong
import com.example.ui.theme.GoCard
import com.example.ui.theme.GoCardAlt
import com.example.ui.theme.GoGold
import com.example.ui.theme.GoGoldBorder
import com.example.ui.theme.GoGreen
import com.example.ui.theme.GoMuted
import com.example.ui.theme.GoPillBg
import com.example.ui.theme.GoRedSoft
import com.example.ui.theme.GoWhite
import com.example.ui.theme.OutfitFamily
import java.util.Calendar

private val COMPETITION_TABS = listOf(
    "Overall",
    "Humans",
    "vs AI",
    "NAP Competition",
    "Acca Competition",
    "Hot This Week"
)

@Composable
fun RanksScreen(
    tipsters: List<TipsterEntity>,
    followedTipsterIds: Set<String>,
    onToggleFollow: (String) -> Unit,
    onOpenTipsterProfile: (String) -> Unit
) {
    var query by remember { mutableStateOf("") }
    var competitionTab by remember { mutableStateOf("Overall") }

    val daysLeftInMonth = remember {
        val cal = Calendar.getInstance()
        val maxDay = cal.getActualMaximum(Calendar.DAY_OF_MONTH)
        val today = cal.get(Calendar.DAY_OF_MONTH)
        (maxDay - today).coerceAtLeast(1)
    }

    val filtered = remember(tipsters, query, competitionTab) {
        val base = tipsters.filter { t ->
            val matchesQuery = query.isBlank() ||
                t.name.contains(query, ignoreCase = true) ||
                t.badge.contains(query, ignoreCase = true)
            val matchesTab = when (competitionTab) {
                "Humans" -> !t.isAi
                "vs AI" -> t.isAi || t.isFounder
                else -> true
            }
            matchesQuery && matchesTab
        }
        when (competitionTab) {
            "NAP Competition" -> base.sortedByDescending { it.napProfit }
            "Acca Competition" -> base.sortedByDescending { it.accaProfit }
            "Hot This Week" -> base.sortedByDescending { it.weeklyProfit }
            else -> base.sortedByDescending { it.roi }
        }
    }

    val topValueText = remember(filtered, competitionTab) {
        val first = filtered.firstOrNull() ?: return@remember "+0.0%"
        when (competitionTab) {
            "NAP Competition" -> "${if (first.napProfit >= 0) "+" else ""}${"%.1f".format(first.napProfit)}u"
            "Acca Competition" -> "${if (first.accaProfit >= 0) "+" else ""}${"%.1f".format(first.accaProfit)}u"
            "Hot This Week" -> "${if (first.weeklyProfit >= 0) "+" else ""}${"%.1f".format(first.weeklyProfit)}u"
            else -> "${if (first.roi >= 0) "+" else ""}${"%.1f".format(first.roi)}%"
        }
    }

    val metricLabel = when (competitionTab) {
        "NAP Competition" -> "Top NAP Profit"
        "Acca Competition" -> "Top Acca Profit"
        "Hot This Week" -> "Top 7D Profit"
        else -> "Top Verified ROI"
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(GoBlack),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 160.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Leaderboard",
                    fontFamily = OutfitFamily,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 20.sp,
                    color = GoWhite
                )
                BadgeTag("RESETS IN ${daysLeftInMonth}D", textColor = GoGold)
            }
            Spacer(modifier = Modifier.height(12.dp))
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text("Search tipster or AI model", color = GoMuted) },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = "Search", tint = GoMuted) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = GoCardAlt,
                    unfocusedContainerColor = GoCardAlt,
                    focusedBorderColor = GoGold,
                    unfocusedBorderColor = GoBorderStrong,
                    focusedTextColor = GoWhite,
                    unfocusedTextColor = GoWhite
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("ranks_search_input")
            )
        }

        // OLBG Competition Tabs
        item {
            Spacer(modifier = Modifier.height(14.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                COMPETITION_TABS.forEach { tab ->
                    FilterPillButton(
                        text = tab,
                        selected = competitionTab == tab,
                        onClick = { competitionTab = tab }
                    )
                }
            }
        }

        item {
            Spacer(modifier = Modifier.height(14.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Surface(
                    modifier = Modifier
                        .weight(1f)
                        .border(1.dp, GoGoldBorder, RoundedCornerShape(14.dp)),
                    color = GoCardAlt,
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Text(metricLabel, color = GoMuted, fontSize = 12.sp)
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = topValueText,
                            fontFamily = OutfitFamily,
                            fontWeight = FontWeight.Black,
                            fontSize = 24.sp,
                            color = GoGold
                        )
                        Text("↗ Monthly Table", color = GoGreen, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
                Surface(
                    modifier = Modifier
                        .weight(1f)
                        .border(1.dp, GoGoldBorder, RoundedCornerShape(14.dp)),
                    color = GoCardAlt,
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Text("Current Leader", color = GoMuted, fontSize = 12.sp)
                        Spacer(modifier = Modifier.height(6.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.EmojiEvents, contentDescription = null, tint = GoGold, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = filtered.firstOrNull()?.name?.split(" ")?.take(2)?.joinToString(" ") ?: "—",
                                fontFamily = OutfitFamily,
                                fontWeight = FontWeight.Black,
                                fontSize = 15.sp,
                                color = GoWhite,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        Spacer(modifier = Modifier.height(6.dp))
                        Text("WINNER BADGE", color = GoGold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        item {
            Spacer(modifier = Modifier.height(18.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = competitionTab,
                    style = MaterialTheme.typography.headlineMedium,
                    color = GoWhite
                )
                Text("Tap row for profile", color = GoMuted, fontSize = 11.sp)
            }
            Spacer(modifier = Modifier.height(8.dp))
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                color = GoCard,
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 4.dp)) {
                    if (filtered.isEmpty()) {
                        Text(
                            text = "No tipsters match \"$query\".",
                            color = GoMuted,
                            modifier = Modifier.padding(vertical = 20.dp)
                        )
                    } else {
                        filtered.forEachIndexed { idx, tipster ->
                            val isFollowing = tipster.id in followedTipsterIds
                            val (primaryMetric, subLabel, isPos) = when (competitionTab) {
                                "NAP Competition" -> Triple(
                                    "${if (tipster.napProfit >= 0) "+" else ""}${"%.1f".format(tipster.napProfit)}u",
                                    "NAP ${tipster.napRecord}",
                                    tipster.napProfit >= 0
                                )
                                "Acca Competition" -> Triple(
                                    "${if (tipster.accaProfit >= 0) "+" else ""}${"%.1f".format(tipster.accaProfit)}u",
                                    "Acca ${tipster.accaRecord}",
                                    tipster.accaProfit >= 0
                                )
                                "Hot This Week" -> Triple(
                                    "${if (tipster.weeklyProfit >= 0) "+" else ""}${"%.1f".format(tipster.weeklyProfit)}u",
                                    "7-day profit",
                                    tipster.weeklyProfit >= 0
                                )
                                else -> Triple(
                                    "${if (tipster.roi >= 0) "+" else ""}${"%.1f".format(tipster.roi)}%",
                                    "${tipster.won}/${tipster.settled} won",
                                    tipster.roi >= 0
                                )
                            }

                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { onOpenTipsterProfile(tipster.id) }
                                    .padding(vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Box(
                                    modifier = Modifier.width(28.dp),
                                    contentAlignment = Alignment.CenterStart
                                ) {
                                    if (idx == 0) {
                                        Icon(
                                            Icons.Filled.EmojiEvents,
                                            contentDescription = "Winner",
                                            tint = GoGold,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    } else {
                                        Text(
                                            text = "${idx + 1}",
                                            color = GoGold,
                                            fontFamily = OutfitFamily,
                                            fontWeight = FontWeight.Black,
                                            fontSize = 15.sp
                                        )
                                    }
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Text(
                                            text = tipster.name,
                                            color = GoWhite,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 13.sp,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f, fill = false)
                                        )
                                        if (idx == 0) {
                                            BadgeTag("CHAMP", textColor = GoBlack, backgroundColor = GoGold)
                                        }
                                    }
                                    Spacer(modifier = Modifier.height(2.dp))
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Text(
                                            text = "${tipster.badge} · $subLabel",
                                            color = GoMuted,
                                            fontSize = 10.sp
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(4.dp))
                                    StreakRow(streak = tipster.streak)
                                }
                                Column(
                                    horizontalAlignment = Alignment.End,
                                    modifier = Modifier.padding(horizontal = 8.dp)
                                ) {
                                    Text(
                                        text = primaryMetric,
                                        color = if (isPos) GoGreen else GoRedSoft,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 13.sp
                                    )
                                    Text(
                                        text = "${tipster.hitRate}% hit",
                                        color = GoMuted,
                                        fontSize = 10.sp
                                    )
                                }
                                Box(
                                    modifier = Modifier
                                        .minimumInteractiveComponentSize()
                                        .clip(RoundedCornerShape(6.dp))
                                        .background(if (isFollowing) GoGold else GoPillBg)
                                        .clickable { onToggleFollow(tipster.id) }
                                        .padding(horizontal = 10.dp, vertical = 6.dp)
                                ) {
                                    Text(
                                        text = if (isFollowing) "✓" else "+",
                                        color = if (isFollowing) GoBlack else GoGold,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 12.sp
                                    )
                                }
                            }
                            if (idx < filtered.lastIndex) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(1.dp)
                                        .background(GoPillBg)
                                )
                            }
                        }
                    }
                }
            }
        }

        // Performance Standards
        item {
            Spacer(modifier = Modifier.height(18.dp))
            Text(
                text = "Performance Standards",
                style = MaterialTheme.typography.headlineMedium,
                color = GoWhite
            )
            Spacer(modifier = Modifier.height(8.dp))
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                color = GoCard,
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("MONTHLY COMPETITIONS", color = GoMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "Leaderboards reset on the 1st of every month. Rank #1 earns the Winner Badge across Overall, NAP Competition, Acca Competition, Hot This Week, and vs AI.",
                        color = GoWhite,
                        style = MaterialTheme.typography.bodyLarge
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Staking Rule", color = GoMuted, fontSize = 13.sp)
                        Text("Flat 1-Unit", color = GoGold, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                }
            }
            Spacer(modifier = Modifier.height(10.dp))
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                color = GoCard,
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("AI STATISTICAL ESTIMATES", color = GoMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "GOLDENODDS AI Tipster is an algorithmic model based on historical Tanzanian & international football metrics.",
                        color = GoWhite,
                        style = MaterialTheme.typography.bodyLarge
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Model Status", color = GoMuted, fontSize = 13.sp)
                        Text("Read-Only", color = GoGold, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                }
            }
        }
    }
}

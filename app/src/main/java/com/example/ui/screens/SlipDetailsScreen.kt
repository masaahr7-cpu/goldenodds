package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.local.CommentEntity
import com.example.data.local.OddsComparisonEntity
import com.example.data.model.AccaSelection
import com.example.data.model.BookmakerInfo
import com.example.data.model.SlipWithDetails
import com.example.ui.components.ChooseBookieSection
import com.example.ui.components.OddsComparisonTable
import com.example.ui.components.StatusBadge
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoBorder
import com.example.ui.theme.GoBorderCode
import com.example.ui.theme.GoCard
import com.example.ui.theme.GoCardInner
import com.example.ui.theme.GoGold
import com.example.ui.theme.GoGoldBorder
import com.example.ui.theme.GoGreen
import com.example.ui.theme.GoGreenBg
import com.example.ui.theme.GoMuted
import com.example.ui.theme.GoWhite
import com.example.ui.theme.OutfitFamily

@Composable
fun SlipDetailsScreen(
    item: SlipWithDetails,
    comments: List<CommentEntity>,
    oddsComparisons: List<OddsComparisonEntity>,
    selectedAccaKeys: Set<String>,
    defaultBookmaker: String,
    isFollowingTipster: Boolean,
    isSignedIn: Boolean,
    onBack: () -> Unit,
    onOpenTipsterProfile: (String) -> Unit,
    onSelectDefaultBookmaker: (String) -> Unit,
    onToggleLike: () -> Unit,
    onToggleFollow: () -> Unit,
    onToggleAccaSelection: (AccaSelection) -> Unit,
    onAddAllLegsToAcca: () -> Unit,
    onAddComment: (String) -> Unit,
    onShareSlip: () -> Unit,
    onBetOnBookie: (BookmakerInfo) -> Unit
) {
    BackHandler(onBack = onBack)

    var commentDraft by remember { mutableStateOf("") }
    val returnTzs = Math.round(2000.0 * item.slip.totalOdds)
    val availableBookieNames = item.availableBookmakerCodes().map { it.first.name }.toSet()
    val firstLegOdds = remember(item.legs, oddsComparisons) {
        val fxIds = item.legs.map { it.fixtureId }.toSet()
        oddsComparisons.filter { it.fixtureId in fxIds }.groupBy { it.fixtureId }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(GoBlack),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 160.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = GoWhite)
                }
                Text(
                    text = "Slip Details",
                    fontFamily = OutfitFamily,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 18.sp,
                    color = GoWhite
                )
                IconButton(onClick = onShareSlip) {
                    Icon(Icons.Filled.Share, contentDescription = "Share slip", tint = GoGold)
                }
            }
            Spacer(modifier = Modifier.height(8.dp))
        }

        item {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, if (item.slip.isSlipOfDay) GoGold else GoBorder, RoundedCornerShape(16.dp)),
                color = GoCard,
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .clickable { onOpenTipsterProfile(item.slip.tipsterId) }
                        ) {
                            Text(item.slip.tipsterName, color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                            Text(
                                text = "${item.slip.tipsterRole} · View profile ›",
                                color = if (item.slip.isAi) GoGreen else GoGold,
                                fontSize = 12.sp
                            )
                        }
                        Box(
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (isFollowingTipster) GoGold else GoCardInner)
                                .border(1.dp, GoGoldBorder, RoundedCornerShape(8.dp))
                                .clickable(onClick = onToggleFollow)
                                .padding(horizontal = 12.dp, vertical = 8.dp)
                        ) {
                            Text(
                                text = if (isFollowingTipster) "Following" else "+ Follow",
                                color = if (isFollowingTipster) GoBlack else GoGold,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = item.slip.title,
                            style = MaterialTheme.typography.titleLarge,
                            color = GoWhite,
                            modifier = Modifier.weight(1f)
                        )
                        StatusBadge(item.slip.status)
                    }

                    Spacer(modifier = Modifier.height(12.dp))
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
                                text = "%.2f".format(item.slip.totalOdds),
                                fontFamily = OutfitFamily,
                                fontWeight = FontWeight.Black,
                                fontSize = 26.sp,
                                color = GoGold
                            )
                        }
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("LEGS", color = GoMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            Text(
                                text = "${item.legs.size} Matches",
                                color = GoWhite,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 14.sp
                            )
                        }
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("TZS 2,000 RET.", color = GoMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            Text(
                                text = "TZS ${"%,d".format(returnTzs)}",
                                color = GoGreen,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 14.sp
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = onAddAllLegsToAcca,
                            modifier = Modifier
                                .weight(1.3f)
                                .height(48.dp),
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                        ) {
                            Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Add All Legs", fontWeight = FontWeight.Black, fontSize = 13.sp)
                        }
                        OutlinedButton(
                            onClick = onToggleLike,
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp),
                            shape = RoundedCornerShape(12.dp),
                            border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                .copy(brush = SolidColor(if (item.isLikedByMe) GoGold else GoBorderCode)),
                            colors = ButtonDefaults.outlinedButtonColors(
                                containerColor = GoCardInner,
                                contentColor = if (item.isLikedByMe) GoGold else GoWhite
                            )
                        ) {
                            Icon(
                                imageVector = if (item.isLikedByMe) Icons.Filled.Favorite else Icons.Filled.FavoriteBorder,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("${item.likeCount}", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        // Legs breakdown with per-leg Add to My Acca toggle
        item {
            Spacer(modifier = Modifier.height(18.dp))
            Text("Legs Breakdown", style = MaterialTheme.typography.headlineMedium, color = GoWhite)
            Spacer(modifier = Modifier.height(8.dp))
        }
        items(item.legs, key = { it.id }) { leg ->
            val fxKey = leg.fixtureId.ifBlank { "${leg.home}_vs_${leg.away}" }
            val selKey = AccaSelection.key(fxKey, leg.market, leg.selection)
            val isAdded = selKey in selectedAccaKeys
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp)
                    .border(1.dp, if (isAdded) GoGold else GoBorder, RoundedCornerShape(14.dp)),
                color = GoCard,
                shape = RoundedCornerShape(14.dp)
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "${leg.home} vs ${leg.away}",
                            color = GoWhite,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp
                        )
                        Text(
                            text = "${leg.league} · ${leg.kickoff}",
                            color = GoMuted,
                            fontSize = 12.sp
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = "${leg.market}: ${leg.selection}",
                            color = GoGold,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 13.sp
                        )
                    }
                    Spacer(modifier = Modifier.width(8.dp))
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (isAdded) GoGold else GoCardInner)
                            .border(1.dp, GoGold, RoundedCornerShape(10.dp))
                            .clickable {
                                onToggleAccaSelection(
                                    AccaSelection(
                                        id = selKey,
                                        fixtureId = fxKey,
                                        matchLabel = "${leg.home} vs ${leg.away}",
                                        league = leg.league,
                                        market = leg.market,
                                        selection = leg.selection,
                                        odds = leg.odds,
                                        kickoff = leg.kickoff
                                    )
                                )
                            }
                            .padding(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Text(
                            text = "%.2f".format(leg.odds),
                            fontFamily = OutfitFamily,
                            fontWeight = FontWeight.Black,
                            fontSize = 16.sp,
                            color = if (isAdded) GoBlack else GoGold
                        )
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = if (isAdded) Icons.Filled.Check else Icons.Filled.Add,
                                contentDescription = null,
                                tint = if (isAdded) GoBlack else GoGold,
                                modifier = Modifier.size(11.dp)
                            )
                            Text(
                                text = if (isAdded) "Added" else "Acca",
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Black,
                                color = if (isAdded) GoBlack else GoGold
                            )
                        }
                    }
                }
            }
        }

        // Odds comparison table for legs with multi-bookie odds
        firstLegOdds.entries.take(2).forEach { (fxId, rows) ->
            val leg = item.legs.firstOrNull { it.fixtureId == fxId }
            if (leg != null && rows.isNotEmpty()) {
                item(key = "cmp_$fxId") {
                    Spacer(modifier = Modifier.height(14.dp))
                    OddsComparisonTable(
                        fixtureId = fxId,
                        matchLabel = "${leg.home} vs ${leg.away}",
                        league = leg.league,
                        kickoff = leg.kickoff,
                        rows = rows,
                        selectedKeys = selectedAccaKeys,
                        onToggleSelection = onToggleAccaSelection
                    )
                }
            }
        }

        // Choose Your Bookie — No Manual Copy
        item {
            Spacer(modifier = Modifier.height(18.dp))
            ChooseBookieSection(
                defaultBookmaker = defaultBookmaker,
                totalOdds = item.slip.totalOdds,
                availableBookieNames = availableBookieNames,
                onSelectBookmaker = onSelectDefaultBookmaker,
                onBetNow = onBetOnBookie
            )
            Spacer(modifier = Modifier.height(10.dp))
            OutlinedButton(
                onClick = onShareSlip,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp),
                shape = RoundedCornerShape(12.dp),
                border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                    .copy(brush = SolidColor(GoBorderCode))
            ) {
                Icon(Icons.Filled.Share, contentDescription = null, tint = GoGold, modifier = Modifier.size(16.dp))
                Spacer(modifier = Modifier.width(6.dp))
                Text("Share Slip to WhatsApp", color = GoWhite, fontWeight = FontWeight.ExtraBold)
            }
        }

        // Comments
        item {
            Spacer(modifier = Modifier.height(20.dp))
            Text(
                text = "Discussion (${comments.size})",
                style = MaterialTheme.typography.headlineMedium,
                color = GoWhite
            )
            Spacer(modifier = Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = commentDraft,
                    onValueChange = { commentDraft = it },
                    placeholder = {
                        Text(
                            if (isSignedIn) "Share tactical view..." else "Sign in to comment...",
                            color = GoMuted
                        )
                    },
                    colors = fieldColors(),
                    modifier = Modifier.weight(1f)
                )
                IconButton(
                    onClick = {
                        if (commentDraft.isNotBlank() || !isSignedIn) {
                            onAddComment(commentDraft)
                            commentDraft = ""
                        }
                    },
                    modifier = Modifier
                        .size(50.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(GoGold)
                ) {
                    Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Post comment", tint = GoBlack)
                }
            }
            Spacer(modifier = Modifier.height(10.dp))
        }

        if (comments.isEmpty()) {
            item {
                Text(
                    text = "No comments yet. Be the first to break down this slip.",
                    color = GoMuted,
                    fontSize = 13.sp,
                    modifier = Modifier.padding(vertical = 8.dp)
                )
            }
        } else {
            items(comments, key = { it.id }) { comment ->
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp)
                        .border(1.dp, GoBorder, RoundedCornerShape(12.dp)),
                    color = GoCard,
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Text(comment.authorName, color = GoGold, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(comment.body, color = GoWhite, fontSize = 13.sp)
                    }
                }
            }
        }
    }
}

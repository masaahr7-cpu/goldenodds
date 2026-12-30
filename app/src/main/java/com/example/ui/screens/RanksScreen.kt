package com.example.ui.screens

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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.remote.GlobalLeaderboardEntry
import com.example.data.remote.GlobalLeaderboardService
import com.example.ui.components.BadgeTag
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoBorder
import com.example.ui.theme.GoCard
import com.example.ui.theme.GoCardAlt
import com.example.ui.theme.GoGold
import com.example.ui.theme.GoGoldBorder
import com.example.ui.theme.GoGreen
import com.example.ui.theme.GoMuted
import com.example.ui.theme.GoPillBg
import com.example.ui.theme.GoWhite
import com.example.ui.theme.OutfitFamily
import com.example.ui.util.UserAvatarCircle

@Composable
fun RanksScreen(
    globalLeaderboard: List<GlobalLeaderboardEntry>,
    leaderboardIsGlobal: Boolean,
    leaderboardLoading: Boolean,
    currentUsername: String,
    onRefreshLeaderboard: () -> Unit
) {
    val myDocId = if (currentUsername.isBlank()) "" else GlobalLeaderboardService.safeDocId(currentUsername)
    val topEntry = globalLeaderboard.firstOrNull()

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
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = "Leaderboard",
                        fontFamily = OutfitFamily,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 20.sp,
                        color = GoWhite
                    )
                    BadgeTag(
                        text = if (leaderboardIsGlobal) "GLOBAL" else "OFFLINE",
                        textColor = if (leaderboardIsGlobal) GoGold else GoMuted
                    )
                }
                IconButton(
                    onClick = onRefreshLeaderboard,
                    modifier = Modifier.testTag("refresh_leaderboard_button")
                ) {
                    if (leaderboardLoading) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            strokeWidth = 2.dp,
                            color = GoGold
                        )
                    } else {
                        Icon(
                            imageVector = Icons.Filled.Refresh,
                            contentDescription = "Refresh leaderboard",
                            tint = GoGold
                        )
                    }
                }
            }
            if (!leaderboardIsGlobal) {
                Spacer(modifier = Modifier.height(6.dp))
                Text(
                    text = "Offline - showing this phone only",
                    color = GoMuted,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }
            Spacer(modifier = Modifier.height(12.dp))
        }

        if (topEntry != null) {
            item {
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
                            Text("Top Points", color = GoMuted, fontSize = 12.sp)
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                text = "${topEntry.points}",
                                fontFamily = OutfitFamily,
                                fontWeight = FontWeight.Black,
                                fontSize = 24.sp,
                                color = GoGold
                            )
                            Text("${topEntry.wins} wins", color = GoGreen, fontSize = 12.sp, fontWeight = FontWeight.Bold)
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
                                UserAvatarCircle(
                                    username = topEntry.username,
                                    photoBase64 = topEntry.photoBase64,
                                    size = 24.dp,
                                    fontSize = 11.sp
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = topEntry.username,
                                    fontFamily = OutfitFamily,
                                    fontWeight = FontWeight.Black,
                                    fontSize = 15.sp,
                                    color = GoWhite,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Spacer(modifier = Modifier.height(6.dp))
                            Text("RANK #1", color = GoGold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
                Spacer(modifier = Modifier.height(16.dp))
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Top 20 Players",
                    style = MaterialTheme.typography.headlineMedium,
                    color = GoWhite
                )
                Text(
                    text = "${globalLeaderboard.size} ranked",
                    color = GoMuted,
                    fontSize = 11.sp
                )
            }
            Spacer(modifier = Modifier.height(8.dp))

            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                color = GoCard,
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp)) {
                    if (globalLeaderboard.isEmpty()) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 32.dp, horizontal = 12.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Icon(
                                imageVector = Icons.Filled.EmojiEvents,
                                contentDescription = null,
                                tint = GoGold,
                                modifier = Modifier.size(34.dp)
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                            Text(
                                text = "No users yet - Be the first to rank!",
                                color = GoWhite,
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.sp,
                                textAlign = TextAlign.Center
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = "Save a slip with your account to enter the Top 20.",
                                color = GoMuted,
                                fontSize = 12.sp,
                                textAlign = TextAlign.Center
                            )
                        }
                    } else {
                        globalLeaderboard.forEachIndexed { idx, entry ->
                            val isMe = myDocId.isNotBlank() && entry.id == myDocId
                            val isTop3 = idx < 3
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Box(
                                    modifier = Modifier.width(34.dp),
                                    contentAlignment = Alignment.CenterStart
                                ) {
                                    Text(
                                        text = "#${idx + 1}",
                                        color = if (isTop3) GoGold else GoMuted,
                                        fontFamily = OutfitFamily,
                                        fontWeight = FontWeight.Black,
                                        fontSize = if (idx == 0) 15.sp else 13.sp
                                    )
                                }
                                UserAvatarCircle(
                                    username = entry.username,
                                    photoBase64 = entry.photoBase64,
                                    size = 36.dp,
                                    fontSize = 15.sp
                                )
                                Spacer(modifier = Modifier.width(10.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Text(
                                            text = entry.username,
                                            color = if (isMe) GoGold else GoWhite,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 14.sp,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f, fill = false)
                                        )
                                        if (isMe) {
                                            BadgeTag("YOU", textColor = GoBlack, backgroundColor = GoGold)
                                        }
                                    }
                                    Text(
                                        text = "${entry.wins} wins · ${entry.slips} slips",
                                        color = GoMuted,
                                        fontSize = 11.sp
                                    )
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    Text(
                                        text = "${entry.points} pts",
                                        color = GoGold,
                                        fontFamily = OutfitFamily,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 14.sp
                                    )
                                }
                            }
                            if (idx < globalLeaderboard.lastIndex) {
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
    }
}


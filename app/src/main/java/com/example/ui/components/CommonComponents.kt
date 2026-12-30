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
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.TrendingUp
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.NorthEast
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.automirrored.filled.ShowChart
import androidx.compose.material.icons.automirrored.outlined.ShowChart
import androidx.compose.material.icons.outlined.ContentPaste
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.example.data.model.AppScreen
import com.example.data.model.BOOKIES
import com.example.data.model.BookmakerInfo
import com.example.data.model.SlipWithDetails
import com.example.ui.theme.GoBadgeText
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoBorder
import com.example.ui.theme.GoBorderCode
import com.example.ui.theme.GoBorderStrong
import com.example.ui.theme.GoCard
import com.example.ui.theme.GoCardInner
import com.example.ui.theme.GoGold
import com.example.ui.theme.GoGoldAvatar
import com.example.ui.theme.GoGoldBorder
import com.example.ui.theme.GoGoldDeep
import com.example.ui.theme.GoGreen
import com.example.ui.theme.GoGreenBg
import com.example.ui.theme.GoGreenBorder
import com.example.ui.theme.GoLabel
import com.example.ui.theme.GoMuted
import com.example.ui.theme.GoNavActive
import com.example.ui.theme.GoNavBg
import com.example.ui.theme.GoPillBg
import com.example.ui.theme.GoRed
import com.example.ui.theme.GoSub
import com.example.ui.theme.GoWhite
import com.example.ui.theme.OutfitFamily

@Composable
fun CrownGlyph(
    color: Color = GoGold,
    size: Dp = 20.dp
) {
    Canvas(modifier = Modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val path = Path().apply {
            moveTo(w * 0.12f, h * 0.78f)
            lineTo(w * 0.08f, h * 0.30f)
            lineTo(w * 0.32f, h * 0.52f)
            lineTo(w * 0.50f, h * 0.18f)
            lineTo(w * 0.68f, h * 0.52f)
            lineTo(w * 0.92f, h * 0.30f)
            lineTo(w * 0.88f, h * 0.78f)
            close()
        }
        drawPath(path = path, color = color)
        drawRect(
            color = color,
            topLeft = androidx.compose.ui.geometry.Offset(w * 0.14f, h * 0.82f),
            size = androidx.compose.ui.geometry.Size(w * 0.72f, h * 0.08f)
        )
    }
}

@Composable
fun CrownCircle(
    size: Dp = 42.dp,
    cornerRadius: Dp? = null
) {
    val shape = if (cornerRadius != null) RoundedCornerShape(cornerRadius) else CircleShape
    Box(
        modifier = Modifier
            .size(size)
            .clip(shape)
            .background(GoBlack)
            .border(1.dp, GoGoldDeep, shape),
        contentAlignment = Alignment.Center
    ) {
        CrownGlyph(color = GoGold, size = size * 0.5f)
    }
}

@Composable
fun GoldenOddsHeader(
    avatarText: String,
    avatarPhotoBase64: String = "",
    headerUsername: String = "",
    unreadCount: Int,
    onBellClick: () -> Unit,
    onAvatarClick: () -> Unit,
    onBrandClick: () -> Unit = {}
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 6.dp, bottom = 14.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .minimumInteractiveComponentSize()
                .clip(CircleShape)
                .clickable(onClick = onBrandClick),
            contentAlignment = Alignment.Center
        ) {
            CrownCircle(size = 42.dp)
        }

        Column(
            modifier = Modifier.weight(1f),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = "GOLDENODDS",
                fontFamily = OutfitFamily,
                fontWeight = FontWeight.Black,
                fontSize = 18.sp,
                letterSpacing = 1.2.sp,
                color = GoWhite
            )
            Text(
                text = "Read the Game. Beat the Odds.",
                style = MaterialTheme.typography.labelMedium.copy(
                    fontWeight = FontWeight.Normal,
                    fontSize = 12.sp
                ),
                color = GoSub
            )
        }

        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("notifications_button")
                    .clickable(onClick = onBellClick),
                contentAlignment = Alignment.Center
            ) {
                Box(
                    modifier = Modifier
                        .size(38.dp)
                        .clip(CircleShape)
                        .background(GoPillBg),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Filled.Notifications,
                        contentDescription = "Notifications",
                        tint = GoGold,
                        modifier = Modifier.size(19.dp)
                    )
                }
                if (unreadCount > 0) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .offset(x = (-6).dp, y = 6.dp)
                            .size(16.dp)
                            .clip(CircleShape)
                            .background(GoRed),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = if (unreadCount > 9) "9+" else unreadCount.toString(),
                            color = GoWhite,
                            fontSize = 9.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            Row(
                modifier = Modifier
                    .offset(x = (-4).dp)
                    .minimumInteractiveComponentSize()
                    .clip(RoundedCornerShape(999.dp))
                    .testTag("avatar_button")
                    .clickable(onClick = onAvatarClick)
                    .padding(horizontal = 4.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                com.example.ui.util.UserAvatarCircle(
                    username = headerUsername.ifBlank { avatarText },
                    photoBase64 = avatarPhotoBase64,
                    size = 36.dp,
                    fontSize = 14.sp
                )
                if (headerUsername.isNotBlank()) {
                    Text(
                        text = headerUsername.take(10),
                        fontFamily = OutfitFamily,
                        fontWeight = FontWeight.Bold,
                        fontSize = 11.sp,
                        color = GoGold,
                        maxLines = 1
                    )
                }
            }
        }
    }
}

@Composable
fun FloatingBottomNav(
    currentScreen: AppScreen,
    onSelect: (AppScreen) -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .windowInsetsPadding(WindowInsets.navigationBars)
            .padding(bottom = 12.dp, start = 12.dp, end = 12.dp),
        contentAlignment = Alignment.Center
    ) {
        Row(
            modifier = Modifier
                .widthIn(max = 460.dp)
                .fillMaxWidth()
                .clip(RoundedCornerShape(34.dp))
                .background(GoNavBg.copy(alpha = 0.96f))
                .border(1.dp, GoBorderStrong, RoundedCornerShape(34.dp))
                .padding(horizontal = 8.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            NavPillItem(
                label = "Home",
                selected = currentScreen == AppScreen.HOME,
                icon = if (currentScreen == AppScreen.HOME) Icons.Filled.Home else Icons.Outlined.Home,
                testTag = "nav_home",
                onClick = { onSelect(AppScreen.HOME) }
            )
            NavPillItem(
                label = "Live",
                selected = currentScreen == AppScreen.LIVE,
                icon = if (currentScreen == AppScreen.LIVE) Icons.AutoMirrored.Filled.ShowChart else Icons.AutoMirrored.Outlined.ShowChart,
                testTag = "nav_live",
                onClick = { onSelect(AppScreen.LIVE) }
            )
            NavPillItem(
                label = "Paste",
                selected = currentScreen == AppScreen.PASTE_SLIP,
                icon = if (currentScreen == AppScreen.PASTE_SLIP) Icons.Filled.ContentPaste else Icons.Outlined.ContentPaste,
                testTag = "nav_paste_slip",
                onClick = { onSelect(AppScreen.PASTE_SLIP) }
            )
            NavPillItem(
                label = "Ranks",
                selected = currentScreen == AppScreen.RANKS,
                icon = Icons.AutoMirrored.Filled.TrendingUp,
                testTag = "nav_ranks",
                onClick = { onSelect(AppScreen.RANKS) }
            )
            NavPillItem(
                label = "Account",
                selected = currentScreen == AppScreen.ACCOUNT,
                icon = if (currentScreen == AppScreen.ACCOUNT) Icons.Filled.Person else Icons.Outlined.Person,
                testTag = "nav_account",
                onClick = { onSelect(AppScreen.ACCOUNT) }
            )

            Box(
                modifier = Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(
                        Brush.linearGradient(
                            colors = listOf(GoGold, Color(0xFFDAA520))
                        )
                    )
                    .border(2.dp, GoBlack, CircleShape)
                    .testTag("nav_compose")
                    .clickable { onSelect(AppScreen.COMPOSE) },
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Filled.Add,
                    contentDescription = "Compose Slip",
                    tint = GoBlack,
                    modifier = Modifier.size(28.dp)
                )
            }
        }
    }
}

@Composable
private fun NavPillItem(
    label: String,
    selected: Boolean,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    testTag: String,
    onClick: () -> Unit
) {
    Column(
        modifier = Modifier
            .minimumInteractiveComponentSize()
            .clip(RoundedCornerShape(24.dp))
            .background(if (selected) GoNavActive else Color.Transparent)
            .testTag(testTag)
            .clickable(onClick = onClick)
            .padding(horizontal = 7.dp, vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Icon(
            imageVector = icon,
            contentDescription = label,
            tint = if (selected) GoGold else GoLabel,
            modifier = Modifier.size(20.dp)
        )
        Spacer(modifier = Modifier.height(2.dp))
        Text(
            text = label,
            fontSize = 10.sp,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            color = if (selected) GoGold else GoLabel,
            maxLines = 1
        )
    }
}

@Composable
fun BadgeTag(
    text: String,
    textColor: Color = GoBadgeText,
    backgroundColor: Color = GoPillBg,
    borderColor: Color? = null
) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(6.dp))
            .background(backgroundColor)
            .then(
                if (borderColor != null) Modifier.border(1.dp, borderColor, RoundedCornerShape(6.dp))
                else Modifier
            )
            .padding(horizontal = 8.dp, vertical = 4.dp)
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            color = textColor,
            maxLines = 1
        )
    }
}

@Composable
fun StatusBadge(status: String) {
    val (bg, fg, border) = when (status.uppercase()) {
        "WON" -> Triple(GoGreenBg, GoGreen, GoGreenBorder)
        "LOST" -> Triple(Color(0xFF2B0E0E), GoRed, Color(0xFF6B1E1E))
        else -> Triple(Color(0xFF231C06), GoGold, GoGoldBorder)
    }
    BadgeTag(text = status.uppercase(), textColor = fg, backgroundColor = bg, borderColor = border)
}

@Composable
fun TeamLogoCrest(
    logoUrl: String,
    fallbackText: String,
    borderColor: Color = GoGoldDeep,
    textColor: Color = GoGold,
    size: Dp = 48.dp
) {
    Box(
        modifier = Modifier
            .size(size)
            .clip(CircleShape)
            .background(GoBlack)
            .border(1.dp, borderColor, CircleShape),
        contentAlignment = Alignment.Center
    ) {
        if (logoUrl.isNotBlank()) {
            AsyncImage(
                model = logoUrl,
                contentDescription = fallbackText,
                contentScale = ContentScale.Fit,
                modifier = Modifier
                    .size(size - 10.dp)
                    .clip(CircleShape)
            )
        } else {
            Text(
                text = fallbackText.take(3).uppercase(),
                fontFamily = OutfitFamily,
                fontWeight = FontWeight.Black,
                fontSize = 13.sp,
                color = textColor
            )
        }
    }
}

@Composable
fun BookingCodeRow(
    slip: SlipWithDetails,
    bookmakers: List<String> = listOf("SportyBet TZ", "1xBet TZ", "Melbet", "BetWinner", "MSport", "Betway"),
    onCopyCode: (String, String) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = "Booking Codes:",
            style = MaterialTheme.typography.bodyMedium,
            color = GoMuted
        )
        bookmakers.forEach { name ->
            val code = slip.codeForBookmaker(name)
            Row(
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .clip(RoundedCornerShape(7.dp))
                    .background(GoPillBg)
                    .border(1.dp, GoBorderCode, RoundedCornerShape(7.dp))
                    .clickable { onCopyCode(name, code) }
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    text = "$name: $code",
                    color = GoGold,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1
                )
                Icon(
                    imageVector = Icons.Filled.ContentCopy,
                    contentDescription = "Copy $name code",
                    tint = GoGold,
                    modifier = Modifier.size(12.dp)
                )
            }
        }
    }
}

@Composable
fun BookmakerGrid(
    slip: SlipWithDetails,
    onBetClick: (BookmakerInfo, String) -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        BOOKIES.chunked(2).forEach { pair ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                pair.forEach { bookie ->
                    val code = slip.codeForBookmaker(bookie.name)
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp)
                            .clip(RoundedCornerShape(11.dp))
                            .background(GoCardInner)
                            .border(1.dp, GoGoldBorder, RoundedCornerShape(11.dp))
                            .testTag("bet_${bookie.shortPrefix.lowercase()}")
                            .clickable { onBetClick(bookie, code) }
                            .padding(horizontal = 10.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center
                        ) {
                            Text(
                                text = "Bet on ",
                                color = GoWhite,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp,
                                maxLines = 1
                            )
                            Text(
                                text = bookie.name,
                                color = GoGold,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 12.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Spacer(modifier = Modifier.width(3.dp))
                            Icon(
                                imageVector = Icons.Filled.NorthEast,
                                contentDescription = null,
                                tint = GoWhite,
                                modifier = Modifier.size(12.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun UpcomingSlipCard(
    item: SlipWithDetails,
    defaultBookmaker: String,
    isFollowingTipster: Boolean,
    onOpenDetails: () -> Unit,
    onSelectBookmaker: (String) -> Unit,
    onBetOnBookie: (BookmakerInfo) -> Unit,
    onAddAllLegsToAcca: () -> Unit,
    onToggleFollow: () -> Unit,
    onShareSlip: () -> Unit,
    onToggleLike: () -> Unit
) {
    val isAi = item.slip.isAi
    val availableBookieNames = item.availableBookmakerCodes().map { it.first.name }.toSet()
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 6.dp)
            .clip(RoundedCornerShape(16.dp))
            .border(
                width = 1.dp,
                color = if (isAi) GoGreenBorder else GoBorder,
                shape = RoundedCornerShape(16.dp)
            )
            .testTag("slip_card_${item.slip.id}")
            .clickable(onClick = onOpenDetails),
        color = GoCard,
        shape = RoundedCornerShape(16.dp)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = item.slip.tipsterName,
                        color = GoWhite,
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp
                    )
                    Text(
                        text = item.slip.tipsterRole,
                        color = if (isAi) GoGreen else GoGold,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    if (item.slip.status != "PENDING") {
                        StatusBadge(item.slip.status)
                    }
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .border(1.dp, GoGoldBorder, RoundedCornerShape(8.dp))
                            .padding(horizontal = 8.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Schedule,
                            contentDescription = null,
                            tint = GoGold,
                            modifier = Modifier.size(12.dp)
                        )
                        Text(
                            text = item.slip.timeLabel,
                            color = GoGold,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))
            Text(
                text = item.slip.title,
                style = MaterialTheme.typography.titleLarge,
                color = GoWhite
            )

            if (isAi) {
                Spacer(modifier = Modifier.height(10.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(GoGreenBg)
                        .border(1.dp, GoGreenBorder, RoundedCornerShape(10.dp))
                        .padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.AutoAwesome,
                        contentDescription = null,
                        tint = GoGreen,
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        text = "Statistical estimate based on expected goals xG & historical form.",
                        color = GoGreen,
                        fontSize = 12.sp
                    )
                }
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
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "${item.legs.size} Matches",
                        color = GoWhite,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 14.sp
                    )
                }
                Row(
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .clip(RoundedCornerShape(8.dp))
                        .clickable(onClick = onToggleLike)
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        imageVector = if (item.isLikedByMe) Icons.Filled.Favorite else Icons.Filled.FavoriteBorder,
                        contentDescription = "Like slip",
                        tint = if (item.isLikedByMe) GoGold else GoWhite,
                        modifier = Modifier.size(16.dp)
                    )
                    Text(item.likeCount.toString(), color = GoWhite, fontSize = 13.sp)
                }
            }

            Spacer(modifier = Modifier.height(12.dp))
            // OLBG Tipster Slip Action Bar: Add All Legs, Follow, Share, Comments
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Box(
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .clip(RoundedCornerShape(10.dp))
                        .background(GoGold)
                        .clickable(onClick = onAddAllLegsToAcca)
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text("+ Add All Legs to My Acca", color = GoBlack, fontSize = 11.sp, fontWeight = FontWeight.Black, maxLines = 1)
                }
                Box(
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (isFollowingTipster) GoGreenBg else GoPillBg)
                        .border(1.dp, if (isFollowingTipster) GoGreen else GoBorderCode, RoundedCornerShape(10.dp))
                        .clickable(onClick = onToggleFollow)
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = if (isFollowingTipster) "Following" else "Follow",
                        color = if (isFollowingTipster) GoGreen else GoWhite,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1
                    )
                }
                Box(
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .clip(RoundedCornerShape(10.dp))
                        .background(GoPillBg)
                        .border(1.dp, GoBorderCode, RoundedCornerShape(10.dp))
                        .clickable(onClick = onShareSlip)
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text("Share", color = GoWhite, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                }
                Box(
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .clip(RoundedCornerShape(10.dp))
                        .background(GoPillBg)
                        .border(1.dp, GoBorderCode, RoundedCornerShape(10.dp))
                        .clickable(onClick = onOpenDetails)
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text("Comments (${item.commentCount})", color = GoWhite, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                }
            }

            Spacer(modifier = Modifier.height(12.dp))
            ChooseBookieSection(
                defaultBookmaker = defaultBookmaker,
                totalOdds = item.slip.totalOdds,
                availableBookieNames = availableBookieNames,
                onSelectBookmaker = onSelectBookmaker,
                onBetNow = onBetOnBookie
            )
        }
    }
}

@Composable
fun ResponsibleGamingBanner(
    onOpenResponsibleGaming: () -> Unit,
    onOpenPrivacy: () -> Unit,
    onOpenTerms: () -> Unit
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 12.dp)
            .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
        color = GoCard,
        shape = RoundedCornerShape(16.dp)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(5.dp))
                        .border(1.dp, GoRed, RoundedCornerShape(5.dp))
                        .padding(horizontal = 6.dp, vertical = 3.dp)
                ) {
                    Text("18+ ONLY", color = GoRed, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                }
                Text(
                    text = "Informational & Tactical Predictions Only",
                    color = GoWhite,
                    fontWeight = FontWeight.Bold,
                    fontSize = 13.sp
                )
            }
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = "Predictions do not guarantee wins. No real-money wagers accepted in this app. Responsible Gaming Helpline (GBT Tanzania): 0800 110 051.",
                color = GoMuted,
                style = MaterialTheme.typography.bodyMedium
            )
            Spacer(modifier = Modifier.height(10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = "Responsible Gaming",
                    color = GoGold,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .clickable(onClick = onOpenResponsibleGaming)
                        .padding(vertical = 8.dp)
                )
                Text(
                    text = "Privacy",
                    color = GoSub,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .clickable(onClick = onOpenPrivacy)
                        .padding(vertical = 8.dp)
                )
                Text(
                    text = "Terms",
                    color = GoSub,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .clickable(onClick = onOpenTerms)
                        .padding(vertical = 8.dp)
                )
            }
        }
    }
}

@Composable
fun FilterPillButton(
    text: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .minimumInteractiveComponentSize()
            .clip(RoundedCornerShape(20.dp))
            .background(if (selected) GoWhite else GoPillBg)
            .clickable(onClick = onClick)
            .padding(horizontal = 15.dp, vertical = 9.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = text,
            color = if (selected) GoBlack else GoWhite,
            fontWeight = FontWeight.Bold,
            fontSize = 13.sp,
            maxLines = 1,
            textAlign = TextAlign.Center
        )
    }
}

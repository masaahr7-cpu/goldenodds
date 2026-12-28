package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Error
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.ApiTestResult
import com.example.data.model.ServiceConfig
import com.example.data.model.SlipSystemMetrics
import com.example.data.model.SlipWithDetails
import com.example.ui.components.FilterPillButton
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
import com.example.ui.theme.GoRed
import com.example.ui.theme.GoWhite
import com.example.ui.theme.OutfitFamily
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun AdminPanelScreen(
    initialTab: String = "Slips",
    slips: List<SlipWithDetails>,
    config: ServiceConfig,
    firebaseProjectId: String,
    firebaseDatabaseId: String,
    isAdminRole: Boolean,
    apiTestResults: List<ApiTestResult>,
    isTestingApis: Boolean,
    isSeedingFirestore: Boolean,
    systemMetrics: SlipSystemMetrics = SlipSystemMetrics(),
    isLoadingSystemMetrics: Boolean = false,
    onBack: () -> Unit,
    onOpenCompose: () -> Unit,
    onSetSlipStatus: (Long, String) -> Unit,
    onSetApproved: (Long, Boolean) -> Unit,
    onSetSlipOfDay: (Long) -> Unit,
    onUpdateBookingCode: (Long, String, String) -> Unit,
    onSendNotification: (String, String) -> Unit,
    onTestConnections: () -> Unit,
    onRefreshSystemMetrics: () -> Unit = {},
    onForceRefreshFixtures: () -> Unit,
    onSeedFirestore: () -> Unit,
    onSaveManualFixture: (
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
    BackHandler(onBack = onBack)

    var tab by remember(initialTab, isAdminRole) {
        mutableStateOf(if (isAdminRole) initialTab else "Live & Cloud")
    }
    var editCodeSlip by remember { mutableStateOf<SlipWithDetails?>(null) }

    // Notification composer state
    var notifTitle by remember { mutableStateOf("") }
    var notifBody by remember { mutableStateOf("") }

    // Manual Tanzania Premier League live score state
    var tzFixtureId by remember { mutableStateOf("seed_derby_1") }
    var tzHome by remember { mutableStateOf("Simba SC") }
    var tzAway by remember { mutableStateOf("Young Africans") }
    var tzHomeScore by remember { mutableStateOf("1") }
    var tzAwayScore by remember { mutableStateOf("1") }
    var tzStatus by remember { mutableStateOf("LIVE") }
    var tzMinute by remember { mutableStateOf("67'") }
    var tzKickoff by remember { mutableStateOf("Today 16:00 EAT") }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(GoBlack),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 112.dp)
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
                    text = if (tab == "Live & Cloud") "Live & Cloud" else if (tab == "System") "System Status" else "Admin Panel",
                    fontFamily = OutfitFamily,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 18.sp,
                    color = GoWhite
                )
                Spacer(modifier = Modifier.width(48.dp))
            }
            Spacer(modifier = Modifier.height(10.dp))

            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (isAdminRole) {
                    FilterPillButton("Slips", tab == "Slips", { tab = "Slips" })
                    FilterPillButton("TZ Live", tab == "TZ Live", { tab = "TZ Live" })
                    FilterPillButton("System", tab == "System", {
                        tab = "System"
                        onRefreshSystemMetrics()
                    })
                }
                FilterPillButton("Live & Cloud", tab == "Live & Cloud" || tab == "ESPN & Firebase", { tab = "Live & Cloud" })
                if (isAdminRole) {
                    FilterPillButton("Alerts", tab == "Alerts", { tab = "Alerts" })
                }
            }
            Spacer(modifier = Modifier.height(14.dp))
        }

        when (tab) {
            "Slips" -> {
                item {
                    Button(
                        onClick = onOpenCompose,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                    ) {
                        Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Create Slip of the Day / AI Slip", fontWeight = FontWeight.ExtraBold)
                    }
                    Spacer(modifier = Modifier.height(12.dp))
                }

                items(slips, key = { it.slip.id }) { item ->
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 6.dp)
                            .border(
                                1.dp,
                                if (item.slip.isSlipOfDay) GoGold else GoBorder,
                                RoundedCornerShape(14.dp)
                            ),
                        color = GoCard,
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(item.slip.title, color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                    Text(
                                        text = "${item.slip.tipsterName} · ${"%.2f".format(item.slip.totalOdds)}x",
                                        color = GoMuted,
                                        fontSize = 12.sp
                                    )
                                }
                                StatusBadge(item.slip.status)
                            }
                            Spacer(modifier = Modifier.height(10.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                listOf("WON", "LOST", "PENDING").forEach { st ->
                                    FilterPillButton(
                                        text = st,
                                        selected = item.slip.status == st,
                                        onClick = { onSetSlipStatus(item.slip.id, st) }
                                    )
                                }
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = { onSetSlipOfDay(item.slip.id) },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(10.dp),
                                    border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                        .copy(brush = SolidColor(GoGoldBorder))
                                ) {
                                    Text(
                                        text = if (item.slip.isSlipOfDay) "★ Slip of Day" else "Set Official",
                                        color = GoGold,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                                OutlinedButton(
                                    onClick = { editCodeSlip = item },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(10.dp),
                                    border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                        .copy(brush = SolidColor(GoBorderCode))
                                ) {
                                    Text("Edit Codes", color = GoWhite, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                text = if (item.slip.approved) "Approved (Visible on Home) — tap to hide" else "Pending Review — tap to approve",
                                color = if (item.slip.approved) GoGreen else GoGold,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier
                                    .clickable { onSetApproved(item.slip.id, !item.slip.approved) }
                                    .padding(vertical = 6.dp)
                            )
                        }
                    }
                }
            }

            "Live & Cloud", "ESPN & Firebase" -> {
                item {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, GoGoldBorder, RoundedCornerShape(16.dp)),
                        color = GoCard,
                        shape = RoundedCornerShape(16.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                "Firebase Cloud Firestore",
                                style = MaterialTheme.typography.titleLarge,
                                color = GoGold
                            )
                            Text(
                                "Connected automatically via app/google-services.json & firebase_applet_config.xml. Real-time onSnapshot listeners sync tipsters, slips, fixtures, and saved accas.",
                                color = GoMuted,
                                fontSize = 12.sp
                            )
                            Text("Project ID: $firebaseProjectId", color = GoWhite, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            Text("Database ID: $firebaseDatabaseId", color = GoGreen, fontSize = 11.sp)
                            Spacer(modifier = Modifier.height(4.dp))
                            Button(
                                onClick = onSeedFirestore,
                                enabled = !isSeedingFirestore,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("seed_firestore_button"),
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                            ) {
                                if (isSeedingFirestore) {
                                    CircularProgressIndicator(color = GoBlack, modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                                } else {
                                    Text("Seed Firestore (Magazi, Nelly, AI & Slip)", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                                }
                            }
                        }
                    }
                    Spacer(modifier = Modifier.height(12.dp))

                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                        color = GoCard,
                        shape = RoundedCornerShape(16.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                "ESPN Free Live Scoreboard",
                                style = MaterialTheme.typography.titleLarge,
                                color = GoWhite
                            )
                            Text(
                                "No API key required. Auto-refreshes every 60s across 9 leagues: Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Eredivisie, Primeira Liga, Champions League & Europa League. Falls back to cached / seeded matches when offline.",
                                color = GoMuted,
                                fontSize = 12.sp
                            )
                            val lastSyncLabel = if (config.lastLiveSyncMs > 0) {
                                SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date(config.lastLiveSyncMs))
                            } else "Not yet synced"
                            Text(
                                text = "Status: ${config.lastSyncSource} · Last Sync: $lastSyncLabel",
                                color = if (config.lastSyncWasOnline) GoGreen else GoGold,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = onTestConnections,
                            enabled = !isTestingApis,
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp)
                                .testTag("test_connections_button"),
                            shape = RoundedCornerShape(12.dp),
                            border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                .copy(brush = SolidColor(GoGoldBorder))
                        ) {
                            if (isTestingApis) {
                                CircularProgressIndicator(color = GoGold, modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                            } else {
                                Text("Test ESPN & Firebase", color = GoGold, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                            }
                        }
                        OutlinedButton(
                            onClick = onForceRefreshFixtures,
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp),
                            shape = RoundedCornerShape(12.dp),
                            border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                .copy(brush = SolidColor(GoBorderCode))
                        ) {
                            Icon(Icons.Filled.Refresh, contentDescription = null, tint = GoWhite, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Sync Fixtures Now", color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                        }
                    }

                    if (apiTestResults.isNotEmpty()) {
                        Spacer(modifier = Modifier.height(14.dp))
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, GoBorder, RoundedCornerShape(14.dp)),
                            color = GoCard,
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text("Connection Status", color = GoWhite, fontWeight = FontWeight.Bold)
                                apiTestResults.forEach { res ->
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Icon(
                                            imageVector = if (res.ok) Icons.Filled.CheckCircle else Icons.Filled.Error,
                                            contentDescription = null,
                                            tint = if (res.ok) GoGreen else GoRed,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Column {
                                            Text(res.service, color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                            Text(
                                                res.message,
                                                color = if (res.ok) GoGreen else GoMuted,
                                                fontSize = 11.sp
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            "System" -> {
                if (isAdminRole) {
                    item {
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, GoGoldBorder, RoundedCornerShape(16.dp)),
                            color = GoCard,
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "Slip Service Status",
                                            style = MaterialTheme.typography.titleLarge,
                                            color = GoGold
                                        )
                                        val checkedText = if (systemMetrics.checkedAtMs > 0) {
                                            "Updated ${SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date(systemMetrics.checkedAtMs))}"
                                        } else {
                                            "Tap Refresh to check live status"
                                        }
                                        Text(checkedText, color = GoMuted, fontSize = 11.sp)
                                    }
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(if (systemMetrics.online) GoGreenBg else GoCardInner)
                                            .border(
                                                1.dp,
                                                if (systemMetrics.online) GoGreen else GoRed,
                                                RoundedCornerShape(8.dp)
                                            )
                                            .padding(horizontal = 10.dp, vertical = 5.dp)
                                    ) {
                                        Text(
                                            text = if (systemMetrics.online) "● ONLINE" else "● OFFLINE",
                                            color = if (systemMetrics.online) GoGreen else GoRed,
                                            fontWeight = FontWeight.Black,
                                            fontSize = 11.sp
                                        )
                                    }
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    SystemMetricCard(
                                        label = "Credits Remaining",
                                        value = systemMetrics.creditsRemaining?.let { "%,d".format(it) } ?: "—",
                                        valueColor = GoGold,
                                        modifier = Modifier.weight(1f)
                                    )
                                    SystemMetricCard(
                                        label = "Views Today",
                                        value = "%,d".format(systemMetrics.viewsToday),
                                        valueColor = GoWhite,
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    SystemMetricCard(
                                        label = "Conversions Today",
                                        value = "%,d".format(systemMetrics.conversionsToday),
                                        valueColor = GoGreen,
                                        modifier = Modifier.weight(1f)
                                    )
                                    SystemMetricCard(
                                        label = "Service Status",
                                        value = if (systemMetrics.online) "Online" else "Offline",
                                        valueColor = if (systemMetrics.online) GoGreen else GoRed,
                                        modifier = Modifier.weight(1f)
                                    )
                                }

                                Button(
                                    onClick = onRefreshSystemMetrics,
                                    enabled = !isLoadingSystemMetrics,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp)
                                        .testTag("refresh_system_status_button"),
                                    shape = RoundedCornerShape(12.dp),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = GoGold,
                                        contentColor = GoBlack
                                    )
                                ) {
                                    if (isLoadingSystemMetrics) {
                                        CircularProgressIndicator(
                                            color = GoBlack,
                                            modifier = Modifier.size(16.dp),
                                            strokeWidth = 2.dp
                                        )
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text("Checking...", fontWeight = FontWeight.ExtraBold)
                                    } else {
                                        Icon(
                                            Icons.Filled.Refresh,
                                            contentDescription = null,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text("Refresh Status", fontWeight = FontWeight.ExtraBold)
                                    }
                                }
                            }
                        }

                        if (systemMetrics.clicksByBookie.isNotEmpty()) {
                            Spacer(modifier = Modifier.height(12.dp))
                            Surface(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .border(1.dp, GoBorder, RoundedCornerShape(14.dp)),
                                color = GoCard,
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Column(
                                    modifier = Modifier.padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        "Bet Clicks by Bookie",
                                        color = GoWhite,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 14.sp
                                    )
                                    systemMetrics.clicksByBookie.entries
                                        .sortedByDescending { it.value }
                                        .forEach { (bookie, count) ->
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clip(RoundedCornerShape(8.dp))
                                                    .background(GoCardInner)
                                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                                horizontalArrangement = Arrangement.SpaceBetween
                                            ) {
                                                Text(bookie, color = GoWhite, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                                Text(count.toString(), color = GoGold, fontSize = 12.sp, fontWeight = FontWeight.Black)
                                            }
                                        }
                                }
                            }
                        }

                        if (systemMetrics.trendingSlips.isNotEmpty()) {
                            Spacer(modifier = Modifier.height(12.dp))
                            Surface(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .border(1.dp, GoBorder, RoundedCornerShape(14.dp)),
                                color = GoCard,
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Column(
                                    modifier = Modifier.padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        "Trending Pasted Slips",
                                        color = GoWhite,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 14.sp
                                    )
                                    systemMetrics.trendingSlips.take(8).forEach { s ->
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(8.dp))
                                                .background(GoCardInner)
                                                .padding(horizontal = 12.dp, vertical = 8.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    "${s.bookmakerName} · ${s.code}",
                                                    color = GoWhite,
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                                Text(
                                                    "${s.legsCount} legs · ${"%.2f".format(s.totalOdds)}x",
                                                    color = GoMuted,
                                                    fontSize = 11.sp
                                                )
                                            }
                                            Text(
                                                "${s.views} views",
                                                color = GoGold,
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            "TZ Live" -> {
                item {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, GoGoldBorder, RoundedCornerShape(16.dp)),
                        color = GoCard,
                        shape = RoundedCornerShape(16.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text(
                                "Tanzania Premier League Live Score",
                                style = MaterialTheme.typography.titleLarge,
                                color = GoGold
                            )
                            Text(
                                "Quick-update Simba SC, Young Africans, or Azam FC live scores and push straight to Live Stats.",
                                color = GoMuted,
                                fontSize = 12.sp
                            )
                            Row(
                                modifier = Modifier.horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                FilterPillButton(
                                    text = "Simba vs Yanga",
                                    selected = tzHome == "Simba SC" && tzAway == "Young Africans",
                                    onClick = {
                                        tzFixtureId = "seed_derby_1"
                                        tzHome = "Simba SC"
                                        tzAway = "Young Africans"
                                    }
                                )
                                FilterPillButton(
                                    text = "Azam vs Simba",
                                    selected = tzHome == "Azam FC" && tzAway == "Simba SC",
                                    onClick = {
                                        tzFixtureId = "tz_azam_simba"
                                        tzHome = "Azam FC"
                                        tzAway = "Simba SC"
                                    }
                                )
                                FilterPillButton(
                                    text = "Yanga vs Azam",
                                    selected = tzHome == "Young Africans" && tzAway == "Azam FC",
                                    onClick = {
                                        tzFixtureId = "tz_yanga_azam"
                                        tzHome = "Young Africans"
                                        tzAway = "Azam FC"
                                    }
                                )
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = tzHome,
                                    onValueChange = { tzHome = it },
                                    label = { Text("Home Team") },
                                    singleLine = true,
                                    colors = fieldColors(),
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = tzAway,
                                    onValueChange = { tzAway = it },
                                    label = { Text("Away Team") },
                                    singleLine = true,
                                    colors = fieldColors(),
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = tzHomeScore,
                                    onValueChange = { tzHomeScore = it.filter(Char::isDigit).take(2) },
                                    label = { Text("Home Goals") },
                                    singleLine = true,
                                    colors = fieldColors(),
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = tzAwayScore,
                                    onValueChange = { tzAwayScore = it.filter(Char::isDigit).take(2) },
                                    label = { Text("Away Goals") },
                                    singleLine = true,
                                    colors = fieldColors(),
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                listOf("LIVE", "HT", "FT", "UPCOMING").forEach { st ->
                                    FilterPillButton(
                                        text = st,
                                        selected = tzStatus == st,
                                        onClick = { tzStatus = st }
                                    )
                                }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = tzMinute,
                                    onValueChange = { tzMinute = it },
                                    label = { Text("Minute (e.g. 67')") },
                                    singleLine = true,
                                    colors = fieldColors(),
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = tzKickoff,
                                    onValueChange = { tzKickoff = it },
                                    label = { Text("Kickoff") },
                                    singleLine = true,
                                    colors = fieldColors(),
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            Button(
                                onClick = {
                                    onSaveManualFixture(
                                        tzFixtureId,
                                        tzHome,
                                        tzAway,
                                        if (tzStatus == "UPCOMING") null else tzHomeScore.toIntOrNull() ?: 0,
                                        if (tzStatus == "UPCOMING") null else tzAwayScore.toIntOrNull() ?: 0,
                                        tzStatus,
                                        tzMinute,
                                        tzKickoff
                                    )
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("save_tz_live_fixture_button"),
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                            ) {
                                Text("Save & Push Live Score", fontWeight = FontWeight.ExtraBold)
                            }
                        }
                    }
                }
            }

            "Alerts" -> {
                item {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, GoBorder, RoundedCornerShape(16.dp)),
                        color = GoCard,
                        shape = RoundedCornerShape(16.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text("Broadcast Notification", style = MaterialTheme.typography.titleLarge, color = GoWhite)
                            OutlinedTextField(
                                value = notifTitle,
                                onValueChange = { notifTitle = it },
                                label = { Text("Alert Title") },
                                singleLine = true,
                                colors = fieldColors(),
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = notifBody,
                                onValueChange = { notifBody = it },
                                label = { Text("Message Body") },
                                minLines = 3,
                                colors = fieldColors(),
                                modifier = Modifier.fillMaxWidth()
                            )
                            Button(
                                onClick = {
                                    onSendNotification(notifTitle, notifBody)
                                    notifTitle = ""
                                    notifBody = ""
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp),
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                            ) {
                                Text("Send to Bell Inbox", fontWeight = FontWeight.ExtraBold)
                            }
                        }
                    }
                }
            }
        }
    }

    val targetSlip = editCodeSlip
    if (targetSlip != null) {
        var bookie by remember { mutableStateOf("SportyBet TZ") }
        var newCode by remember { mutableStateOf(targetSlip.codeForBookmaker("SportyBet TZ")) }
        AlertDialog(
            onDismissRequest = { editCodeSlip = null },
            containerColor = GoCard,
            title = { Text("Edit Booking Code", color = GoWhite, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(androidx.compose.foundation.rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        com.example.data.model.BOOKIES.forEach { info ->
                            FilterPillButton(
                                text = info.shortLabel,
                                selected = bookie == info.name,
                                onClick = {
                                    bookie = info.name
                                    newCode = targetSlip.codeForBookmaker(info.name)
                                }
                            )
                        }
                    }
                    OutlinedTextField(
                        value = newCode,
                        onValueChange = { newCode = it },
                        label = { Text("$bookie Code (leave blank to clear)") },
                        singleLine = true,
                        colors = fieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        onUpdateBookingCode(targetSlip.slip.id, bookie, newCode)
                        editCodeSlip = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                ) { Text("Update", fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { editCodeSlip = null }) { Text("Cancel", color = GoMuted) }
            }
        )
    }
}

@Composable
private fun SystemMetricCard(
    label: String,
    value: String,
    valueColor: androidx.compose.ui.graphics.Color,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(GoCardInner)
            .border(1.dp, GoBorder, RoundedCornerShape(12.dp))
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Text(label, color = GoMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
        Text(
            text = value,
            fontFamily = OutfitFamily,
            fontWeight = FontWeight.Black,
            fontSize = 20.sp,
            color = valueColor
        )
    }
}

package com.example.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Bookmarks
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.DeleteForever
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.Policy
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.local.ProfileEntity
import com.example.data.model.BOOKIES
import com.example.data.model.DeviceSession
import com.example.data.model.PastedSlipData
import com.example.data.model.SlipWithDetails
import com.example.data.model.SyncedConvertedCode
import com.example.data.model.SyncedFavourite
import com.example.data.model.SyncedHistoryItem
import com.example.data.model.UserRole
import com.example.data.remote.GlobalLeaderboardEntry
import com.example.data.remote.GlobalLeaderboardService
import com.example.ui.components.BadgeTag
import com.example.ui.components.FilterPillButton
import com.example.ui.components.StatusBadge
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoBorder
import com.example.ui.theme.GoBorderCode
import com.example.ui.theme.GoBorderStrong
import com.example.ui.theme.GoCard
import com.example.ui.theme.GoCardAlt
import com.example.ui.theme.GoCardInner
import com.example.ui.theme.GoGold
import com.example.ui.theme.GoGoldBorder
import com.example.ui.theme.GoGreen
import com.example.ui.theme.GoMuted
import com.example.ui.theme.GoRed
import com.example.ui.theme.GoWhite
import com.example.ui.theme.OutfitFamily
import com.example.ui.util.ProfilePhotoUtil
import com.example.ui.util.UserAvatarCircle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private fun formatMemberSince(timestampMs: Long): String {
    val safeMs = if (timestampMs > 0L) timestampMs else System.currentTimeMillis()
    return SimpleDateFormat("dd MMM yyyy", Locale.US).format(Date(safeMs))
}

@Composable
fun AccountScreen(
    currentProfile: ProfileEntity?,
    currentUserPhotoBase64: String,
    globalLeaderboard: List<GlobalLeaderboardEntry>,
    mySlips: List<SlipWithDetails>,
    savedAccasCount: Int,
    savedPastedSlips: List<PastedSlipData>,
    favourites: List<SyncedFavourite>,
    convertedCodes: List<SyncedConvertedCode>,
    historyItems: List<SyncedHistoryItem>,
    deviceSessions: List<DeviceSession>,
    currentDeviceId: String,
    defaultBookmaker: String,
    authError: String?,
    authNotice: String?,
    isSendingAuth: Boolean,
    onLocalCreateAccount: (String, String) -> Unit,
    onLocalLogin: (String, String) -> Unit,
    onUpdateProfilePhoto: (String) -> Unit,
    onLogoutDevice: (String) -> Unit,
    onLogoutAllOtherDevices: () -> Unit,
    onOpenSavedSlip: (String, String) -> Unit,
    onSelectDefaultBookmaker: (String) -> Unit,
    onOpenSlipDetails: (Long) -> Unit,
    onUpdateProfile: (name: String, joinChallenger: Boolean, enableAdmin: Boolean) -> Unit,
    onLogout: () -> Unit,
    onDeleteAccount: () -> Unit,
    onOpenSavedAccas: () -> Unit,
    onOpenAdminPanel: () -> Unit,
    onOpenApiSettings: () -> Unit,
    onOpenPrivacy: () -> Unit,
    onOpenTerms: () -> Unit,
    onOpenResponsibleGaming: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var showEditDialog by remember { mutableStateOf(false) }
    var showDeleteDialog by remember { mutableStateOf(false) }
    var showPhotoPickerDialog by remember { mutableStateOf(false) }

    val galleryPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                val base64 = withContext(Dispatchers.IO) {
                    ProfilePhotoUtil.cropSquareAndCompressToBase64(context, uri)
                }
                if (!base64.isNullOrBlank()) {
                    onUpdateProfilePhoto(base64)
                }
            }
        }
    }

    val cameraPreviewLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicturePreview()
    ) { bitmap ->
        if (bitmap != null) {
            scope.launch {
                val base64 = withContext(Dispatchers.IO) {
                    ProfilePhotoUtil.cropSquareAndCompressToBase64(bitmap)
                }
                if (!base64.isNullOrBlank()) {
                    onUpdateProfilePhoto(base64)
                }
            }
        }
    }

    val myDocId = remember(currentProfile?.name) {
        currentProfile?.name?.let { GlobalLeaderboardService.safeDocId(it) }.orEmpty()
    }
    val myRankIndex = remember(globalLeaderboard, myDocId) {
        if (myDocId.isBlank()) -1 else globalLeaderboard.indexOfFirst { it.id == myDocId }
    }
    val myLeaderboardEntry = if (myRankIndex >= 0) globalLeaderboard[myRankIndex] else null
    val mySlipsCount = maxOf(mySlips.size + savedPastedSlips.size, myLeaderboardEntry?.slips ?: 0)
    val myWinsCount = myLeaderboardEntry?.wins ?: mySlips.count { it.slip.status.equals("WON", ignoreCase = true) }
    val myPointsCount = myLeaderboardEntry?.points ?: 0
    val myRankLabel = if (myRankIndex >= 0) "#${myRankIndex + 1}" else "New"

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(GoBlack),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 112.dp)
    ) {
        item {
            Text(
                text = if (currentProfile == null) "Account & Sign-In" else "My Account",
                fontFamily = OutfitFamily,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 20.sp,
                color = GoWhite
            )
            Spacer(modifier = Modifier.height(14.dp))
        }

        if (currentProfile != null) {
            item {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, GoGoldBorder, RoundedCornerShape(16.dp)),
                    color = GoCard,
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(18.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Box(
                            modifier = Modifier
                                .size(92.dp)
                                .clip(CircleShape)
                                .clickable { showPhotoPickerDialog = true }
                                .testTag("profile_pic_circle"),
                            contentAlignment = Alignment.Center
                        ) {
                            UserAvatarCircle(
                                username = currentProfile.name,
                                photoBase64 = currentUserPhotoBase64,
                                size = 84.dp,
                                fontSize = 34.sp
                            )
                            Box(
                                modifier = Modifier
                                    .align(Alignment.BottomEnd)
                                    .size(28.dp)
                                    .clip(CircleShape)
                                    .background(GoCardAlt)
                                    .border(1.dp, GoGold, CircleShape),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.CameraAlt,
                                    contentDescription = "Change profile photo",
                                    tint = GoGold,
                                    modifier = Modifier.size(15.dp)
                                )
                            }
                        }
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = "Tap to Change",
                            color = GoGold,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.clickable { showPhotoPickerDialog = true }
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        Text(
                            text = currentProfile.name,
                            fontFamily = OutfitFamily,
                            fontWeight = FontWeight.Black,
                            fontSize = 24.sp,
                            color = GoWhite
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Text(
                            text = "Member since: ${formatMemberSince(currentProfile.createdAt)}",
                            color = GoMuted,
                            fontSize = 12.sp
                        )
                        Spacer(modifier = Modifier.height(12.dp))
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, GoBorder, RoundedCornerShape(12.dp)),
                            color = GoCardInner,
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 10.dp, horizontal = 8.dp),
                                horizontalArrangement = Arrangement.SpaceEvenly
                            ) {
                                ProfileStatCell(label = "Slips", value = "$mySlipsCount")
                                ProfileStatCell(label = "Wins", value = "$myWinsCount")
                                ProfileStatCell(label = "Points", value = "$myPointsCount", highlight = true)
                                ProfileStatCell(label = "Rank", value = myRankLabel, highlight = myRankIndex in 0..2)
                            }
                        }

                        Spacer(modifier = Modifier.height(14.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = { showEditDialog = true },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp),
                                shape = RoundedCornerShape(12.dp),
                                border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                    .copy(brush = SolidColor(GoBorderCode)),
                                colors = ButtonDefaults.outlinedButtonColors(
                                    containerColor = GoCardInner,
                                    contentColor = GoWhite
                                )
                            ) {
                                Icon(Icons.Filled.Edit, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Edit Profile", fontWeight = FontWeight.Bold)
                            }
                            Button(
                                onClick = { onLogout() },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .testTag("logout_button"),
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = GoGold,
                                    contentColor = GoBlack
                                )
                            ) {
                                Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Logout", fontWeight = FontWeight.ExtraBold)
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(14.dp))
            }

            item {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 5.dp)
                        .border(1.dp, GoBorder, RoundedCornerShape(14.dp)),
                    color = GoCard,
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Default Bookmaker", color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            BOOKIES.forEach { b ->
                                FilterPillButton(
                                    text = b.shortLabel,
                                    selected = defaultBookmaker.equals(b.name, ignoreCase = true),
                                    onClick = { onSelectDefaultBookmaker(b.name) }
                                )
                            }
                        }
                    }
                }

                if (mySlips.isNotEmpty()) {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 5.dp)
                            .border(1.dp, GoBorder, RoundedCornerShape(14.dp)),
                        color = GoCard,
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("My Slips (${mySlips.size})", color = GoGold, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                            mySlips.take(5).forEach { s ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(GoCardInner)
                                        .clickable { onOpenSlipDetails(s.slip.id) }
                                        .padding(10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(s.slip.title, color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                        Text(
                                            "by ${s.slip.tipsterName.ifBlank { currentProfile.name }} · ${s.legs.size} legs · ${"%.2f".format(s.slip.totalOdds)}x",
                                            color = GoMuted,
                                            fontSize = 11.sp
                                        )
                                    }
                                    StatusBadge(s.slip.status)
                                }
                            }
                        }
                    }
                }

                LinkedDevicesCard(
                    devices = deviceSessions,
                    currentDeviceId = currentDeviceId,
                    onLogoutDevice = onLogoutDevice,
                    onLogoutAllOthers = onLogoutAllOtherDevices
                )

                SyncedActivitySummaryCards(
                    savedSlips = savedPastedSlips,
                    favourites = favourites,
                    convertedCodes = convertedCodes,
                    historyItems = historyItems,
                    onOpenSavedSlip = onOpenSavedSlip
                )

                AccountMenuCard(
                    title = "My Saved Accas ($savedAccasCount)",
                    subtitle = "Default bookie: $defaultBookmaker · Synced across your devices",
                    icon = Icons.Filled.Bookmarks,
                    tint = GoGold,
                    onClick = onOpenSavedAccas
                )
                val menuRole = UserRole.fromKey(currentProfile.role)
                if (menuRole == UserRole.ADMIN || menuRole == UserRole.FOUNDER) {
                    AccountMenuCard(
                        title = "Admin Panel (Founders & Ops)",
                        subtitle = "Manage slips, Tanzania live scores & system status",
                        icon = Icons.Filled.AdminPanelSettings,
                        tint = GoGold,
                        onClick = onOpenAdminPanel
                    )
                }
                AccountMenuCard(
                    title = "Service & Sync Status",
                    subtitle = "Live connection health across your devices",
                    icon = Icons.Filled.Settings,
                    tint = GoGold,
                    onClick = onOpenApiSettings
                )
                AccountMenuCard(
                    title = "Responsible Gaming (0800 110 051)",
                    subtitle = "18+ policy, GBT Tanzania helpline & informational disclaimer",
                    icon = Icons.Filled.Shield,
                    tint = GoGreen,
                    onClick = onOpenResponsibleGaming
                )
                AccountMenuCard(
                    title = "Privacy Policy & Terms",
                    subtitle = "Read how GOLDENODDS handles your data and community rules",
                    icon = Icons.Filled.Policy,
                    tint = GoWhite,
                    onClick = onOpenPrivacy
                )
                AccountMenuCard(
                    title = "Delete Account",
                    subtitle = "Permanently erase your profile, likes, comments & follows",
                    icon = Icons.Filled.DeleteForever,
                    tint = GoRed,
                    onClick = { showDeleteDialog = true }
                )
            }
        } else {
            item {
                LocalUsernameSignInCard(
                    authError = authError,
                    authNotice = authNotice,
                    isSendingAuth = isSendingAuth,
                    onCreateAccount = onLocalCreateAccount,
                    onLogin = onLocalLogin
                )
                Spacer(modifier = Modifier.height(12.dp))
                AccountMenuCard(
                    title = "Privacy Policy",
                    subtitle = "Data protection and account deletion rights",
                    icon = Icons.Filled.Policy,
                    tint = GoWhite,
                    onClick = onOpenPrivacy
                )
                AccountMenuCard(
                    title = "Terms of Service",
                    subtitle = "Platform guidelines and informational disclaimer",
                    icon = Icons.Filled.Shield,
                    tint = GoWhite,
                    onClick = onOpenTerms
                )
            }
        }

        item {
            Spacer(modifier = Modifier.height(8.dp))
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, GoBorder, RoundedCornerShape(16.dp))
                    .clickable(onClick = onOpenResponsibleGaming),
                color = GoCard,
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("Responsible Gaming Notice", color = GoGold, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "18+ only. Predictions are informational and do not guarantee wins. Responsible gaming helpline (GBT Tanzania): 0800 110 051.",
                        color = GoMuted,
                        style = MaterialTheme.typography.bodyMedium
                    )
                }
            }
        }
    }

    if (showEditDialog && currentProfile != null) {
        var newName by remember { mutableStateOf(currentProfile.name) }
        var isChallenger by remember {
            mutableStateOf(currentProfile.role in listOf("challenger", "founder", "admin"))
        }

        AlertDialog(
            onDismissRequest = { showEditDialog = false },
            containerColor = GoCard,
            title = { Text("Edit Profile", color = GoWhite, fontWeight = FontWeight.Bold) },
            text = {
                Column {
                    OutlinedTextField(
                        value = newName,
                        onValueChange = { newName = it },
                        label = { Text("Display Name") },
                        singleLine = true,
                        colors = fieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(
                            checked = isChallenger,
                            onCheckedChange = { isChallenger = it },
                            colors = CheckboxDefaults.colors(checkedColor = GoGold, checkmarkColor = GoBlack)
                        )
                        Text("Challenger Tipster (can publish slips)", color = GoWhite, fontSize = 13.sp)
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        onUpdateProfile(newName, isChallenger, false)
                        showEditDialog = false
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                ) { Text("Save", fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { showEditDialog = false }) { Text("Cancel", color = GoMuted) }
            }
        )
    }

    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = { showDeleteDialog = false },
            containerColor = GoCard,
            title = { Text("Delete Account?", color = GoRed, fontWeight = FontWeight.Bold) },
            text = {
                Text(
                    "This permanently removes your GOLDENODDS profile and synced data from all your devices.",
                    color = GoMuted
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showDeleteDialog = false
                        onDeleteAccount()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = GoRed, contentColor = GoWhite)
                ) { Text("Delete Permanently", fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteDialog = false }) { Text("Cancel", color = GoWhite) }
            }
        )
    }

    if (showPhotoPickerDialog) {
        AlertDialog(
            onDismissRequest = { showPhotoPickerDialog = false },
            containerColor = GoCard,
            title = { Text("Profile Photo", color = GoWhite, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Your photo is cropped square and compressed (max 200KB) so it shows on the global leaderboard.",
                        color = GoMuted,
                        fontSize = 12.sp
                    )
                    Button(
                        onClick = {
                            showPhotoPickerDialog = false
                            galleryPickerLauncher.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                            )
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .testTag("choose_gallery_button"),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                    ) {
                        Icon(Icons.Filled.PhotoLibrary, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Choose from Gallery", fontWeight = FontWeight.Bold)
                    }
                    OutlinedButton(
                        onClick = {
                            showPhotoPickerDialog = false
                            cameraPreviewLauncher.launch(null)
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .testTag("take_photo_button"),
                        shape = RoundedCornerShape(12.dp),
                        border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                            .copy(brush = SolidColor(GoBorderCode)),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = GoCardInner,
                            contentColor = GoWhite
                        )
                    ) {
                        Icon(Icons.Filled.CameraAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Take Photo", fontWeight = FontWeight.Bold)
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showPhotoPickerDialog = false }) {
                    Text("Cancel", color = GoMuted)
                }
            }
        )
    }
}

@Composable
private fun ProfileStatCell(
    label: String,
    value: String,
    highlight: Boolean = false
) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            text = value,
            fontFamily = OutfitFamily,
            fontWeight = FontWeight.Black,
            fontSize = 18.sp,
            color = if (highlight) GoGold else GoWhite
        )
        Text(
            text = label,
            color = GoMuted,
            fontSize = 11.sp
        )
    }
}

@Composable
private fun AccountMenuCard(
    title: String,
    subtitle: String,
    icon: ImageVector,
    tint: androidx.compose.ui.graphics.Color,
    onClick: () -> Unit
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 5.dp)
            .clip(RoundedCornerShape(14.dp))
            .border(1.dp, GoBorder, RoundedCornerShape(14.dp))
            .clickable(onClick = onClick),
        color = GoCard,
        shape = RoundedCornerShape(14.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(GoCardInner),
                contentAlignment = Alignment.Center
            ) {
                Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(20.dp))
            }
            Spacer(modifier = Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(title, color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                Text(subtitle, color = GoMuted, fontSize = 12.sp)
            }
        }
    }
}

@Composable
internal fun fieldColors() = OutlinedTextFieldDefaults.colors(
    focusedContainerColor = GoCardAlt,
    unfocusedContainerColor = GoCardAlt,
    focusedBorderColor = GoGold,
    unfocusedBorderColor = GoBorderStrong,
    focusedTextColor = GoWhite,
    unfocusedTextColor = GoWhite,
    focusedLabelColor = GoGold,
    unfocusedLabelColor = GoMuted
)

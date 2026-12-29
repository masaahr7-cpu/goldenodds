package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.Computer
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.PhoneAndroid
import androidx.compose.material.icons.filled.PhoneIphone
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.DeviceSession
import com.example.data.model.PastedSlipData
import com.example.data.model.SyncedConvertedCode
import com.example.data.model.SyncedFavourite
import com.example.data.model.SyncedHistoryItem
import com.example.ui.components.BadgeTag
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoBorder
import com.example.ui.theme.GoBorderCode
import com.example.ui.theme.GoCard
import com.example.ui.theme.GoCardInner
import com.example.ui.theme.GoGold
import com.example.ui.theme.GoGoldBorder
import com.example.ui.theme.GoGreen
import com.example.ui.theme.GoMuted
import com.example.ui.theme.GoRed
import com.example.ui.theme.GoWhite
import com.example.ui.theme.OutfitFamily
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private fun formatShortTime(tsMs: Long): String {
    if (tsMs <= 0L) return "Just now"
    return SimpleDateFormat("dd MMM, HH:mm", Locale.US).format(Date(tsMs))
}

/**
 * Local-only Username + Password sign-in card.
 * Saved on this phone only (no Email, no Google, no Firebase Auth).
 */
@Composable
fun LocalUsernameSignInCard(
    authError: String?,
    authNotice: String?,
    isSendingAuth: Boolean,
    onCreateAccount: (String, String) -> Unit,
    onLogin: (String, String) -> Unit
) {
    var usernameInput by remember { mutableStateOf("") }
    var passwordInput by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, GoGoldBorder, RoundedCornerShape(16.dp)),
        color = GoCard,
        shape = RoundedCornerShape(16.dp)
    ) {
        Column(modifier = Modifier.padding(18.dp)) {
            Text(
                text = "Username + Password - saved on this phone",
                color = GoMuted,
                fontSize = 13.sp
            )

            if (!authError.isNullOrBlank()) {
                Spacer(modifier = Modifier.height(8.dp))
                Text(authError, color = GoRed, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
            if (!authNotice.isNullOrBlank()) {
                Spacer(modifier = Modifier.height(8.dp))
                Text(authNotice, color = GoGreen, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }

            Spacer(modifier = Modifier.height(14.dp))

            OutlinedTextField(
                value = usernameInput,
                onValueChange = { usernameInput = it },
                label = { Text("Username") },
                placeholder = { Text("Username e.g. agtn") },
                singleLine = true,
                colors = fieldColors(),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("username_auth_input")
            )
            Spacer(modifier = Modifier.height(10.dp))

            OutlinedTextField(
                value = passwordInput,
                onValueChange = { passwordInput = it },
                label = { Text("Password") },
                placeholder = { Text("Password") },
                singleLine = true,
                visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                trailingIcon = {
                    IconButton(onClick = { passwordVisible = !passwordVisible }) {
                        Icon(
                            imageVector = if (passwordVisible) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                            contentDescription = if (passwordVisible) "Hide password" else "Show password",
                            tint = GoMuted
                        )
                    }
                },
                colors = fieldColors(),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("password_auth_input")
            )

            Spacer(modifier = Modifier.height(14.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Button(
                    onClick = { onCreateAccount(usernameInput, passwordInput) },
                    enabled = !isSendingAuth,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("create_account_button"),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                ) {
                    if (isSendingAuth) {
                        CircularProgressIndicator(color = GoBlack, strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
                    } else {
                        Text(
                            text = "Create Account",
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 13.sp
                        )
                    }
                }

                Button(
                    onClick = { onLogin(usernameInput, passwordInput) },
                    enabled = !isSendingAuth,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("login_button"),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                ) {
                    Text(
                        text = "Login",
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 13.sp
                    )
                }
            }

            Spacer(modifier = Modifier.height(12.dp))
            Text(
                text = "Account is saved on this phone only.",
                color = GoMuted,
                fontSize = 11.sp,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

@Composable
fun LinkedDevicesCard(
    devices: List<DeviceSession>,
    currentDeviceId: String,
    onLogoutDevice: (String) -> Unit,
    onLogoutAllOthers: () -> Unit
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 5.dp)
            .border(1.dp, GoGoldBorder, RoundedCornerShape(14.dp)),
        color = GoCard,
        shape = RoundedCornerShape(14.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Logged-In Devices (${devices.size})", color = GoGold, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                BadgeTag(text = "SYNCED", textColor = GoGreen)
            }
            Text(
                text = "Your account stays synced across Android, Web & iOS. Log out any device you no longer use.",
                color = GoMuted,
                fontSize = 11.sp
            )

            if (devices.isEmpty()) {
                Text("This device is active.", color = GoWhite, fontSize = 12.sp)
            } else {
                devices.forEach { d ->
                    val isCurrent = d.deviceId == currentDeviceId
                    val icon = when (d.platform.lowercase()) {
                        "ios" -> Icons.Filled.PhoneIphone
                        "web" -> Icons.Filled.Computer
                        else -> Icons.Filled.PhoneAndroid
                    }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(GoCardInner)
                            .padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            icon,
                            contentDescription = d.platform,
                            tint = if (isCurrent) GoGold else GoWhite,
                            modifier = Modifier.size(22.dp)
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(d.deviceName, color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                if (isCurrent) {
                                    Text("This device", color = GoGreen, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                            Text(
                                "${d.platform.uppercase()} · Active ${formatShortTime(d.lastActiveAtMs)}",
                                color = GoMuted,
                                fontSize = 11.sp
                            )
                        }
                        if (!isCurrent) {
                            TextButton(
                                onClick = { onLogoutDevice(d.deviceId) },
                                modifier = Modifier.testTag("logout_device_${d.deviceId}")
                            ) {
                                Text("Log out", color = GoRed, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }

            if (devices.count { it.deviceId != currentDeviceId } > 0) {
                OutlinedButton(
                    onClick = onLogoutAllOthers,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                        .testTag("logout_other_devices_button"),
                    shape = RoundedCornerShape(12.dp),
                    border = ButtonDefaults.outlinedButtonBorder(enabled = true).copy(brush = SolidColor(GoBorderCode)),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = GoRed, containerColor = GoCardInner)
                ) {
                    Text("Log Out All Other Devices", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
            }
        }
    }
}

@Composable
fun SyncedActivitySummaryCards(
    savedSlips: List<PastedSlipData>,
    favourites: List<SyncedFavourite>,
    convertedCodes: List<SyncedConvertedCode>,
    historyItems: List<SyncedHistoryItem>,
    onOpenSavedSlip: (String, String) -> Unit
) {
    if (savedSlips.isNotEmpty()) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 5.dp)
                .border(1.dp, GoBorder, RoundedCornerShape(14.dp)),
            color = GoCard,
            shape = RoundedCornerShape(14.dp)
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Filled.Bookmark, contentDescription = null, tint = GoGold, modifier = Modifier.size(16.dp))
                    Text("Saved Pasted Slips (${savedSlips.size})", color = GoGold, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
                savedSlips.take(5).forEach { s ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(GoCardInner)
                            .clickable { onOpenSavedSlip(s.bookmakerName, s.code) }
                            .padding(10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("${s.bookmakerName} · ${s.code}", color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text("${s.legs.size} legs · ${"%.2f".format(s.totalOdds)}x", color = GoMuted, fontSize = 11.sp)
                        }
                        Text("Open", color = GoGold, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                }
            }
        }
    }

    if (favourites.isNotEmpty()) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 5.dp)
                .border(1.dp, GoBorder, RoundedCornerShape(14.dp)),
            color = GoCard,
            shape = RoundedCornerShape(14.dp)
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Filled.Star, contentDescription = null, tint = GoGold, modifier = Modifier.size(16.dp))
                    Text("Favourites (${favourites.size})", color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
                favourites.take(5).forEach { f ->
                    Text("• ${f.title}${if (f.subtitle.isNotBlank()) " — ${f.subtitle}" else ""}", color = GoMuted, fontSize = 12.sp)
                }
            }
        }
    }

    if (convertedCodes.isNotEmpty()) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 5.dp)
                .border(1.dp, GoBorder, RoundedCornerShape(14.dp)),
            color = GoCard,
            shape = RoundedCornerShape(14.dp)
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Filled.SwapHoriz, contentDescription = null, tint = GoGreen, modifier = Modifier.size(16.dp))
                    Text("Converted Codes (${convertedCodes.size})", color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
                convertedCodes.take(5).forEach { c ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .background(GoCardInner)
                            .padding(8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("${c.fromBookie} → ${c.toBookie}", color = GoMuted, fontSize = 11.sp)
                        Text("${c.sourceCode} → ${c.convertedCode}", color = GoGold, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                }
            }
        }
    }

    if (historyItems.isNotEmpty()) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 5.dp)
                .border(1.dp, GoBorder, RoundedCornerShape(14.dp)),
            color = GoCard,
            shape = RoundedCornerShape(14.dp)
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Filled.History, contentDescription = null, tint = GoMuted, modifier = Modifier.size(16.dp))
                    Text("Recent Synced History (${historyItems.size})", color = GoWhite, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
                historyItems.take(6).forEach { h ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(h.title, color = GoWhite, fontSize = 12.sp, modifier = Modifier.weight(1f))
                        Text(formatShortTime(h.createdAtMs), color = GoMuted, fontSize = 10.sp)
                    }
                }
            }
        }
    }
}

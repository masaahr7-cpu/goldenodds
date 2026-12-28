package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material.icons.filled.BookmarkBorder
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.SavedAccaWithLegs
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoBorder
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

@Composable
fun SavedAccasScreen(
    accas: List<SavedAccaWithLegs>,
    isSignedIn: Boolean,
    onBack: () -> Unit,
    onGoToAccount: () -> Unit,
    onLoadIntoMyAcca: (SavedAccaWithLegs) -> Unit,
    onShareAcca: (SavedAccaWithLegs) -> Unit,
    onDeleteAcca: (Long) -> Unit
) {
    BackHandler(onBack = onBack)

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(GoBlack),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 120.dp)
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
                    text = "My Saved Accas",
                    fontFamily = OutfitFamily,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 18.sp,
                    color = GoWhite
                )
            }
            Spacer(modifier = Modifier.height(10.dp))
        }

        if (!isSignedIn) {
            item {
                Surface(
                    color = GoCard,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, GoGoldBorder, RoundedCornerShape(16.dp))
                ) {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(Icons.Filled.BookmarkBorder, contentDescription = null, tint = GoGold, modifier = Modifier.size(40.dp))
                        Spacer(modifier = Modifier.height(10.dp))
                        Text("Sign in to view Saved Accas", color = GoWhite, fontWeight = FontWeight.Bold)
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            "Sign in with Google to save your accumulators and sync them in real time with Cloud Firestore.",
                            color = GoMuted,
                            fontSize = 12.sp
                        )
                        Spacer(modifier = Modifier.height(14.dp))
                        Button(
                            onClick = onGoToAccount,
                            colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack),
                            shape = RoundedCornerShape(12.dp)
                        ) { Text("Go to Account", fontWeight = FontWeight.Black) }
                    }
                }
            }
        } else if (accas.isEmpty()) {
            item {
                Surface(
                    color = GoCard,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, GoBorder, RoundedCornerShape(16.dp))
                ) {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(Icons.Filled.BookmarkBorder, contentDescription = null, tint = GoMuted, modifier = Modifier.size(40.dp))
                        Spacer(modifier = Modifier.height(10.dp))
                        Text("No saved accas yet", color = GoWhite, fontWeight = FontWeight.Bold)
                        Text(
                            "Tap odds buttons on Home or Live Stats, open My Acca, and tap Save Acca.",
                            color = GoMuted,
                            fontSize = 12.sp
                        )
                    }
                }
            }
        } else {
            items(accas, key = { it.id }) { acca ->
                val dateLabel = SimpleDateFormat("dd MMM · HH:mm", Locale.getDefault()).format(Date(acca.createdAt))
                Surface(
                    color = GoCard,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 6.dp)
                        .border(1.dp, GoGoldBorder, RoundedCornerShape(16.dp))
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(acca.title, style = MaterialTheme.typography.titleLarge, color = GoWhite)
                                Text("$dateLabel · ${acca.bookmaker}", color = GoMuted, fontSize = 11.sp)
                            }
                            IconButton(onClick = { onDeleteAcca(acca.id) }) {
                                Icon(Icons.Filled.DeleteOutline, contentDescription = "Delete acca", tint = GoRed)
                            }
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        acca.legs.forEachIndexed { idx, leg ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 2.dp),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    "${idx + 1}. ${leg.matchLabel} · ${leg.selection}",
                                    color = GoWhite,
                                    fontSize = 12.sp,
                                    modifier = Modifier.weight(1f)
                                )
                                Text("%.2f".format(leg.odds), color = GoGold, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                        Spacer(modifier = Modifier.height(10.dp))
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(GoCardInner, RoundedCornerShape(10.dp))
                                .padding(10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Odds ${"%.2f".format(acca.totalOdds)}", color = GoGold, fontWeight = FontWeight.Black)
                            Text("Stake TZS ${"%,d".format(acca.stakeTzs)}", color = GoMuted, fontSize = 12.sp)
                            Text("Ret. TZS ${"%,d".format(acca.potentialReturnTzs)}", color = GoGreen, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                        Spacer(modifier = Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { onLoadIntoMyAcca(acca) },
                                modifier = Modifier.weight(1f).height(48.dp),
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = GoGold, contentColor = GoBlack)
                            ) { Text("Load in My Acca", fontWeight = FontWeight.Black, fontSize = 12.sp) }
                            OutlinedButton(
                                onClick = { onShareAcca(acca) },
                                modifier = Modifier.weight(1f).height(48.dp),
                                shape = RoundedCornerShape(10.dp),
                                border = ButtonDefaults.outlinedButtonBorder(enabled = true)
                                    .copy(brush = SolidColor(GoGoldBorder))
                            ) {
                                Icon(Icons.Filled.Share, contentDescription = null, tint = GoGold, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Share", color = GoGold, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }
    }
}

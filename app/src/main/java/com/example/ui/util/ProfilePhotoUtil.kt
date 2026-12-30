package com.example.ui.util

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.theme.GoBlack
import com.example.ui.theme.GoGold
import com.example.ui.theme.OutfitFamily
import java.io.ByteArrayOutputStream
import kotlin.math.min

object ProfilePhotoUtil {
    private const val MAX_BYTES = 200 * 1024 // 200KB strict cap
    private const val TARGET_SIZE_PX = 320

    fun cropSquareAndCompressToBase64(context: Context, uri: Uri): String? {
        return runCatching {
            val rawBitmap = context.contentResolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream)
            } ?: return null
            cropSquareAndCompressToBase64(rawBitmap)
        }.getOrNull()
    }

    fun cropSquareAndCompressToBase64(bitmap: Bitmap): String? {
        return runCatching {
            val side = min(bitmap.width, bitmap.height)
            val x = (bitmap.width - side) / 2
            val y = (bitmap.height - side) / 2
            val square = Bitmap.createBitmap(bitmap, x, y, side, side)
            var sizePx = min(side, TARGET_SIZE_PX)
            var bestBytes: ByteArray? = null

            while (sizePx >= 96 && bestBytes == null) {
                val scaled = if (square.width == sizePx && square.height == sizePx) {
                    square
                } else {
                    Bitmap.createScaledBitmap(square, sizePx, sizePx, true)
                }
                var quality = 82
                while (quality >= 30) {
                    val out = ByteArrayOutputStream()
                    scaled.compress(Bitmap.CompressFormat.JPEG, quality, out)
                    val bytes = out.toByteArray()
                    if (bytes.size <= MAX_BYTES) {
                        bestBytes = bytes
                        break
                    }
                    quality -= 12
                }
                sizePx = (sizePx * 3) / 4
            }

            val finalBytes = bestBytes ?: return null
            val b64 = Base64.encodeToString(finalBytes, Base64.NO_WRAP)
            "data:image/jpeg;base64,$b64"
        }.getOrNull()
    }

    fun decodeBase64ToImageBitmap(dataUri: String): ImageBitmap? {
        if (dataUri.isBlank()) return null
        return runCatching {
            val clean = dataUri.substringAfter(",", dataUri)
            val bytes = Base64.decode(clean, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
        }.getOrNull()
    }
}

@Composable
fun UserAvatarCircle(
    username: String,
    photoBase64: String,
    size: Dp,
    fontSize: TextUnit = (size.value * 0.42f).sp,
    modifier: Modifier = Modifier
) {
    val imageBitmap = remember(photoBase64) {
        ProfilePhotoUtil.decodeBase64ToImageBitmap(photoBase64)
    }
    val initial = remember(username) {
        username.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "G"
    }

    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .background(GoGold)
            .border(2.dp, GoBlack, CircleShape),
        contentAlignment = Alignment.Center
    ) {
        if (imageBitmap != null) {
            Image(
                bitmap = imageBitmap,
                contentDescription = "$username profile picture",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(size)
                    .clip(CircleShape)
            )
        } else {
            Text(
                text = initial,
                fontFamily = OutfitFamily,
                fontWeight = FontWeight.Black,
                fontSize = fontSize,
                color = GoBlack
            )
        }
    }
}

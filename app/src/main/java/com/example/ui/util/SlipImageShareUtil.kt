package com.example.ui.util

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import androidx.core.content.FileProvider
import com.example.data.model.PastedSlipData
import com.example.data.model.SlipLegStatus
import java.io.File
import java.io.FileOutputStream

/**
 * Generates a white-label GOLDENODDS-branded black & gold PNG image for any pasted slip.
 * Contains zero third-party logos, provider names, or API branding.
 */
object SlipImageShareUtil {

    fun shareSlipAsImage(context: Context, slip: PastedSlipData, stakeTzs: Long): Boolean {
        return runCatching {
            val bitmap = renderSlipBitmap(slip, stakeTzs)
            val dir = File(context.cacheDir, "shared_slips").apply { mkdirs() }
            val safeCode = slip.code.replace(Regex("[^A-Za-z0-9_-]"), "_")
            val file = File(dir, "goldenodds_slip_${safeCode}.png")
            FileOutputStream(file).use { out ->
                bitmap.compress(Bitmap.CompressFormat.PNG, 95, out)
            }
            bitmap.recycle()

            val uri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                file
            )
            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                type = "image/png"
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_TEXT, slip.formatForWhiteLabelShare())
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            context.startActivity(Intent.createChooser(shareIntent, "Share GOLDENODDS Slip"))
            true
        }.getOrDefault(false)
    }

    private fun renderSlipBitmap(slip: PastedSlipData, stakeTzs: Long): Bitmap {
        val width = 1080
        val legHeight = 148
        val headerHeight = 250
        val footerHeight = 260
        val visibleLegs = slip.legs.take(25)
        val height = (headerHeight + (visibleLegs.size * legHeight) + footerHeight).coerceAtLeast(640)

        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val gold = Color.parseColor("#F5C542")
        val green = Color.parseColor("#2ECC71")
        val red = Color.parseColor("#E74C3C")
        val cardBg = Color.parseColor("#101010")
        val cardInner = Color.parseColor("#171717")
        val border = Color.parseColor("#2A2A2A")
        val muted = Color.parseColor("#A3A3A3")
        val white = Color.WHITE

        // Background
        canvas.drawColor(Color.BLACK)

        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        // Outer gold border card
        paint.color = cardBg
        val outer = RectF(36f, 36f, width - 36f, height - 36f)
        canvas.drawRoundRect(outer, 36f, 36f, paint)
        paint.style = Paint.Style.STROKE
        paint.strokeWidth = 4f
        paint.color = gold
        canvas.drawRoundRect(outer, 36f, 36f, paint)
        paint.style = Paint.Style.FILL

        // Header title
        paint.color = gold
        paint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        paint.textSize = 46f
        canvas.drawText("GOLDENODDS SLIP", 84f, 120f, paint)

        paint.color = white
        paint.textSize = 32f
        canvas.drawText(slip.displayHeaderSubtitle, 84f, 168f, paint)

        paint.color = muted
        paint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
        paint.textSize = 24f
        val startLine = if (slip.startsLabelEat.isNotBlank()) "Starts: ${slip.startsLabelEat}" else "Verified Format · GOLDENODDS"
        canvas.drawText(startLine, 84f, 206f, paint)

        // Divider
        paint.color = border
        canvas.drawRect(76f, 226f, width - 76f, 229f, paint)

        // Legs
        var y = 250f
        visibleLegs.forEachIndexed { idx, leg ->
            val rect = RectF(72f, y, width - 72f, y + legHeight - 16f)
            paint.color = cardInner
            canvas.drawRoundRect(rect, 22f, 22f, paint)

            val statusColor = when (leg.status) {
                SlipLegStatus.WON -> green
                SlipLegStatus.LOST -> red
                SlipLegStatus.LIVE -> green
                SlipLegStatus.UPCOMING -> gold
            }

            // Number circle
            paint.color = gold
            canvas.drawCircle(116f, y + 48f, 22f, paint)
            paint.color = Color.BLACK
            paint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            paint.textSize = 22f
            paint.textAlign = Paint.Align.CENTER
            canvas.drawText("${idx + 1}", 116f, y + 56f, paint)
            paint.textAlign = Paint.Align.LEFT

            // Match title
            paint.color = white
            paint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            paint.textSize = 28f
            val matchText = leg.matchTitle.take(36)
            canvas.drawText(matchText, 156f, y + 48f, paint)

            // Market: Pick
            paint.color = gold
            paint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            paint.textSize = 24f
            canvas.drawText("${leg.market}: ${leg.pick}".take(42), 156f, y + 84f, paint)

            // Kickoff + Status
            paint.color = statusColor
            paint.textSize = 20f
            val meta = buildString {
                append(leg.sport)
                if (leg.kickoffEat.isNotBlank()) append(" · ${leg.kickoffEat}")
                if (leg.status == SlipLegStatus.LIVE && !leg.liveScore.isNullOrBlank()) {
                    append(" · LIVE ${leg.liveScore} ${leg.liveMinute.orEmpty()}")
                } else if (leg.status != SlipLegStatus.UPCOMING) {
                    append(" · ${leg.status.label}")
                }
            }
            canvas.drawText(meta.take(54), 156f, y + 114f, paint)

            // Odds right
            paint.color = gold
            paint.textAlign = Paint.Align.RIGHT
            paint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            paint.textSize = 34f
            canvas.drawText("@${"%.2f".format(leg.odds)}", width - 100f, y + 72f, paint)
            paint.textAlign = Paint.Align.LEFT

            y += legHeight
        }

        // Footer
        val footerTop = height - footerHeight + 18f
        paint.color = border
        canvas.drawRect(76f, footerTop, width - 76f, footerTop + 3f, paint)

        val totalOdds = slip.computedTotalOdds
        val potentialWin = Math.round(stakeTzs * totalOdds)

        paint.color = muted
        paint.textSize = 22f
        paint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        canvas.drawText("TOTAL ODDS (${slip.legs.size} LEGS)", 84f, footerTop + 52f, paint)

        paint.color = gold
        paint.textSize = 58f
        canvas.drawText("%.2f".format(totalOdds), 84f, footerTop + 114f, paint)

        paint.textAlign = Paint.Align.RIGHT
        paint.color = muted
        paint.textSize = 22f
        canvas.drawText("STAKE TSh ${"%,d".format(stakeTzs)}", width - 84f, footerTop + 52f, paint)

        paint.color = green
        paint.textSize = 38f
        canvas.drawText("WIN TSh ${"%,d".format(potentialWin)}", width - 84f, footerTop + 106f, paint)
        paint.textAlign = Paint.Align.LEFT

        paint.color = muted
        paint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
        paint.textSize = 20f
        canvas.drawText("GOLDENODDS · Read the Game. Beat the Odds. · 18+ | GBT: 0800 110 051", 84f, height - 68f, paint)

        return bitmap
    }
}

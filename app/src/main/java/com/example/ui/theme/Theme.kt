package com.example.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp

private val GoldenOddsColorScheme = darkColorScheme(
    primary = GoGold,
    onPrimary = GoBlack,
    primaryContainer = GoGoldSelectedBg,
    onPrimaryContainer = GoGold,
    secondary = GoGreen,
    onSecondary = GoBlack,
    secondaryContainer = GoGreenBg,
    onSecondaryContainer = GoGreen,
    tertiary = GoGoldAvatar,
    onTertiary = GoWhite,
    background = GoBlack,
    onBackground = GoWhite,
    surface = GoCard,
    onSurface = GoWhite,
    surfaceVariant = GoCardInner,
    onSurfaceVariant = GoMuted,
    outline = GoBorderStrong,
    outlineVariant = GoBorder,
    error = GoRed,
    onError = GoWhite
)

private val GoldenOddsShapes = Shapes(
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(16.dp),
    extraLarge = RoundedCornerShape(24.dp)
)

@Composable
fun GoldenOddsTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = GoldenOddsColorScheme,
        typography = GoldenOddsTypography,
        shapes = GoldenOddsShapes,
        content = content
    )
}

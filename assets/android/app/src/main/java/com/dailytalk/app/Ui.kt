package com.dailytalk.app

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage

val Cream = Color(0xFFFFF8EB)
val Ivory = Color(0xFFFFFDF7)
val Yellow = Color(0xFFFFBE3D)
val Orange = Color(0xFFF58A1F)
val Cocoa = Color(0xFF3A2A22)
val Muted = Color(0xFF7A6A60)
val LineColor = Color(0xFFF0E4CF)
val Danger = Color(0xFFC0392B)
val Sand = Color(0xFFFFE9B0)

@Composable
fun DailyTalkTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = Yellow, onPrimary = Cocoa, secondary = Orange, onSecondary = Color.White,
            background = Cream, onBackground = Cocoa, surface = Ivory, onSurface = Cocoa,
            error = Danger, surfaceVariant = Color(0xFFFFF1CC), onSurfaceVariant = Cocoa,
        ),
        content = content,
    )
}

@Composable
fun Avatar(name: String, photo: String?, size: Dp = 44.dp) {
    if (!photo.isNullOrBlank()) {
        AsyncImage(model = photo, contentDescription = null, modifier = Modifier.size(size).clip(CircleShape))
    } else {
        Box(Modifier.size(size).clip(CircleShape).background(Yellow), contentAlignment = Alignment.Center) {
            Text(Labels.initials(name), color = Cocoa, fontWeight = FontWeight.ExtraBold, fontSize = (size.value * 0.38f).sp)
        }
    }
}

/** A simple dialog. With no confirm action it just has a Close button. */
@Composable
fun Dlg(
    title: String,
    onClose: () -> Unit,
    confirmLabel: String? = null,
    onConfirm: (() -> Unit)? = null,
    danger: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    AlertDialog(
        onDismissRequest = onClose,
        containerColor = Ivory,
        title = { Text(title, fontWeight = FontWeight.ExtraBold) },
        text = { Column(content = content) },
        confirmButton = {
            if (confirmLabel != null && onConfirm != null) {
                TextButton(onClick = onConfirm) { Text(confirmLabel, color = if (danger) Danger else Cocoa, fontWeight = FontWeight.ExtraBold) }
            } else {
                TextButton(onClick = onClose) { Text("Close", color = Cocoa, fontWeight = FontWeight.ExtraBold) }
            }
        },
        dismissButton = if (confirmLabel != null && onConfirm != null) {
            { TextButton(onClick = onClose) { Text("Cancel", color = Muted) } }
        } else null,
    )
}

@Composable
fun Wave(modifier: Modifier = Modifier.fillMaxSize()) {
    Canvas(modifier) {
        val w = size.width
        val h = size.height
        val p1 = Path().apply {
            moveTo(0f, h * 0.55f)
            cubicTo(w * 0.2f, h * 0.2f, w * 0.4f, h * 0.9f, w * 0.6f, h * 0.55f)
            cubicTo(w * 0.8f, h * 0.25f, w * 0.9f, h * 0.35f, w, h * 0.5f)
            lineTo(w, h); lineTo(0f, h); close()
        }
        val p2 = Path().apply {
            moveTo(0f, h * 0.78f)
            cubicTo(w * 0.22f, h * 0.5f, w * 0.42f, h * 1.05f, w * 0.65f, h * 0.78f)
            cubicTo(w * 0.8f, h * 0.62f, w * 0.92f, h * 0.7f, w, h * 0.75f)
            lineTo(w, h); lineTo(0f, h); close()
        }
        drawPath(p1, Sand.copy(alpha = 0.8f))
        drawPath(p2, Yellow.copy(alpha = 0.5f))
    }
}

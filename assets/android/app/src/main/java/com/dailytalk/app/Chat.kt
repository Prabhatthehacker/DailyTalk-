package com.dailytalk.app

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.widget.Toast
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
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Send
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.io.File
import java.text.DateFormat
import java.util.Calendar
import java.util.Date

object Prefs {
    fun of(ctx: Context) = ctx.getSharedPreferences("dt", Context.MODE_PRIVATE)
}

data class Out(
    val id: String, val kind: String, val text: String?, val uri: Uri?, val mime: String?, val gif: String?,
    val at: Long, val status: String, val error: String?, val url: String?, val progress: Boolean = false,
)

data class Line(val key: String, val at: Long, val from: String, val kind: String, val text: String?, val url: String?, val out: Out?)

fun dayLabel(ms: Long): String {
    val now = Calendar.getInstance()
    val d = Calendar.getInstance().apply { timeInMillis = ms }
    fun start(c: Calendar): Long = Calendar.getInstance().apply { timeInMillis = c.timeInMillis; set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }.timeInMillis
    val diff = Math.round((start(now) - start(d)) / 86400000.0).toInt()
    return when (diff) {
        0 -> "Today"
        1 -> "Yesterday"
        else -> DateFormat.getDateInstance(DateFormat.MEDIUM).format(Date(ms))
    }
}

@Composable
fun SenderName(uid: String) {
    val n by produceState("", uid) { value = try { Repo.getProfile(uid)?.name ?: "Member" } catch (e: Exception) { "Member" } }
    Text(n, color = Orange, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
}

@Composable
fun AudioBubble(url: String) {
    var player by remember { mutableStateOf<MediaPlayer?>(null) }
    var playing by remember { mutableStateOf(false) }
    DisposableEffect(Unit) { onDispose { player?.release() } }
    TextButton(onClick = {
        val p = player
        if (p == null) {
            val mp = MediaPlayer()
            try {
                mp.setDataSource(url)
                mp.setOnPreparedListener { it.start(); playing = true }
                mp.setOnCompletionListener { playing = false; it.release(); player = null }
                mp.prepareAsync()
                player = mp
            } catch (e: Exception) {
                mp.release()
            }
        } else if (playing) { p.pause(); playing = false } else { p.start(); playing = true }
    }) { Text(if (playing) "⏸ Pause" else "▶ Play voice message", color = Cocoa, fontWeight = FontWeight.Bold) }
}

@Suppress("DEPRECATION")
@Composable
fun ChatScreen(chatId: String, me: Profile, contacts: Map<String, String>, showBack: Boolean, onBack: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val meta by remember(chatId) { Repo.meta(chatId) }.collectAsState(initial = null)
    var info by remember(chatId) { mutableStateOf<ChatInfo?>(null) }
    LaunchedEffect(chatId, meta, contacts) { info = Repo.resolveInfo(chatId, meta, me, contacts) }
    val reads by remember(chatId) { Repo.reads(chatId) }.collectAsState(initial = emptyMap())
    var limit by remember(chatId) { mutableStateOf(30) }
    val msgs by remember(chatId, limit) { Repo.messages(chatId, limit) }.collectAsState(initial = emptyList())
    val out = remember(chatId) { mutableStateListOf<Out>() }
    var text by remember(chatId) { mutableStateOf("") }
    var panel by remember(chatId) { mutableStateOf("") } // emoji, gif
    var plusMenu by remember { mutableStateOf(false) }
    var showWarn by remember { mutableStateOf(false) }
    var pending by remember { mutableStateOf<(() -> Unit)?>(null) }
    fun toast(m: String) = Toast.makeText(ctx, m, Toast.LENGTH_SHORT).show()

    LaunchedEffect(chatId, msgs.size) { if (msgs.isNotEmpty()) Repo.markRead(chatId, me.uid) }

    fun patch(id: String, f: (Out) -> Out) { val i = out.indexOfFirst { it.id == id }; if (i >= 0) out[i] = f(out[i]) }

    fun run(item: Out) {
        patch(item.id) { it.copy(status = "sending", error = null) }
        scope.launch {
            try {
                val inf = info
                if (inf == null || inf.memberIds.isEmpty()) throw IllegalStateException("The chat is still loading. Try again.")
                var value: String? = item.text ?: item.gif ?: item.url
                if (item.kind != "text" && value == null && item.uri != null) {
                    patch(item.id) { it.copy(progress = true) }
                    value = Net.upload(ctx, item.uri, item.mime)
                    val v = value
                    patch(item.id) { it.copy(url = v, progress = false) }
                }
                Repo.sendMessage(chatId, inf.memberIds, me.uid, item.id, item.kind, value ?: "")
                out.removeAll { it.id == item.id }
            } catch (e: Exception) {
                val m = e.message ?: "Failed"
                patch(item.id) { it.copy(status = "failed", progress = false, error = if (m == "timeout") "Not sent. Check your internet." else if (m.contains("ermission", true)) "Not allowed to send here." else m) }
            }
        }
    }

    fun enqueue(kind: String, text: String? = null, uri: Uri? = null, mime: String? = null, gif: String? = null) {
        val item = Out(Repo.newMessageId(chatId), kind, text, uri, mime, gif, System.currentTimeMillis(), "sending", null, null)
        out.add(item)
        run(item)
    }

    fun withWarning(action: () -> Unit) {
        if (Prefs.of(ctx).getBoolean("media_ok", false)) action() else { pending = action; showWarn = true }
    }

    val pickMedia = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(10)) { uris ->
        val good = ArrayList<Pair<Uri, String>>()
        for (u in uris) {
            val mime = Net.mimeOf(ctx, u)
            val err = MediaRules.validate(mime, Net.sizeOf(ctx, u).let { if (it < 0) 1L else it }, BuildConfig.MAX_UPLOAD_MB)
            if (err != null) toast(err) else if (mime != null && MediaRules.kindOf(mime) != "audio") good.add(u to mime)
        }
        if (good.isNotEmpty()) withWarning { good.forEach { (u, m) -> enqueue(MediaRules.kindOf(m) ?: "image", uri = u, mime = m) } }
    }

    /* ----- voice recording ----- */
    var recorder by remember { mutableStateOf<MediaRecorder?>(null) }
    var recFile by remember { mutableStateOf<File?>(null) }
    var recSecs by remember { mutableStateOf(0) }

    fun stopRec(send: Boolean) {
        val r = recorder
        val f = recFile
        recorder = null; recFile = null
        if (r != null) {
            try { r.stop() } catch (e: RuntimeException) { /* recording too short */ }
            r.release()
        }
        if (send && f != null && f.length() > 0) enqueue("audio", uri = Uri.fromFile(f), mime = "audio/mp4")
        else f?.delete()
    }

    fun beginRec() {
        try {
            val f = File.createTempFile("voice", ".m4a", ctx.cacheDir)
            val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(ctx) else MediaRecorder()
            r.setAudioSource(MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setOutputFile(f.absolutePath)
            r.prepare(); r.start()
            recFile = f; recorder = r; recSecs = 0
        } catch (e: Exception) {
            toast("Could not start the microphone.")
        }
    }

    val micPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) withWarning { beginRec() } else toast("Microphone permission was denied. Allow it in the phone's settings.")
    }

    LaunchedEffect(recorder) {
        if (recorder != null) {
            while (recorder != null) {
                delay(1000)
                recSecs++
                if (recSecs >= 300) stopRec(true) // 5 minutes at most
            }
        }
    }
    DisposableEffect(chatId) { onDispose { recorder?.let { try { it.stop() } catch (e: RuntimeException) { }; it.release() } } }

    /* ----- list ----- */
    val lines = remember(msgs, out.toList()) {
        (msgs.map { Line(it.id, it.at, it.from, it.kind, it.text, it.url, null) } +
            out.map { Line(it.id, it.at, me.uid, it.kind, it.text, it.gif ?: it.url ?: it.uri?.toString(), it) }).sortedBy { it.at }
    }
    val display = remember(lines) {
        val l = ArrayList<Any>(); var last = ""
        for (x in lines) { val d = dayLabel(x.at); if (d != last) { l.add(d); last = d }; l.add(x) }
        l as List<Any>
    }
    val listState = rememberLazyListState()
    LaunchedEffect(lines.lastOrNull()?.key) { if (display.isNotEmpty()) listState.scrollToItem(display.size - 1) }

    val inf = info
    val isSelf = inf?.type == "self"
    val others = (inf?.memberIds ?: emptyList()).filter { it != me.uid }
    fun delivered(at: Long) = others.isNotEmpty() && others.all { (reads[it] ?: 0L) >= at }

    Column(Modifier.fillMaxSize().background(Cream).statusBarsPadding().imePadding()) {
        Row(Modifier.fillMaxWidth().background(Ivory).padding(8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (showBack) BackCircle(onBack)
            if (inf != null) {
                Avatar(inf.title, inf.photo, 40.dp)
                Column(Modifier.weight(1f)) {
                    Text(inf.title, fontWeight = FontWeight.ExtraBold, maxLines = 1)
                    val sub = if (inf.type == "group") "${inf.memberIds.size} members" else if (isSelf) "Notes to yourself" else ""
                    if (sub.isNotEmpty()) Text(sub, color = Muted, fontSize = 12.sp)
                }
                ChatMenu(inf, me, onBack)
            } else Text("Loading…", Modifier.weight(1f))
        }

        LazyColumn(Modifier.weight(1f).fillMaxWidth().padding(horizontal = 10.dp), state = listState, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (msgs.size >= limit) item { TextButton(onClick = { limit += 30 }) { Text("Load older messages", color = Orange) } }
            if (display.isEmpty()) item { Text(if (isSelf) "Save ideas and notes here. Only you can see this chat." else "No messages yet. Say hello!", color = Muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(24.dp)) }
            items(display, key = { if (it is Line) it.key else "day-$it" }) { d ->
                if (d is String) {
                    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                        Text(d, fontSize = 12.sp, modifier = Modifier.clip(RoundedCornerShape(99.dp)).background(Yellow.copy(alpha = 0.3f)).padding(horizontal = 12.dp, vertical = 3.dp))
                    }
                } else if (d is Line) {
                    val mine = d.from == me.uid
                    val failed = d.out?.status == "failed"
                    Column(Modifier.fillMaxWidth(), horizontalAlignment = if (mine) Alignment.End else Alignment.Start) {
                        Column(
                            Modifier.widthIn(max = 300.dp).clip(RoundedCornerShape(16.dp))
                                .background(if (failed) Color(0xFFFDE3DF) else if (mine) Color(0xFFFFE9B0) else Color.White).padding(horizontal = 12.dp, vertical = 8.dp),
                        ) {
                            if (inf?.type == "group" && !mine) SenderName(d.from)
                            when (d.kind) {
                                "text" -> Text(d.text ?: "")
                                "image", "gif" -> if (d.url != null) AsyncImage(
                                    model = d.url, contentDescription = if (d.kind == "gif") "GIF" else "Photo",
                                    modifier = Modifier.fillMaxWidth().heightIn(max = 300.dp).clip(RoundedCornerShape(12.dp)), contentScale = ContentScale.Fit,
                                )
                                "video" -> TextButton(onClick = {
                                    val u = d.url
                                    if (u != null) try { ctx.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(Uri.parse(u), "video/*")) } catch (e: ActivityNotFoundException) { toast("No video player found.") }
                                }) { Text("▶ Play video", color = Cocoa, fontWeight = FontWeight.Bold) }
                                "audio" -> if (d.url != null && d.out == null) AudioBubble(d.url) else Text("\uD83C\uDFA4 Voice message")
                            }
                            Row(Modifier.align(Alignment.End), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                val o = d.out
                                if (o == null) {
                                    Text(DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(d.at)), color = Muted, fontSize = 11.sp)
                                    if (mine && !isSelf) Text(if (delivered(d.at)) "✓✓" else "✓", color = if (delivered(d.at)) Color(0xFF2D8CFF) else Muted, fontSize = 12.sp)
                                } else if (o.status == "sending") {
                                    Text(if (o.progress) "Uploading…" else "Sending…", color = Muted, fontSize = 11.sp)
                                } else {
                                    Text(o.error ?: "Failed", color = Danger, fontSize = 11.sp)
                                    Text("Retry", color = Danger, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp, modifier = Modifier.clickable { run(o) })
                                }
                            }
                        }
                    }
                }
            }
        }

        if (panel == "emoji") EmojiPanel { text += it }
        if (panel == "gif") GifPanel { url -> panel = ""; enqueue("gif", gif = url) }

        val blockedByMe = inf?.blockedBy?.contains(me.uid) == true
        if (blockedByMe && inf != null) {
            Row(Modifier.fillMaxWidth().background(Ivory).padding(horizontal = 14.dp, vertical = 8.dp).navigationBarsPadding(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Text("You blocked this contact.")
                Button(onClick = {
                    scope.launch {
                        try { Repo.unblockContact(chatId, me.uid, inf.otherUid ?: "") } catch (e: Exception) { toast("Could not unblock. Try again.") }
                    }
                }, colors = ButtonDefaults.buttonColors(containerColor = Yellow, contentColor = Cocoa)) { Text("Unblock", fontWeight = FontWeight.ExtraBold) }
            }
        }
        if (!blockedByMe) Row(Modifier.fillMaxWidth().background(Ivory).padding(horizontal = 6.dp, vertical = 6.dp).navigationBarsPadding(), verticalAlignment = Alignment.Bottom) {
            if (recorder != null) {
                IconButton(onClick = { stopRec(false) }) { Icon(Icons.Default.Delete, contentDescription = "Cancel recording") }
                Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(Modifier.size(10.dp).clip(CircleShape).background(Danger))
                    Text("Recording ${Labels.duration(recSecs)} / 5:00", fontWeight = FontWeight.Bold)
                }
                IconButton(onClick = { stopRec(true) }, modifier = Modifier.clip(CircleShape).background(Yellow)) { Icon(Icons.Default.Send, contentDescription = "Send voice message") }
            } else {
                TextButton(onClick = { panel = if (panel == "emoji") "" else "emoji" }, contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp), modifier = Modifier.size(44.dp)) { Text("😊", fontSize = 24.sp) }
                TextButton(onClick = { panel = if (panel == "gif") "" else "gif" }, contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp), modifier = Modifier.size(44.dp)) { Text("GIF", color = Cocoa, fontWeight = FontWeight.ExtraBold) }
                OutlinedTextField(
                    value = text, onValueChange = { text = it.take(4000) }, modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                    placeholder = { Text("Message") }, shape = RoundedCornerShape(24.dp), maxLines = 4,
                    trailingIcon = {
                        Box {
                            IconButton(onClick = { plusMenu = true }) { Icon(Icons.Default.Add, contentDescription = "Add photos or videos") }
                            DropdownMenu(expanded = plusMenu, onDismissRequest = { plusMenu = false }) {
                                DropdownMenuItem(text = { Text("Gallery (photos and videos)") }, onClick = {
                                    plusMenu = false
                                    pickMedia.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo))
                                })
                            }
                        }
                    },
                )
                if (text.isNotBlank()) {
                    IconButton(onClick = { enqueue("text", text = text.trim()); text = ""; panel = "" }, modifier = Modifier.clip(CircleShape).background(Yellow)) { Icon(Icons.Default.Send, contentDescription = "Send") }
                } else {
                    TextButton(onClick = {
                        if (ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED) withWarning { beginRec() }
                        else micPermission.launch(Manifest.permission.RECORD_AUDIO)
                    }, contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp), modifier = Modifier.size(44.dp)) { Text("🎤", fontSize = 22.sp) }
                }
            }
        }
    }

    if (showWarn) Dlg("Before you share media", onClose = { showWarn = false; pending = null }, confirmLabel = "I understand", onConfirm = {
        Prefs.of(ctx).edit().putBoolean("media_ok", true).apply()
        showWarn = false
        pending?.invoke(); pending = null
    }) { Text("Photos, videos and voice messages are uploaded to a free public file host (catbox.moe). Anyone who gets the link can open the file, and it cannot be deleted later. Do not share anything private.") }
}

private val TONE_COLORS = listOf(0xFFFFCC4DL, 0xFFF7DECEL, 0xFFF3D2A2L, 0xFFD5AB88L, 0xFFAF7E57L, 0xFF7C533EL)

@Composable
fun EmojiPanel(onPick: (String) -> Unit) {
    val ctx = LocalContext.current
    val cats = remember { EmojiData.load(ctx) }
    val prefs = remember { Prefs.of(ctx) }
    var cat by remember { mutableStateOf("recent") }
    var tone by remember { mutableStateOf(prefs.getInt("tone", 0)) }
    var recent by remember { mutableStateOf((prefs.getString("recent", "") ?: "").split("\n").filter { it.isNotEmpty() }) }
    val shownItems = if (cat == "recent") recent.map { EmojiItem(it, "", emptyList()) } else cats.firstOrNull { it.id == cat }?.items ?: emptyList()
    Column(Modifier.fillMaxWidth().height(270.dp).background(Ivory)) {
        Row(Modifier.horizontalScroll(rememberScrollState())) {
            TextButton(onClick = { cat = "recent" }) { Text("🕘", fontSize = 20.sp) }
            cats.forEach { c -> TextButton(onClick = { cat = c.id }) { Text(c.icon, fontSize = 20.sp) } }
        }
        Row(Modifier.padding(horizontal = 10.dp, vertical = 2.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Skin tone", color = Muted, fontSize = 12.sp)
            TONE_COLORS.forEachIndexed { i, c ->
                Box(Modifier.size(26.dp).clip(CircleShape).background(Color(c)).border(if (tone == i) 2.dp else 0.dp, Cocoa, CircleShape)
                    .clickable { tone = i; prefs.edit().putInt("tone", i).apply() })
            }
        }
        if (cat == "recent" && recent.isEmpty()) Text("Emojis you use will show up here.", color = Muted, modifier = Modifier.padding(12.dp))
        LazyVerticalGrid(GridCells.Adaptive(44.dp), Modifier.fillMaxSize()) {
            items(shownItems) { e ->
                val shown = if (e.tones.size == 5 && tone > 0) e.tones[tone - 1] else e.ch
                Box(Modifier.size(44.dp).clickable {
                    onPick(shown)
                    recent = (listOf(shown) + recent.filter { it != shown }).take(32)
                    prefs.edit().putString("recent", recent.joinToString("\n")).apply()
                }, contentAlignment = Alignment.Center) { Text(shown, fontSize = 26.sp) }
            }
        }
    }
}

@Composable
fun GifPanel(onPick: (String) -> Unit) {
    var q by remember { mutableStateOf("") }
    var gifs by remember { mutableStateOf<List<Gif>>(emptyList()) }
    var msg by remember { mutableStateOf("Loading…") }
    LaunchedEffect(q) {
        if (q.isNotEmpty()) delay(400)
        try {
            msg = "Loading…"
            gifs = Net.giphy(q)
            msg = if (gifs.isEmpty()) "No GIFs found." else ""
        } catch (e: Exception) {
            msg = e.message ?: "Could not load GIFs."
        }
    }
    Column(Modifier.fillMaxWidth().height(300.dp).background(Ivory).padding(8.dp)) {
        OutlinedTextField(q, { q = it }, Modifier.fillMaxWidth(), placeholder = { Text("Search GIFs") }, singleLine = true, shape = RoundedCornerShape(24.dp))
        if (msg.isNotEmpty()) Text(msg, color = Muted, modifier = Modifier.padding(6.dp))
        LazyVerticalGrid(GridCells.Fixed(3), Modifier.weight(1f)) {
            items(gifs) { g ->
                AsyncImage(
                    model = g.preview, contentDescription = "GIF",
                    modifier = Modifier.padding(2.dp).aspectRatio(1f).clip(RoundedCornerShape(8.dp)).clickable { onPick(g.url) },
                    contentScale = ContentScale.Crop,
                )
            }
        }
        Text("Powered by GIPHY", color = Muted, fontSize = 11.sp, modifier = Modifier.align(Alignment.CenterHorizontally))
    }
}

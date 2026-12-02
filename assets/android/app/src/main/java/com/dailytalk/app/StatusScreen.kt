package com.dailytalk.app

import android.net.Uri
import android.widget.Toast
import android.widget.VideoView
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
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
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

data class Person(val uid: String, val name: String, val photo: String?, val statuses: List<Status>)
data class VItem(val sid: String, val kind: String, val text: String?, val bg: String?, val url: String?, val caption: String?)

private val BACKGROUNDS = listOf(0xFFFFBE3DL, 0xFFF58A1FL, 0xFFE8A87CL, 0xFF9BC4A0L, 0xFF8FB8DEL, 0xFFC9A0DCL)
private val JOKES = listOf(
    "I told my phone a joke. It laughed in vibrate mode.",
    "Why did the message cross the network? To get to the other side-bar.",
    "My battery and I have a lot in common. We both die at 1%.",
    "I asked my WiFi for support. It said it was feeling disconnected.",
    "Why was the emoji so calm? It had a smiley outlook.",
)

private fun toItems(list: List<Status>): List<VItem> = list.flatMap { s ->
    if (s.kind == "text") listOf(VItem(s.id, "text", s.text, s.bg, null, null))
    else s.items.map { VItem(s.id, it.kind, null, null, it.url, it.caption) }
}

@Composable
fun StatusTab(me: Profile, contacts: Map<String, String>) {
    var people by remember { mutableStateOf<List<Person>>(emptyList()) }
    var mine by remember { mutableStateOf<List<Status>>(emptyList()) }
    var refresh by remember { mutableStateOf(0) }
    var creating by remember { mutableStateOf(false) }
    var viewing by remember { mutableStateOf<Person?>(null) }

    LaunchedEffect(me.uid, contacts, refresh) {
        mine = Repo.loadStatuses(me.uid)
        val list = ArrayList<Person>()
        for (u in try { Repo.friendUids(me.uid) } catch (e: Exception) { emptyList() }) {
            val p = try { Repo.getProfile(u) } catch (e: Exception) { null } ?: continue
            val st = Repo.loadStatuses(u)
            if (st.isNotEmpty()) list.add(Person(u, Labels.contactTitle(contacts[p.number], p.number), p.photo, st))
        }
        people = list.sortedByDescending { it.statuses.last().createdAt }
    }

    LazyColumn(Modifier.fillMaxSize()) {
        item {
            Row(Modifier.fillMaxWidth().clickable { if (mine.isEmpty()) creating = true else viewing = Person(me.uid, "My status", me.photo, mine) }.padding(14.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Avatar(me.name, me.photo, 48.dp)
                Column(Modifier.weight(1f)) {
                    Text("My status", fontWeight = FontWeight.ExtraBold)
                    Text(if (mine.isEmpty()) "Tap to add a status" else "${mine.size} update${if (mine.size > 1) "s" else ""} · ${listTime(mine.last().createdAt)}", color = Muted, fontSize = 14.sp)
                }
                TextButton(onClick = { creating = true }) { Text("+ Add", color = Orange, fontWeight = FontWeight.ExtraBold) }
            }
            Text("Recent updates (disappear after 24 hours)", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 14.dp))
        }
        if (people.isEmpty()) item { Text("No updates yet. You see statuses from people you chat with.", color = Muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(24.dp)) }
        items(people, key = { it.uid }) { p ->
            Row(Modifier.fillMaxWidth().clickable { viewing = p }.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(Modifier.clip(CircleShape).border(3.dp, Orange, CircleShape).padding(3.dp)) { Avatar(p.name, p.photo, 44.dp) }
                Column {
                    Text(p.name, fontWeight = FontWeight.ExtraBold)
                    Text(listTime(p.statuses.last().createdAt), color = Muted, fontSize = 14.sp)
                }
            }
        }
    }

    if (creating) CreateStatus(me, onClose = { creating = false }, onDone = { creating = false; refresh++ })
    viewing?.let { v -> StatusViewer(v, me, onClose = { viewing = null; refresh++ }) }
}

data class Draft(val uri: Uri, val mime: String, val caption: String)

@Composable
fun CreateStatus(me: Profile, onClose: () -> Unit, onDone: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var mode by remember { mutableStateOf("text") }
    var text by remember { mutableStateOf("") }
    var bg by remember { mutableStateOf(BACKGROUNDS[0]) }
    val drafts = remember { mutableStateListOf<Draft>() }
    var busy by remember { mutableStateOf("") }
    var err by remember { mutableStateOf("") }

    val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(10)) { uris ->
        for (u in uris) {
            if (drafts.size >= 10) { Toast.makeText(ctx, "You can add up to 10 photos or videos.", Toast.LENGTH_SHORT).show(); break }
            val mime = Net.mimeOf(ctx, u)
            val e = MediaRules.validate(mime, Net.sizeOf(ctx, u).let { if (it < 0) 1L else it }, BuildConfig.MAX_UPLOAD_MB)
            val k = MediaRules.kindOf(mime)
            if (e != null || mime == null || k == "audio") Toast.makeText(ctx, e ?: "Only photos and videos can be a status.", Toast.LENGTH_SHORT).show()
            else drafts.add(Draft(u, mime, ""))
        }
    }

    fun post() {
        err = ""
        scope.launch {
            try {
                if (mode == "text") {
                    if (text.isBlank()) { err = "Type something first."; return@launch }
                    busy = "Posting…"
                    Repo.postStatus(me.uid, "text", text.trim(), "#%06X".format((bg and 0xFFFFFFL).toInt()), emptyList())
                } else {
                    if (drafts.isEmpty()) { err = "Pick at least one photo or video."; return@launch }
                    Prefs.of(ctx).edit().putBoolean("media_ok", true).apply()
                    val items = ArrayList<StatusItem>()
                    drafts.toList().forEachIndexed { i, d ->
                        busy = "Uploading ${i + 1} of ${drafts.size}…"
                        val url = Net.upload(ctx, d.uri, d.mime)
                        items.add(StatusItem(MediaRules.kindOf(d.mime) ?: "image", url, d.caption.trim().ifEmpty { null }))
                    }
                    busy = "Posting…"
                    Repo.postStatus(me.uid, "media", null, null, items)
                }
                Toast.makeText(ctx, "Status posted", Toast.LENGTH_SHORT).show()
                onDone()
            } catch (e: Exception) {
                err = if ((e.message ?: "").contains("ermission", true)) "Could not post. Please try again." else e.message ?: "Could not post."
                busy = ""
            }
        }
    }

    Dlg("New status", onClose = { if (busy.isEmpty()) onClose() }, confirmLabel = if (busy.isEmpty()) "Post status" else busy, onConfirm = { if (busy.isEmpty()) post() }) {
        Column(Modifier.verticalScroll(rememberScrollState())) {
            Row {
                TextButton(onClick = { mode = "text" }, colors = ButtonDefaults.textButtonColors(containerColor = if (mode == "text") Yellow.copy(alpha = 0.35f) else Color.Transparent, contentColor = Cocoa)) { Text("Text") }
                TextButton(onClick = { mode = "media" }, colors = ButtonDefaults.textButtonColors(containerColor = if (mode == "media") Yellow.copy(alpha = 0.35f) else Color.Transparent, contentColor = Cocoa)) { Text("Photos & videos") }
            }
            if (mode == "text") {
                OutlinedTextField(text, { text = it.take(700) }, Modifier.fillMaxWidth().background(Color(bg)), placeholder = { Text("What's on your mind?") }, minLines = 3)
                Row(Modifier.padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    BACKGROUNDS.forEach { c -> Box(Modifier.size(28.dp).clip(CircleShape).background(Color(c)).border(if (bg == c) 3.dp else 0.dp, Cocoa, CircleShape).clickable { bg = c }) }
                    TextButton(onClick = { text = JOKES.random() }) { Text("😄 Joke", color = Cocoa) }
                }
            } else {
                TextButton(onClick = { pick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo)) }) { Text("Add photos or videos (${drafts.size}/10)", color = Orange, fontWeight = FontWeight.ExtraBold) }
                drafts.forEachIndexed { i, d ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (MediaRules.kindOf(d.mime) == "image") AsyncImage(d.uri, null, Modifier.size(56.dp).clip(RoundedCornerShape(10.dp)), contentScale = ContentScale.Crop)
                        else Box(Modifier.size(56.dp).clip(RoundedCornerShape(10.dp)).background(Color.Black), contentAlignment = Alignment.Center) { Text("▶", color = Color.White) }
                        OutlinedTextField(d.caption, { c -> drafts[i] = d.copy(caption = c.take(500)) }, Modifier.weight(1f), placeholder = { Text("Caption") }, singleLine = true)
                        TextButton(onClick = { drafts.removeAt(i) }) { Text("✕", color = Danger) }
                    }
                }
                Text("Files are uploaded to a public host (catbox.moe). Links are public and cannot be deleted.", color = Muted, fontSize = 12.sp)
            }
            if (err.isNotEmpty()) Text(err, color = Danger)
        }
    }
}

@Composable
fun StatusViewer(person: Person, me: Profile, onClose: () -> Unit) {
    val own = person.uid == me.uid
    val scope = rememberCoroutineScope()
    var items by remember { mutableStateOf(toItems(person.statuses)) }
    var idx by remember { mutableStateOf(0) }
    var pct by remember { mutableStateOf(0f) }
    var confirmDel by remember { mutableStateOf(false) }
    var video by remember { mutableStateOf<VideoView?>(null) }

    fun next() { if (idx + 1 >= items.size) onClose() else idx++ }
    fun prev() { if (idx > 0) idx-- }
    val cur0 = items.getOrNull(idx)

    LaunchedEffect(idx, items) {
        val cur = items.getOrNull(idx) ?: return@LaunchedEffect
        pct = 0f
        if (!own) Repo.markViewed(person.uid, cur.sid, me.uid)
        if (cur.kind == "video") {
            while (true) {
                delay(200)
                val v = video
                if (v != null && v.duration > 0) pct = v.currentPosition.toFloat() / v.duration.toFloat()
            }
        } else {
            repeat(100) { delay(50); pct = (it + 1) / 100f }
            next()
        }
    }

    Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Column(Modifier.fillMaxSize().background(Color(0xFF111111)).statusBarsPadding().navigationBarsPadding()) {
            Row(Modifier.fillMaxWidth().padding(10.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                items.forEachIndexed { i, _ ->
                    Box(Modifier.weight(1f).height(3.dp).background(Color.White.copy(alpha = 0.3f))) {
                        Box(Modifier.fillMaxHeight().fillMaxWidth(if (i < idx) 1f else if (i == idx) pct.coerceIn(0f, 1f) else 0f).background(Color.White))
                    }
                }
            }
            Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Avatar(person.name, person.photo, 36.dp)
                Text(person.name, color = Color.White, fontWeight = FontWeight.ExtraBold, modifier = Modifier.weight(1f))
                if (own && cur0 != null) ViewCount(me.uid, cur0.sid)
                if (own) TextButton(onClick = { confirmDel = true }) { Text("Delete", color = Color.White) }
                TextButton(onClick = onClose) { Text("Close", color = Color.White) }
            }
            Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                if (cur0 != null) {
                    when (cur0.kind) {
                        "text" -> Box(Modifier.fillMaxSize().background(Color(android.graphics.Color.parseColor(cur0.bg ?: "#FFBE3D"))), contentAlignment = Alignment.Center) {
                            Text(cur0.text ?: "", color = Cocoa, fontSize = 28.sp, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center, modifier = Modifier.padding(28.dp))
                        }
                        "image" -> AsyncImage(cur0.url, cur0.caption ?: "Status photo", Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
                        else -> key(idx) {
                            AndroidView(modifier = Modifier.fillMaxSize(), factory = { c ->
                                VideoView(c).apply {
                                    setVideoURI(Uri.parse(cur0.url))
                                    setOnPreparedListener { mp -> mp.start() }
                                    setOnCompletionListener { next() }
                                    video = this
                                }
                            })
                        }
                    }
                }
                Box(Modifier.align(Alignment.CenterStart).fillMaxHeight().width(90.dp).clickable { prev() })
                Box(Modifier.align(Alignment.CenterEnd).fillMaxHeight().width(90.dp).clickable { next() })
            }
            Text(cur0?.caption ?: "", color = Color.White, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(16.dp))
        }
    }

    if (confirmDel && cur0 != null) Dlg("Delete this status?", onClose = { confirmDel = false }, confirmLabel = "Delete", danger = true, onConfirm = {
        confirmDel = false
        scope.launch {
            try { Repo.deleteStatus(me.uid, cur0.sid) } catch (e: Exception) { }
            val rest = items.filter { x -> x.sid != cur0.sid }
            if (rest.isEmpty()) onClose() else { items = rest; idx = 0 }
        }
    }) { Text("It will be removed for everyone.") }
}

@Composable
fun ViewCount(owner: String, sid: String) {
    val n by remember(sid) { Repo.viewCount(owner, sid) }.collectAsState(initial = 0)
    Text("👁 $n", color = Color.White)
}

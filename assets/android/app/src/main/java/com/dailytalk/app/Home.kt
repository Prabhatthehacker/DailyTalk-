package com.dailytalk.app

import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.util.Date

@Composable
fun MainScreen(me: Profile, user: FirebaseUser) {
    val ctx = LocalContext.current
    val wide = LocalConfiguration.current.screenWidthDp >= 700
    var openChat by remember { mutableStateOf<String?>(null) }
    var settings by remember { mutableStateOf(false) }
    var tab by remember { mutableStateOf(0) }
    var query by remember { mutableStateOf("") }
    var addMenu by remember { mutableStateOf(false) }
    var dlg by remember { mutableStateOf("") } // chat, group, account, logout

    val entries by remember(me.uid) { Repo.chatEntries(me.uid) }.collectAsState(initial = emptyList())
    val contacts by remember(me.uid) { Repo.contacts(me.uid) }.collectAsState(initial = emptyMap())
    val selfId = Repo.selfChatId(me.uid)
    val allEntries = if (entries.any { it.id == selfId }) entries else listOf(ChatEntry(selfId, null, 0L, null, 0L, false)) + entries

    var infos by remember { mutableStateOf<Map<String, ChatInfo>>(emptyMap()) }
    val key = allEntries.joinToString("|") { it.id + ":" + it.lastAt + ":" + it.hidden }
    LaunchedEffect(key, contacts) {
        val out = HashMap<String, ChatInfo>()
        for (e in allEntries) {
            if (e.hidden) continue
            val meta = if (e.id == selfId) null else Repo.getMeta(e.id)
            out[e.id] = Repo.resolveInfo(e.id, meta, me, contacts)
        }
        infos = out
    }

    // local notifications while the app is running
    var prevUnread by remember { mutableStateOf<Map<String, Long>?>(null) }
    LaunchedEffect(entries) {
        val cur = entries.associate { it.id to it.unread }
        val before = prevUnread
        prevUnread = cur
        if (before != null) {
            entries.forEach { e ->
                if (e.unread > (before[e.id] ?: 0L) && openChat != e.id) {
                    Notifier.show(ctx, infos[e.id]?.title ?: "Daily Talk", Labels.lastLabel(e.lastKind, e.last))
                }
            }
        }
    }

    fun close() { openChat = null; settings = false }
    BackHandler(enabled = !wide && (openChat != null || settings)) { close() }

    val list: @Composable () -> Unit = {
        Column(Modifier.fillMaxSize().background(Ivory).statusBarsPadding()) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Image(painterResource(R.drawable.logo_icon), contentDescription = "Daily Talk", modifier = Modifier.size(40.dp))
                Box(Modifier.padding(start = 8.dp).clip(CircleShape).clickable { dlg = "account" }) { Avatar(me.name, me.photo, 40.dp) }
                Box(Modifier.weight(1f))
                Box {
                    Button(
                        onClick = { addMenu = true }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Orange, contentColor = androidx.compose.ui.graphics.Color.White),
                    ) { Icon(Icons.Default.Add, null, Modifier.size(18.dp)); Text(" Add", fontWeight = FontWeight.ExtraBold) }
                    DropdownMenu(expanded = addMenu, onDismissRequest = { addMenu = false }) {
                        DropdownMenuItem(text = { Text("Add a chat") }, onClick = { addMenu = false; dlg = "chat" })
                        DropdownMenuItem(text = { Text("Add a group") }, onClick = { addMenu = false; dlg = "group" })
                    }
                }
                OutlinedButton(onClick = { dlg = "logout" }, modifier = Modifier.padding(start = 8.dp), contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 12.dp)) {
                    Text("Log out", color = Cocoa, fontWeight = FontWeight.Bold)
                }
            }
            Row(Modifier.padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("Chats", "Status").forEachIndexed { i, t ->
                    TextButton(
                        onClick = { tab = i },
                        colors = ButtonDefaults.textButtonColors(containerColor = if (tab == i) Yellow.copy(alpha = 0.35f) else androidx.compose.ui.graphics.Color.Transparent, contentColor = if (tab == i) Cocoa else Muted),
                    ) { Text(t, fontWeight = FontWeight.Bold) }
                }
            }
            if (tab == 0) {
                OutlinedTextField(
                    query, { query = it }, Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp), singleLine = true,
                    placeholder = { Text("Search chats") }, leadingIcon = { Icon(Icons.Default.Search, null) }, shape = RoundedCornerShape(24.dp),
                )
            }
            Box(Modifier.weight(1f)) {
                if (tab == 0) {
                    val q = query.trim().lowercase()
                    val rows = allEntries.filter { !it.hidden && infos[it.id] != null }.map { it to infos.getValue(it.id) }
                        .filter { (e, i) -> q.isEmpty() || i.title.lowercase().contains(q) || (e.last ?: "").lowercase().contains(q) }
                        .sortedWith(compareBy<Pair<ChatEntry, ChatInfo>> { if (it.second.type == "self") 0 else 1 }.thenByDescending { it.first.lastAt })
                    if (rows.isEmpty()) Text(if (q.isEmpty()) "Tap Add to start a chat with a Daily Talk number." else "No chats match your search.", color = Muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(24.dp))
                    LazyColumn(Modifier.fillMaxSize()) {
                        items(rows, key = { it.first.id }) { (e, i) ->
                            ChatRow(e, i, me, selected = openChat == e.id, onOpen = { settings = false; openChat = e.id }, onGone = { if (openChat == e.id) close() })
                        }
                    }
                } else {
                    StatusTab(me, contacts)
                }
            }
            if (!wide) {
                Row(Modifier.fillMaxWidth().navigationBarsPadding(), horizontalArrangement = Arrangement.SpaceAround) {
                    TextButton(onClick = { tab = 0 }) { Text("Chats", color = if (tab == 0) Cocoa else Muted, fontWeight = FontWeight.Bold) }
                    TextButton(onClick = { tab = 1 }) { Text("Status", color = if (tab == 1) Cocoa else Muted, fontWeight = FontWeight.Bold) }
                    TextButton(onClick = { settings = true; openChat = null }) { Text("Settings", color = Muted, fontWeight = FontWeight.Bold) }
                }
            }
        }
    }

    val detail: @Composable () -> Unit = {
        val id = openChat
        when {
            settings -> SettingsScreen(me, user, showBack = !wide, onBack = { close() }, onLogout = { dlg = "logout" })
            id != null -> ChatScreen(id, me, contacts, showBack = !wide, onBack = { close() })
            else -> Column(Modifier.fillMaxSize().background(Cream).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                Image(painterResource(R.drawable.logo_icon), contentDescription = null, modifier = Modifier.size(120.dp))
                Text("Welcome to Daily Talk", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
                Text("Chat, share and stay in touch with your friends, family and colleagues.", color = Muted, textAlign = TextAlign.Center)
                Row(Modifier.padding(top = 16.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(onClick = { dlg = "chat" }) { Text("Add a number", color = Cocoa) }
                    Button(onClick = { dlg = "chat" }, colors = ButtonDefaults.buttonColors(containerColor = Yellow, contentColor = Cocoa)) { Text("Start a chat", fontWeight = FontWeight.ExtraBold) }
                }
                TextButton(onClick = { settings = true }) { Text("Settings", color = Orange) }
            }
        }
    }

    if (wide) {
        Row(Modifier.fillMaxSize()) {
            Box(Modifier.width(380.dp).fillMaxHeight()) { list() }
            Box(Modifier.weight(1f).fillMaxHeight()) { detail() }
        }
    } else {
        if (openChat != null || settings) detail() else list()
    }

    when (dlg) {
        "chat" -> AddChatDialog(me, onClose = { dlg = "" }, onOpen = { tab = 0; settings = false; openChat = it })
        "group" -> AddGroupDialog(me, onClose = { dlg = "" }, onOpen = { tab = 0; settings = false; openChat = it })
        "account" -> AccountDialog(me, onClose = { dlg = "" }, onSettings = { dlg = ""; openChat = null; settings = true }, onLogout = { dlg = "logout" })
        "logout" -> Dlg("Log out?", onClose = { dlg = "" }, confirmLabel = "Log out", danger = true, onConfirm = { dlg = ""; FirebaseAuth.getInstance().signOut() }) {
            Text("You can sign in again any time with your email.")
        }
    }
}

@Composable
fun ChatRow(e: ChatEntry, i: ChatInfo, me: Profile, selected: Boolean, onOpen: () -> Unit, onGone: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().background(if (selected) Yellow.copy(alpha = 0.2f) else androidx.compose.ui.graphics.Color.Transparent)
            .clickable { onOpen() }.padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Avatar(i.title, i.photo)
        Column(Modifier.weight(1f)) {
            Text((if (i.type == "self") "\uD83D\uDCCC " else "") + i.title, fontWeight = FontWeight.ExtraBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            val last = Labels.lastLabel(e.lastKind, e.last).ifBlank { if (i.type == "self") "Save ideas and notes" else "No messages yet" }
            Text(last, color = Muted, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Column(horizontalAlignment = Alignment.End) {
            if (e.lastAt > 0) Text(listTime(e.lastAt), color = Muted, fontSize = 12.sp)
            if (e.unread > 0) {
                Box(Modifier.clip(CircleShape).background(Orange).padding(horizontal = 7.dp, vertical = 2.dp)) {
                    Text(if (e.unread > 99) "99+" else e.unread.toString(), color = androidx.compose.ui.graphics.Color.White, fontSize = 12.sp, fontWeight = FontWeight.ExtraBold)
                }
            }
        }
        ChatMenu(i, me, onGone)
    }
}

fun listTime(ms: Long): String {
    val now = java.util.Calendar.getInstance()
    val then = java.util.Calendar.getInstance().apply { timeInMillis = ms }
    val sameDay = now.get(java.util.Calendar.YEAR) == then.get(java.util.Calendar.YEAR) && now.get(java.util.Calendar.DAY_OF_YEAR) == then.get(java.util.Calendar.DAY_OF_YEAR)
    return if (sameDay) DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(ms)) else DateFormat.getDateInstance(DateFormat.SHORT).format(Date(ms))
}

@Composable
fun ChatMenu(info: ChatInfo, me: Profile, onGone: () -> Unit) {
    if (info.type == "self") return
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var open by remember { mutableStateOf(false) }
    var dlg by remember { mutableStateOf("") }
    val direct = info.type == "direct"
    val blockedByMe = info.blockedBy.contains(me.uid)
    fun toast(m: String) = Toast.makeText(ctx, m, Toast.LENGTH_SHORT).show()
    Box {
        IconButton(onClick = { open = true }) { Icon(Icons.Default.MoreVert, contentDescription = "More options") }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            if (direct) {
                DropdownMenuItem(text = { Text("Voice call") }, onClick = { open = false; toast("Calls are available on the website. The Android app has no calls yet.") })
                DropdownMenuItem(text = { Text("Video call") }, onClick = { open = false; toast("Calls are available on the website. The Android app has no calls yet.") })
                if (info.otherUid != null) DropdownMenuItem(text = { Text(if (blockedByMe) "Unblock contact" else "Block contact", color = if (blockedByMe) Cocoa else Danger) }, onClick = { open = false; dlg = "block" })
                DropdownMenuItem(text = { Text("Rename contact") }, onClick = { open = false; dlg = "rename" })
                DropdownMenuItem(text = { Text("Manage saved number") }, onClick = { open = false; dlg = "manage" })
                if (info.saved) DropdownMenuItem(text = { Text("Delete saved number", color = Danger) }, onClick = { open = false; dlg = "delnum" })
            }
            DropdownMenuItem(text = { Text("Delete conversation", color = Danger) }, onClick = { open = false; dlg = "delchat" })
            if (!direct) {
                DropdownMenuItem(text = { Text("Group details") }, onClick = { open = false; dlg = "group" })
                DropdownMenuItem(text = { Text("Leave group", color = Danger) }, onClick = { open = false; dlg = "leave" })
            }
        }
    }
    when (dlg) {
        "rename", "manage" -> if (info.otherNumber != null) {
            var name by remember { mutableStateOf(if (info.saved) info.title else "") }
            Dlg(if (dlg == "manage") "Saved number" else "Rename contact", onClose = { dlg = "" }, confirmLabel = "Save", onConfirm = {
                if (name.isNotBlank()) scope.launch {
                    try { Repo.saveContact(me.uid, info.otherNumber, name); toast("Saved"); dlg = "" } catch (e: Exception) { toast("Could not save. Try again.") }
                }
            }) {
                if (dlg == "manage") Text(Numbers.format(info.otherNumber), fontWeight = FontWeight.ExtraBold, fontSize = 20.sp, modifier = Modifier.padding(bottom = 8.dp))
                OutlinedTextField(name, { name = it.take(40) }, label = { Text("Name") }, singleLine = true)
            }
        }
        "block" -> if (info.otherUid != null) Dlg(if (blockedByMe) "Unblock this contact?" else "Block this contact?", onClose = { dlg = "" },
            confirmLabel = if (blockedByMe) "Unblock" else "Block", danger = !blockedByMe, onConfirm = {
                dlg = ""
                scope.launch {
                    try {
                        if (blockedByMe) Repo.unblockContact(info.id, me.uid, info.otherUid) else Repo.blockContact(info.id, me.uid, info.otherUid)
                        toast(if (blockedByMe) "Contact unblocked" else "Contact blocked")
                    } catch (e: Exception) { toast("Could not do that. Try again.") }
                }
            }) {
            Text(if (blockedByMe) "You will both be able to send messages and call again, and they can see your statuses again."
            else "Nobody can send new messages or start calls in this chat while it is blocked, and they will not see your statuses. Old messages stay. You can unblock any time from this menu.")
        }
        "delnum" -> if (info.otherNumber != null) Dlg("Delete saved number?", onClose = { dlg = "" }, confirmLabel = "Delete", danger = true, onConfirm = {
            dlg = ""; scope.launch { try { Repo.deleteContact(me.uid, info.otherNumber); toast("Saved number deleted") } catch (e: Exception) { toast("Could not delete. Try again.") } }
        }) { Text("The saved name will be removed. The chat stays, and the number shows instead of the name.") }
        "delchat" -> Dlg("Delete conversation?", onClose = { dlg = "" }, confirmLabel = "Delete", danger = true, onConfirm = {
            dlg = ""; scope.launch { try { Repo.hideConversation(me.uid, info.id); onGone() } catch (e: Exception) { toast("Could not delete. Try again.") } }
        }) { Text("This hides the conversation for you only. The other person keeps it and your contact is not deleted. It comes back if a new message arrives.") }
        "leave" -> Dlg("Leave this group?", onClose = { dlg = "" }, confirmLabel = "Leave", danger = true, onConfirm = {
            dlg = ""; scope.launch { try { Repo.leaveGroup(info.id, me.uid); onGone() } catch (e: Exception) { toast("Could not leave. Try again.") } }
        }) { Text("You will stop getting messages from this group. An admin can add you back.") }
        "group" -> GroupDetails(info, me, onClose = { dlg = "" })
    }
}

@Composable
fun GroupDetails(info: ChatInfo, me: Profile, onClose: () -> Unit) {
    val scope = rememberCoroutineScope()
    var title by remember { mutableStateOf(info.title) }
    var nums by remember { mutableStateOf("") }
    var err by remember { mutableStateOf("") }
    var members by remember { mutableStateOf<List<Profile?>>(emptyList()) }
    val admins by remember(info.id) { Repo.meta(info.id) }.collectAsState(initial = null)
    LaunchedEffect(info.memberIds) { members = info.memberIds.map { try { Repo.getProfile(it) } catch (e: Exception) { null } } }
    Dlg("Group details", onClose = onClose) {
        Column(Modifier.verticalScroll(rememberScrollState())) {
            if (info.isAdmin) {
                OutlinedTextField(title, { title = it.take(60) }, label = { Text("Group name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                TextButton(onClick = {
                    if (title.isBlank()) err = "The group needs a name." else scope.launch {
                        try { Repo.renameGroup(info.id, title); err = "" } catch (e: Exception) { err = "Only admins can rename the group." }
                    }
                }) { Text("Save name", color = Orange) }
            } else Text(info.title, fontWeight = FontWeight.ExtraBold)
            Text("${info.memberIds.size} members", color = Muted, modifier = Modifier.padding(vertical = 6.dp))
            members.forEachIndexed { idx, m ->
                val uid = info.memberIds.getOrNull(idx)
                val isAdmin = uid != null && admins?.admins?.contains(uid) == true
                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(if (m == null) "…" else if (m.uid == me.uid) "You (${Numbers.format(m.number)})" else Numbers.format(m.number))
                    if (isAdmin) Text("Admin", color = Orange, fontWeight = FontWeight.Bold)
                }
            }
            if (info.isAdmin) {
                OutlinedTextField(nums, { nums = it }, label = { Text("Add members (numbers)") }, modifier = Modifier.fillMaxWidth(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                TextButton(onClick = {
                    val list = nums.split(Regex("[\\s,;]+")).filter { it.isNotBlank() }
                    if (list.isEmpty()) err = "Type one or more numbers." else scope.launch {
                        try { Repo.addMembers(info.id, list); nums = ""; err = "" } catch (e: Exception) {
                            err = if ((e.message ?: "").contains("ermission", true)) "Only admins can add members." else e.message ?: "Could not add."
                        }
                    }
                }) { Text("Add", color = Orange) }
            }
            if (err.isNotEmpty()) Text(err, color = Danger)
        }
    }
}

@Composable
fun AddChatDialog(me: Profile, onClose: () -> Unit, onOpen: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var num by remember { mutableStateOf("") }
    var err by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    Dlg("Add a chat", onClose = onClose, confirmLabel = if (busy) "Please wait…" else "Start chat", onConfirm = {
        if (!busy) {
            err = ""; busy = true
            scope.launch {
                try { val id = Repo.openDirect(me, num); onClose(); onOpen(id) } catch (e: Exception) { err = e.message ?: "Something went wrong." }
                busy = false
            }
        }
    }) {
        Text("Type the person's 10-digit Daily Talk number. It is not a phone number.", color = Muted, fontSize = 13.sp)
        OutlinedTextField(num, { num = it }, label = { Text("Daily Talk number") }, singleLine = true, placeholder = { Text("12345 67890") },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
        if (err.isNotEmpty()) Text(err, color = Danger, modifier = Modifier.padding(top = 6.dp))
    }
}

@Composable
fun AddGroupDialog(me: Profile, onClose: () -> Unit, onOpen: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var title by remember { mutableStateOf("") }
    var nums by remember { mutableStateOf("") }
    var err by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    Dlg("Add a group", onClose = onClose, confirmLabel = if (busy) "Please wait…" else "Create group", onConfirm = {
        val list = nums.split(Regex("[\\s,;]+")).filter { it.isNotBlank() }
        if (title.isBlank()) err = "Give the group a name."
        else if (list.isEmpty()) err = "Add at least one number."
        else if (!busy) {
            err = ""; busy = true
            scope.launch {
                try { val id = Repo.createGroup(me, title, list); onClose(); onOpen(id) } catch (e: Exception) { err = e.message ?: "Something went wrong." }
                busy = false
            }
        }
    }) {
        OutlinedTextField(title, { title = it.take(60) }, label = { Text("Group name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(nums, { nums = it }, label = { Text("Numbers (commas or spaces)") }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
        Text("You will be the group admin. Only admins can rename the group or add people.", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp))
        if (err.isNotEmpty()) Text(err, color = Danger, modifier = Modifier.padding(top = 6.dp))
    }
}

@Composable
fun AccountDialog(me: Profile, onClose: () -> Unit, onSettings: () -> Unit, onLogout: () -> Unit) {
    val ctx = LocalContext.current
    Dlg("Your account", onClose = onClose) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Avatar(me.name, me.photo, 60.dp)
            Column { Text(me.name, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp); Text(me.email ?: "", color = Muted, fontSize = 13.sp) }
        }
        Row(Modifier.fillMaxWidth().padding(top = 12.dp).clip(RoundedCornerShape(14.dp)).background(androidx.compose.ui.graphics.Color(0xFFFFF1CC)).padding(12.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Text(Numbers.format(me.number), fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
            Button(onClick = {
                val cm = ctx.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                cm.setPrimaryClip(android.content.ClipData.newPlainText("Daily Talk number", me.number))
                Toast.makeText(ctx, "Number copied", Toast.LENGTH_SHORT).show()
            }, colors = ButtonDefaults.buttonColors(containerColor = Yellow, contentColor = Cocoa)) { Text("Copy", fontWeight = FontWeight.ExtraBold) }
        }
        Text("Write this number down. People use it to start a chat with you. It is set once and can never be changed.", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp))
        Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            OutlinedButton(onClick = onSettings) { Text("Settings", color = Cocoa) }
            Button(onClick = onLogout, colors = ButtonDefaults.buttonColors(containerColor = Danger, contentColor = androidx.compose.ui.graphics.Color.White)) { Text("Log out") }
        }
    }
}

@Composable
fun SettingsScreen(me: Profile, user: FirebaseUser, showBack: Boolean, onBack: () -> Unit, onLogout: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var delAsk by remember { mutableStateOf(false) }
    fun toast(m: String) = Toast.makeText(ctx, m, Toast.LENGTH_LONG).show()
    Column(Modifier.fillMaxSize().background(Cream).statusBarsPadding().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            if (showBack) BackCircle(onBack)
            Text("Settings", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
        }
        SettingsCard("Account") {
            Text(me.name, fontWeight = FontWeight.Bold); Text(me.email ?: "", color = Muted)
            Text(Numbers.format(me.number), fontWeight = FontWeight.ExtraBold, fontSize = 22.sp, modifier = Modifier.padding(top = 8.dp))
            Text("Write this number down. It is set once and can never be changed.", color = Muted, fontSize = 13.sp)
            TextButton(onClick = {
                val cm = ctx.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                cm.setPrimaryClip(android.content.ClipData.newPlainText("Daily Talk number", me.number)); toast("Number copied")
            }) { Text("Copy number", color = Orange) }
            TextButton(onClick = { delAsk = true }) { Text("Delete my account", color = Danger) }
        }
        SettingsCard("Notifications") {
            Text("Alerts appear while Daily Talk is running. Real push notifications need a server and are not included.")
        }
        SettingsCard("Privacy") {
            Text("Chats are stored in the app's database and are not end-to-end encrypted. Only people in a chat can read it. To block someone, open the three-dot menu on their chat and choose Block contact.")
        }
        SettingsCard("Storage & data") {
            Text("Photos, videos and voice messages go to a public file host (catbox.moe). Their links are public and cannot be deleted.")
            TextButton(onClick = { Prefs.of(ctx).edit().remove("media_ok").apply(); toast("You will see the media warning again next time.") }) { Text("Show the media warning again", color = Orange) }
        }
        SettingsCard("Help & support") {
            Text("Start a chat by typing someone's Daily Talk number (Add, then Add a chat). Calls are available on the website only.")
        }
        Button(onClick = onLogout, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Danger, contentColor = androidx.compose.ui.graphics.Color.White)) { Text("Log out") }
        Box(Modifier.navigationBarsPadding())
    }
    if (delAsk) Dlg("Delete your account?", onClose = { delAsk = false }, confirmLabel = "Delete account", danger = true, onConfirm = {
        delAsk = false
        scope.launch {
            try { Repo.deleteAccount(me, user) } catch (e: Exception) {
                toast(if ((e.message ?: "").contains("recent", true)) "For safety, log out, sign in again, then delete your account." else "Could not delete the account. Try again.")
            }
        }
    }) { Text("This removes your profile, your number, your contacts and your chat list. Messages you sent stay in other people's chats. This cannot be undone.") }
}

@Composable
fun SettingsCard(title: String, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(androidx.compose.ui.graphics.Color.White).padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(title, fontWeight = FontWeight.ExtraBold, fontSize = 17.sp)
        content()
    }
}

@Composable
fun BackCircle(onBack: () -> Unit) {
    Box(Modifier.size(40.dp).clip(CircleShape).background(androidx.compose.ui.graphics.Color.Black).clickable { onBack() }, contentAlignment = Alignment.Center) {
        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = androidx.compose.ui.graphics.Color.White)
    }
}

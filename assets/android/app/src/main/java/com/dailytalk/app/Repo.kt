package com.dailytalk.app

import com.google.firebase.auth.FirebaseUser
import com.google.firebase.database.DataSnapshot
import com.google.firebase.database.DatabaseError
import com.google.firebase.database.DatabaseReference
import com.google.firebase.database.FirebaseDatabase
import com.google.firebase.database.Query
import com.google.firebase.database.ServerValue
import com.google.firebase.database.ValueEventListener
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull
import java.util.concurrent.ConcurrentHashMap

object Repo {
    private val root: DatabaseReference get() = FirebaseDatabase.getInstance().reference
    private val DAY = 24L * 60L * 60L * 1000L

    fun selfChatId(uid: String) = "self_$uid"
    fun directChatId(a: String, b: String) = listOf(a, b).sorted().joinToString("_")

    fun <T> observe(q: Query, map: (DataSnapshot) -> T): Flow<T> = callbackFlow {
        val l = object : ValueEventListener {
            override fun onDataChange(snapshot: DataSnapshot) { trySend(map(snapshot)) }
            override fun onCancelled(error: DatabaseError) { close() }
        }
        q.addValueEventListener(l)
        awaitClose { q.removeEventListener(l) }
    }

    private fun str(s: DataSnapshot, k: String): String? = s.child(k).getValue(String::class.java)
    private fun lng(s: DataSnapshot, k: String): Long = s.child(k).getValue(Long::class.java) ?: 0L

    /* ---------- accounts and numbers ---------- */

    /** phoneIndex is create-only, so a taken number is refused and we try another. */
    suspend fun registerNumber(uid: String): String {
        repeat(12) {
            val n = Numbers.generate()
            try {
                root.child("phoneIndex").child(n).setValue(uid).await()
                return n
            } catch (e: Exception) {
                // taken - try another
            }
        }
        throw IllegalStateException("Could not create your Daily Talk number. Please try again.")
    }

    private fun profileOf(uid: String, s: DataSnapshot) =
        Profile(uid, str(s, "name") ?: "Me", str(s, "number") ?: "", str(s, "email"), str(s, "photo"))

    suspend fun ensureProfile(user: FirebaseUser): Profile {
        val snap = root.child("users").child(user.uid).get().await()
        if (snap.exists()) return profileOf(user.uid, snap)
        val number = registerNumber(user.uid)
        val name = user.displayName?.takeIf { it.isNotBlank() } ?: user.email?.substringBefore("@") ?: "Me"
        val data = hashMapOf<String, Any?>("name" to name, "number" to number, "createdAt" to System.currentTimeMillis())
        user.email?.let { data["email"] = it }
        user.photoUrl?.let { data["photo"] = it.toString() }
        root.child("users").child(user.uid).setValue(data).await()
        ensureSelfChat(user.uid)
        return Profile(user.uid, name, number, user.email, user.photoUrl?.toString())
    }

    suspend fun ensureSelfChat(uid: String) {
        val id = selfChatId(uid)
        val mine = root.child("userChats/$uid/$id").get().await()
        if (mine.exists()) return
        try {
            root.updateChildren(hashMapOf<String, Any?>("chats/$id/type" to "self", "chats/$id/members" to hashMapOf(uid to true))).await()
        } catch (e: Exception) { /* already there */ }
        root.child("userChats/$uid/$id").setValue(hashMapOf<String, Any?>("lastAt" to 0L, "unread" to 0L)).await()
    }

    suspend fun deleteAccount(me: Profile, user: FirebaseUser) {
        val uid = me.uid
        val idx = root.child("statusIndex/$uid").get().await()
        val ups = HashMap<String, Any?>()
        idx.children.forEach { c -> c.key?.let { ups["statuses/$uid/$it"] = null } }
        if (ups.isNotEmpty()) root.updateChildren(ups).await()
        root.child("statusIndex/$uid").removeValue().await()
        root.child("contacts/$uid").removeValue().await()
        root.child("userChats/$uid").removeValue().await()
        root.child("friends/$uid").removeValue().await()
        root.child("phoneIndex/${me.number}").removeValue().await()
        root.child("users/$uid").removeValue().await()
        user.delete().await() // may ask the user to sign in again first
    }

    /* ---------- lookups ---------- */

    private val profiles = ConcurrentHashMap<String, Profile>()

    suspend fun getProfile(uid: String): Profile? {
        profiles[uid]?.let { return it }
        val s = root.child("users/$uid").get().await()
        if (!s.exists()) return null
        return profileOf(uid, s).also { profiles[uid] = it }
    }

    suspend fun findByNumber(raw: String): Profile? {
        val n = Numbers.normalize(raw)
        if (!Numbers.isValid(n)) throw IllegalArgumentException("A Daily Talk number has 10 digits.")
        val s = root.child("phoneIndex/$n").get().await()
        val uid = s.getValue(String::class.java) ?: return null
        return getProfile(uid)
    }

    private fun metaOf(s: DataSnapshot) = ChatMeta(
        str(s, "type") ?: "direct",
        s.child("members").children.mapNotNull { it.key },
        s.child("admins").children.mapNotNull { it.key },
        str(s, "title"),
        s.child("blockedBy").children.mapNotNull { it.key },
    )

    suspend fun getMeta(chatId: String): ChatMeta? = try {
        val s = root.child("chats/$chatId").get().await()
        if (s.exists()) metaOf(s) else null
    } catch (e: Exception) { null }

    suspend fun resolveInfo(chatId: String, meta: ChatMeta?, me: Profile, contacts: Map<String, String>): ChatInfo {
        val members = meta?.members ?: emptyList()
        if (chatId == selfChatId(me.uid) || meta?.type == "self") {
            return ChatInfo(chatId, "self", Labels.selfTitle(me.number), me.photo, null, null, false, listOf(me.uid), false)
        }
        if (meta?.type == "group" || (meta == null && chatId.startsWith("g_"))) {
            return ChatInfo(chatId, "group", meta?.title ?: "Group", null, null, null, false, members, meta?.admins?.contains(me.uid) == true)
        }
        val otherUid = members.firstOrNull { it != me.uid } ?: chatId.split("_").firstOrNull { it != me.uid }
        val other = if (otherUid != null) try { getProfile(otherUid) } catch (e: Exception) { null } else null
        val number = other?.number
        val saved = number != null && !contacts[number].isNullOrBlank()
        return ChatInfo(chatId, "direct", Labels.contactTitle(if (number != null) contacts[number] else null, number), other?.photo, otherUid, number, saved, members, false, meta?.blockedBy ?: emptyList())
    }

    /* ---------- observing ---------- */

    fun chatEntries(uid: String): Flow<List<ChatEntry>> = observe(root.child("userChats/$uid")) { s ->
        s.children.mapNotNull { c ->
            val id = c.key ?: return@mapNotNull null
            ChatEntry(id, str(c, "last"), lng(c, "lastAt"), str(c, "lastKind"), lng(c, "unread"), c.child("hidden").getValue(Boolean::class.java) == true)
        }
    }

    fun contacts(uid: String): Flow<Map<String, String>> = observe(root.child("contacts/$uid")) { s ->
        s.children.mapNotNull { c -> val k = c.key; val n = str(c, "name"); if (k != null && n != null) k to n else null }.toMap()
    }

    fun meta(chatId: String): Flow<ChatMeta?> = observe(root.child("chats/$chatId")) { s -> if (s.exists()) metaOf(s) else null }

    fun reads(chatId: String): Flow<Map<String, Long>> = observe(root.child("chats/$chatId/reads")) { s ->
        s.children.mapNotNull { c -> val k = c.key; val v = c.getValue(Long::class.java); if (k != null && v != null) k to v else null }.toMap()
    }

    fun messages(chatId: String, limit: Int): Flow<List<Msg>> =
        observe(root.child("chats/$chatId/messages").orderByChild("at").limitToLast(limit)) { s ->
            s.children.mapNotNull { c ->
                val id = c.key ?: return@mapNotNull null
                Msg(id, str(c, "from") ?: "", str(c, "kind") ?: "text", str(c, "text"), str(c, "url"), lng(c, "at"))
            }.sortedBy { it.at }
        }

    /* ---------- chats ---------- */

    private suspend fun linkChat(chatId: String, uids: List<String>) {
        val ups = HashMap<String, Any?>()
        uids.forEach { ups["userChats/$it/$chatId"] = hashMapOf<String, Any?>("lastAt" to System.currentTimeMillis(), "unread" to 0L, "hidden" to false) }
        root.updateChildren(ups).await()
    }

    suspend fun openDirect(me: Profile, rawNumber: String): String {
        val n = Numbers.normalize(rawNumber)
        if (n == me.number) return selfChatId(me.uid)
        val other = findByNumber(n) ?: throw IllegalArgumentException("No Daily Talk account has that number. Check the digits and try again.")
        val id = directChatId(me.uid, other.uid)
        val mine = root.child("userChats/${me.uid}/$id").get().await()
        if (mine.exists()) {
            if (mine.child("hidden").getValue(Boolean::class.java) == true) root.child("userChats/${me.uid}/$id/hidden").setValue(false).await()
            return id
        }
        try {
            root.updateChildren(hashMapOf<String, Any?>("chats/$id/type" to "direct", "chats/$id/members" to hashMapOf(me.uid to true, other.uid to true))).await()
        } catch (e: Exception) { /* the other person may have started it */ }
        root.updateChildren(hashMapOf<String, Any?>("friends/${me.uid}/${other.uid}" to true, "friends/${other.uid}/${me.uid}" to true)).await()
        linkChat(id, listOf(me.uid, other.uid))
        return id
    }

    suspend fun createGroup(me: Profile, title: String, rawNumbers: List<String>): String {
        val uids = linkedSetOf(me.uid)
        for (r in rawNumbers) {
            val p = findByNumber(r) ?: throw IllegalArgumentException("No account has the number ${Numbers.normalize(r)}.")
            uids.add(p.uid)
        }
        val id = "g_" + root.child("chats").push().key
        val members = HashMap<String, Any?>()
        uids.forEach { members[it] = true }
        root.updateChildren(hashMapOf<String, Any?>(
            "chats/$id/type" to "group", "chats/$id/title" to title.trim(),
            "chats/$id/admins/${me.uid}" to true, "chats/$id/members" to members,
        )).await()
        linkChat(id, uids.toList())
        return id
    }

    suspend fun addMembers(chatId: String, rawNumbers: List<String>) {
        val uids = ArrayList<String>()
        for (r in rawNumbers) {
            val p = findByNumber(r) ?: throw IllegalArgumentException("No account has the number ${Numbers.normalize(r)}.")
            uids.add(p.uid)
        }
        val ups = HashMap<String, Any?>()
        uids.forEach { ups["chats/$chatId/members/$it"] = true }
        root.updateChildren(ups).await()
        linkChat(chatId, uids)
    }

    suspend fun renameGroup(chatId: String, title: String) { root.child("chats/$chatId/title").setValue(title.trim()).await() }

    suspend fun leaveGroup(chatId: String, uid: String) {
        root.child("chats/$chatId/members/$uid").removeValue().await()
        root.child("userChats/$uid/$chatId").removeValue().await()
    }

    /** "Delete conversation" only hides it for me. It never deletes the contact. */
    suspend fun hideConversation(uid: String, chatId: String) {
        root.child("userChats/$uid/$chatId").updateChildren(hashMapOf<String, Any?>("hidden" to true, "unread" to 0L)).await()
    }

    /** Blocking stops new messages and calls in this chat and hides my statuses from that person. */
    suspend fun blockContact(chatId: String, me: String, other: String) {
        root.updateChildren(hashMapOf<String, Any?>("chats/$chatId/blockedBy/$me" to true, "friends/$me/$other" to null)).await()
    }

    suspend fun unblockContact(chatId: String, me: String, other: String) {
        root.updateChildren(hashMapOf<String, Any?>("chats/$chatId/blockedBy/$me" to null, "friends/$me/$other" to true)).await()
    }

    suspend fun saveContact(uid: String, number: String, name: String) {
        root.child("contacts/$uid/$number").setValue(hashMapOf<String, Any?>("name" to name.trim())).await()
    }

    suspend fun deleteContact(uid: String, number: String) { root.child("contacts/$uid/$number").removeValue().await() }

    /* ---------- messages ---------- */

    fun newMessageId(chatId: String): String = root.child("chats/$chatId/messages").push().key ?: System.nanoTime().toString()

    /** kind is text, gif, image, video or audio. For text, value is the text; otherwise it is the link. */
    suspend fun sendMessage(chatId: String, memberIds: List<String>, me: String, msgId: String, kind: String, value: String) {
        val exists = root.child("chats/$chatId/messages/$msgId").get().await()
        if (exists.exists()) return // an earlier attempt went through
        val at = System.currentTimeMillis()
        val body = hashMapOf<String, Any?>("from" to me, "kind" to kind, "at" to at)
        if (kind == "text") body["text"] = value else body["url"] = value
        val ups = HashMap<String, Any?>()
        ups["chats/$chatId/messages/$msgId"] = body
        for (m in memberIds) {
            val b = "userChats/$m/$chatId"
            ups["$b/last"] = if (kind == "text") value.take(100) else ""
            ups["$b/lastAt"] = at
            ups["$b/lastKind"] = kind
            ups["$b/hidden"] = false
            if (m != me) ups["$b/unread"] = ServerValue.increment(1)
        }
        withTimeoutOrNull(15000) { root.updateChildren(ups).await() } ?: throw IllegalStateException("timeout")
    }

    suspend fun markRead(chatId: String, me: String) {
        try {
            root.child("chats/$chatId/reads/$me").setValue(System.currentTimeMillis()).await()
            root.child("userChats/$me/$chatId/unread").setValue(0L).await()
        } catch (e: Exception) { /* offline: not important */ }
    }

    /* ---------- statuses ---------- */

    suspend fun postStatus(uid: String, kind: String, text: String?, bg: String?, items: List<StatusItem>) {
        val id = root.child("statuses/$uid").push().key ?: return
        val now = System.currentTimeMillis()
        val expires = now + DAY - 60000L
        val body = hashMapOf<String, Any?>("kind" to kind, "createdAt" to now, "expiresAt" to expires)
        if (kind == "text") { body["text"] = text; body["bg"] = bg }
        else {
            val map = HashMap<String, Any?>()
            items.take(10).forEachIndexed { i, it ->
                val m = hashMapOf<String, Any?>("kind" to it.kind, "url" to it.url)
                if (!it.caption.isNullOrBlank()) m["caption"] = it.caption
                map[i.toString()] = m
            }
            body["items"] = map
        }
        root.child("statuses/$uid/$id").setValue(body).await()
        root.child("statusIndex/$uid/$id").setValue(expires).await()
    }

    suspend fun deleteStatus(uid: String, id: String) {
        root.child("statuses/$uid/$id").removeValue().await()
        root.child("statusIndex/$uid/$id").removeValue().await()
    }

    suspend fun friendUids(me: String): List<String> {
        val s = root.child("friends/$me").get().await()
        return s.children.filter { it.getValue(Boolean::class.java) == true }.mapNotNull { it.key }
    }

    /** Reads one person's live statuses and tidies up expired ones. */
    suspend fun loadStatuses(owner: String): List<Status> {
        val idx = try { root.child("statusIndex/$owner").get().await() } catch (e: Exception) { return emptyList() }
        val now = System.currentTimeMillis()
        val out = ArrayList<Status>()
        for (c in idx.children) {
            val id = c.key ?: continue
            val exp = c.getValue(Long::class.java) ?: 0L
            if (exp <= now) {
                try {
                    root.child("statuses/$owner/$id").removeValue().await()
                    root.child("statusIndex/$owner/$id").removeValue().await()
                } catch (e: Exception) { /* not allowed - fine */ }
                continue
            }
            try {
                val s = root.child("statuses/$owner/$id").get().await()
                if (!s.exists()) continue
                val items = s.child("items").children.mapNotNull { i ->
                    val u = str(i, "url") ?: return@mapNotNull null
                    StatusItem(str(i, "kind") ?: "image", u, str(i, "caption"))
                }
                out.add(Status(id, owner, str(s, "kind") ?: "text", str(s, "text"), str(s, "bg"), items, lng(s, "createdAt"), lng(s, "expiresAt")))
            } catch (e: Exception) { /* expired or not allowed */ }
        }
        return out.sortedBy { it.createdAt }
    }

    suspend fun markViewed(owner: String, id: String, me: String) {
        try { root.child("statusViews/$owner/$id/$me").setValue(true).await() } catch (e: Exception) { /* ignore */ }
    }

    fun viewCount(owner: String, id: String): Flow<Int> = observe(root.child("statusViews/$owner/$id")) { it.childrenCount.toInt() }
}

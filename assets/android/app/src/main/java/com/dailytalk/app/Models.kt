package com.dailytalk.app

data class Profile(val uid: String, val name: String, val number: String, val email: String?, val photo: String?)
data class ChatEntry(val id: String, val last: String?, val lastAt: Long, val lastKind: String?, val unread: Long, val hidden: Boolean)
data class ChatMeta(val type: String, val members: List<String>, val admins: List<String>, val title: String?, val blockedBy: List<String> = emptyList())
data class Msg(val id: String, val from: String, val kind: String, val text: String?, val url: String?, val at: Long)
data class StatusItem(val kind: String, val url: String, val caption: String?)
data class Status(
    val id: String, val uid: String, val kind: String, val text: String?, val bg: String?,
    val items: List<StatusItem>, val createdAt: Long, val expiresAt: Long,
)
data class ChatInfo(
    val id: String, val type: String, val title: String, val photo: String?,
    val otherUid: String?, val otherNumber: String?, val saved: Boolean,
    val memberIds: List<String>, val isAdmin: Boolean, val blockedBy: List<String> = emptyList(),
)
data class Gif(val id: String, val preview: String, val url: String)
data class EmojiItem(val ch: String, val name: String, val tones: List<String>)
data class EmojiCat(val id: String, val label: String, val icon: String, val items: List<EmojiItem>)

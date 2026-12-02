package com.dailytalk.app

import java.security.SecureRandom
import java.util.Random

/** "Daily Talk numbers": random 10-digit ids (first digit 1-9). Not telephone numbers. */
object Numbers {
    private val secure = SecureRandom()

    fun generate(rand: Random = secure): String {
        val sb = StringBuilder()
        sb.append(1 + rand.nextInt(9))
        repeat(9) { sb.append(rand.nextInt(10)) }
        return sb.toString()
    }

    fun isValid(s: String): Boolean = Regex("^[1-9][0-9]{9}$").matches(s)
    fun normalize(s: String): String = s.filter { it.isDigit() }
    fun format(n: String): String = if (n.length == 10) n.substring(0, 5) + " " + n.substring(5) else n
}

object Labels {
    fun selfTitle(number: String) = "My No. " + Numbers.format(number)

    /** A number shows as the name until the user saves a name for it. */
    fun contactTitle(saved: String?, number: String?): String {
        if (!saved.isNullOrBlank()) return saved.trim()
        return if (number != null) Numbers.format(number) else "Unknown"
    }

    fun lastLabel(kind: String?, text: String?): String = when (kind) {
        "image" -> "\uD83D\uDCF7 Photo"
        "video" -> "\uD83C\uDFA5 Video"
        "audio" -> "\uD83C\uDFA4 Voice message"
        "gif" -> "GIF"
        else -> text ?: ""
    }

    fun initials(name: String): String {
        val parts = name.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        if (parts.isEmpty()) return "?"
        val first = parts.first().take(1)
        val last = if (parts.size > 1) parts.last().take(1) else ""
        return (first + last).uppercase()
    }

    fun duration(totalSeconds: Int): String {
        val s = maxOf(0, totalSeconds)
        return (s / 60).toString() + ":" + (s % 60).toString().padStart(2, '0')
    }
}

object MediaRules {
    private val catbox = Regex("^https://files\\.catbox\\.moe/[A-Za-z0-9._/-]+$")
    private val giphy = Regex("^https://media[0-9]*\\.giphy\\.com/.+$")

    fun isCatbox(url: String) = catbox.matches(url)
    fun isGiphy(url: String) = giphy.matches(url)

    fun kindOf(mime: String?): String? = when {
        mime == null -> null
        mime.startsWith("image/") -> "image"
        mime.startsWith("video/") -> "video"
        mime.startsWith("audio/") -> "audio"
        else -> null
    }

    /** Returns an error message, or null when the file can be uploaded. */
    fun validate(mime: String?, size: Long, maxMb: Int): String? {
        if (kindOf(mime) == null) return "Only photos, videos and voice messages can be sent."
        if (size <= 0L) return "That file is empty."
        if (size > maxMb.toLong() * 1024L * 1024L) return "That file is bigger than $maxMb MB."
        return null
    }
}

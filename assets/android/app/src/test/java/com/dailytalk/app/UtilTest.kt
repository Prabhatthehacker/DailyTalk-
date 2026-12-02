package com.dailytalk.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class UtilTest {
    @Test fun generatedNumbersAreValid() {
        repeat(500) { assertTrue(Numbers.isValid(Numbers.generate())) }
    }

    @Test fun generatedNumbersVary() {
        val set = (1..50).map { Numbers.generate() }.toSet()
        assertTrue(set.size > 40)
    }

    @Test fun formatsAndNormalizes() {
        assertEquals("12345 67890", Numbers.format("1234567890"))
        assertEquals("123", Numbers.format("123"))
        assertEquals("1234567890", Numbers.normalize("12345 67890"))
    }

    @Test fun rejectsBadNumbers() {
        listOf("0123456789", "123", "12345678901", "abcdefghij", "").forEach { assertFalse(Numbers.isValid(it)) }
    }

    @Test fun titles() {
        assertEquals("My No. 12345 67890", Labels.selfTitle("1234567890"))
        assertEquals("12345 67890", Labels.contactTitle(null, "1234567890"))
        assertEquals("12345 67890", Labels.contactTitle("  ", "1234567890"))
        assertEquals("Asha", Labels.contactTitle("Asha", "1234567890"))
    }

    @Test fun labels() {
        assertEquals("GIF", Labels.lastLabel("gif", null))
        assertEquals("hi", Labels.lastLabel("text", "hi"))
        assertEquals("AR", Labels.initials("Asha Rao"))
        assertEquals("?", Labels.initials(""))
        assertEquals("1:05", Labels.duration(65))
        assertEquals("0:00", Labels.duration(-3))
    }

    @Test fun mediaHosts() {
        assertTrue(MediaRules.isCatbox("https://files.catbox.moe/abc.jpg"))
        assertFalse(MediaRules.isCatbox("https://evil.com/files.catbox.moe/abc.jpg"))
        assertFalse(MediaRules.isCatbox("http://files.catbox.moe/abc.jpg"))
        assertTrue(MediaRules.isGiphy("https://media2.giphy.com/media/x/200.gif"))
        assertFalse(MediaRules.isGiphy("https://giphy.com/x"))
    }

    @Test fun mediaValidation() {
        assertNull(MediaRules.validate("image/png", 1000, 200))
        assertNotNull(MediaRules.validate("application/zip", 1000, 200))
        assertNotNull(MediaRules.validate("image/png", 0, 200))
        assertNotNull(MediaRules.validate("video/mp4", 201L * 1024 * 1024, 200))
    }
}

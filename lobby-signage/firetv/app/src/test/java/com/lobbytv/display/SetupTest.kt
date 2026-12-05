package com.lobbytv.display

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SetupTest {
    @Test
    fun codes() {
        assertTrue(Setup.isValidCode("246810"))
        assertFalse(Setup.isValidCode("046810"))
        assertFalse(Setup.isValidCode("24681"))
        assertFalse(Setup.isValidCode("2468100"))
        assertFalse(Setup.isValidCode("24681a"))
        assertFalse(Setup.isValidCode(null))
        assertEquals("246 810", Setup.prettyCode("246810"))
    }

    @Test
    fun websiteAddresses() {
        assertEquals("https://lobby-tv.vercel.app", Setup.normalizeServer("lobby-tv.vercel.app"))
        assertEquals("https://lobby-tv.vercel.app", Setup.normalizeServer("  Lobby-TV.Vercel.app/  "))
        assertEquals("https://lobby-tv.vercel.app", Setup.normalizeServer("https://lobby-tv.vercel.app/tv/246810"))
        assertEquals("https://lobby.example.com:8443", Setup.normalizeServer("lobby.example.com:8443"))
        assertEquals("https://lobby.example.com", Setup.normalizeServer("https://lobby.example.com:443/"))
        assertNull(Setup.normalizeServer("http://lobby.example.com"))
        assertNull(Setup.normalizeServer("lobby"))
        assertNull(Setup.normalizeServer(""))
        assertNull(Setup.normalizeServer("not a site!"))
        assertNull(Setup.normalizeServer(null))
        assertEquals("lobby.example.com", Setup.prettyServer("https://lobby.example.com"))
        assertEquals("https://x.app/tv/246810", Setup.displayUrl("https://x.app", "246810"))
    }

    @Test
    fun staysOnTheSite() {
        assertTrue(Setup.isSameSite("https://x.app", "https://x.app/tv/246810"))
        assertTrue(Setup.isSameSite("https://x.app", "https://x.app"))
        assertFalse(Setup.isSameSite("https://x.app", "https://x.app.evil.com/"))
        assertFalse(Setup.isSameSite("https://x.app", "https://youtube.com/"))
        assertFalse(Setup.isSameSite("https://x.app", null))
    }
}

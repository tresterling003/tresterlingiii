package com.lobbytv.display

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PowerTest {
    @Test
    fun onAnswer() {
        val a = Power.readAnswer("""{"found":true,"on":true,"reason":"schedule","until_ms":1765512000000,"server_ms":1765480000000}""", 1765480000000)!!
        assertTrue(a.found)
        assertTrue(a.on)
        assertEquals(0L, a.wakeAt)
    }

    @Test
    fun offAnswerUsesThisDevicesClock() {
        // This device's clock is 2 minutes behind the website's.
        val device = 1765480000000L - 120_000L
        val a = Power.readAnswer("""{"found": true, "on": false, "reason": "schedule", "until_ms": 1765512000000, "server_ms": 1765480000000}""", device)!!
        assertFalse(a.on)
        assertEquals(1765512000000L - 120_000L, a.wakeAt)
    }

    @Test
    fun offUntilTurnedOn() {
        val a = Power.readAnswer("""{"found":true,"on":false,"reason":"override","until_ms":0,"server_ms":5}""", 5)!!
        assertFalse(a.on)
        assertEquals(0L, a.wakeAt)
    }

    @Test
    fun unknownTvOrNonsense() {
        val gone = Power.readAnswer("""{"found":false}""", 0)!!
        assertFalse(gone.found)
        assertTrue(gone.on)
        assertNull(Power.readAnswer("<html>Bad gateway</html>", 0))
        assertNull(Power.readAnswer("""{"found":true}""", 0))
    }
}

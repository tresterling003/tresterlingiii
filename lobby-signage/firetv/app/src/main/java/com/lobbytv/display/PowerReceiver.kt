package com.lobbytv.display

import android.app.admin.DeviceAdminReceiver
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.PowerManager
import android.util.Log
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * Alarms while the TVs are off: the "on" time has come (wake up), or the every-few-minutes
 * check with the website in case someone pressed "Turn all TVs on now".
 */
class PowerReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val app = context.applicationContext
        val prefs = Prefs(app)
        if (!prefs.isSetUp || !prefs.powerOff) return
        if (intent?.action == Power.ACTION_WAKE) {
            // The usual "on" time. The page checks again once it is up, and goes back to sleep if not.
            Power.wake(app)
            return
        }
        val server = prefs.server ?: return
        val code = prefs.code ?: return
        val done = goAsync()
        thread(name = "power-check") {
            val pm = app.getSystemService(Context.POWER_SERVICE) as PowerManager
            val lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "LobbyTV:check")
            try {
                lock.acquire(30_000L)
                val answer = ask("$server/api/power?code=$code")
                when {
                    !prefs.powerOff -> Unit
                    answer == null -> Power.scheduleCheck(app) // no internet: try later (the alarm still wakes it on time)
                    answer.on || !answer.found -> {
                        Power.markOn(app)
                        Power.wake(app)
                    }
                    else -> Power.markOff(app, answer.wakeAt)
                }
            } catch (e: Exception) {
                Log.w("LobbyTV", "Power check failed", e)
                Power.scheduleCheck(app)
            } finally {
                if (lock.isHeld) lock.release()
                done.finish()
            }
        }
    }

    private fun ask(address: String): Power.Answer? = try {
        val conn = URL(address).openConnection() as HttpURLConnection
        conn.connectTimeout = 10_000
        conn.readTimeout = 10_000
        conn.setRequestProperty("Cache-Control", "no-cache")
        val text = if (conn.responseCode == 200) conn.inputStream.bufferedReader().use { it.readText() } else null
        conn.disconnect()
        text?.let { Power.readAnswer(it, System.currentTimeMillis()) }
    } catch (e: Exception) {
        null
    }
}

/** Only for "Turn the TV off right at the off time" (Android's screen lock). Asks for nothing else. */
class LobbyAdmin : DeviceAdminReceiver()

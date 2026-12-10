package com.lobbytv.display

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import android.util.Log

/**
 * TV power hours. The web page decides "on or off" (it knows the times, even with no internet)
 * and tells the app. While off, the app lets the Fire TV sleep, which turns the TV off too over
 * HDMI-CEC, and wakes it again:
 *   - at the "on" time, with an alarm (works with no internet), and
 *   - when someone presses "Turn all TVs on now" on the website: while asleep the app asks
 *     the website every few minutes.
 */
object Power {
    private const val TAG = "LobbyTV"
    const val CHECK_EVERY_MS = 5 * 60_000L

    /** If the page never says "on" again after the wake-up time, give up being off after this long. */
    const val STALE_AFTER_MS = 30 * 60_000L
    const val EXTRA_WAKE = "com.lobbytv.display.WAKE"
    const val ACTION_WAKE = "com.lobbytv.display.POWER_WAKE"
    const val ACTION_CHECK = "com.lobbytv.display.POWER_CHECK"
    private const val REQ_WAKE = 10
    private const val REQ_CHECK = 11

    data class Answer(val found: Boolean, val on: Boolean, val wakeAt: Long)

    /**
     * Reads /api/power's answer: {"found":true,"on":false,"until_ms":..., "server_ms":...}.
     * The wake-up time is moved onto this device's clock (in case it is wrong). Null if unreadable.
     */
    fun readAnswer(text: String, deviceNow: Long): Answer? {
        fun bool(name: String): Boolean? = Regex("\"$name\"\\s*:\\s*(true|false)").find(text)?.groupValues?.get(1)?.toBoolean()
        fun long(name: String): Long? = Regex("\"$name\"\\s*:\\s*(-?\\d+)").find(text)?.groupValues?.get(1)?.toLongOrNull()
        val found = bool("found") ?: return null
        if (!found) return Answer(found = false, on = true, wakeAt = 0L)
        val on = bool("on") ?: return null
        val until = long("until_ms") ?: 0L
        val server = long("server_ms") ?: deviceNow
        val wakeAt = if (on || until <= 0L) 0L else until - (server - deviceNow)
        return Answer(found = true, on = on, wakeAt = wakeAt)
    }

    private fun flags(): Int =
        PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)

    private fun pending(context: Context, request: Int): PendingIntent {
        val action = if (request == REQ_WAKE) ACTION_WAKE else ACTION_CHECK
        val intent = Intent(context, PowerReceiver::class.java).setAction(action)
        return PendingIntent.getBroadcast(context, request, intent, flags())
    }

    private fun alarms(context: Context) = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

    private fun exactAt(context: Context, at: Long, pi: PendingIntent) {
        val am = alarms(context)
        try {
            when {
                Build.VERSION.SDK_INT >= 23 -> am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
                else -> am.setExact(AlarmManager.RTC_WAKEUP, at, pi)
            }
        } catch (e: SecurityException) {
            am.set(AlarmManager.RTC_WAKEUP, at, pi)
        }
    }

    /** The page says the TVs are off until [wakeAt] (this device's clock; 0 = until turned on). */
    fun markOff(context: Context, wakeAt: Long) {
        val prefs = Prefs(context)
        prefs.powerOff = true
        prefs.wakeAt = wakeAt
        val am = alarms(context)
        val wake = pending(context, REQ_WAKE)
        if (wakeAt > System.currentTimeMillis()) {
            // The alarm-clock kind: the most dependable way to wake a sleeping device on time.
            am.setAlarmClock(AlarmManager.AlarmClockInfo(wakeAt, null), wake)
        } else {
            am.cancel(wake)
        }
        scheduleCheck(context)
    }

    /** The page says the TVs are on: forget being off. */
    fun markOn(context: Context) {
        val prefs = Prefs(context)
        if (!prefs.powerOff && prefs.wakeAt == 0L) return
        prefs.powerOff = false
        prefs.wakeAt = 0L
        alarms(context).cancel(pending(context, REQ_WAKE))
        alarms(context).cancel(pending(context, REQ_CHECK))
    }

    fun scheduleCheck(context: Context) {
        exactAt(context, System.currentTimeMillis() + CHECK_EVERY_MS, pending(context, REQ_CHECK))
    }

    /** True while off, unless the wake-up time is long past (then something went wrong: be on). */
    fun isOff(context: Context): Boolean {
        val prefs = Prefs(context)
        if (!prefs.powerOff) return false
        if (prefs.wakeAt > 0L && System.currentTimeMillis() > prefs.wakeAt + STALE_AFTER_MS) {
            markOn(context)
            return false
        }
        return true
    }

    /** Turn the screen on (the TV follows over HDMI-CEC) and bring Lobby TV to the front. */
    fun wake(context: Context) {
        Log.i(TAG, "Waking up for the TV power hours")
        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        try {
            @Suppress("DEPRECATION")
            val lock = pm.newWakeLock(
                PowerManager.FULL_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP or PowerManager.ON_AFTER_RELEASE,
                "LobbyTV:wake",
            )
            lock.acquire(15_000L)
        } catch (e: Exception) {
            Log.w(TAG, "Could not turn the screen on", e)
        }
        try {
            context.startActivity(
                Intent(context, MainActivity::class.java)
                    .putExtra(EXTRA_WAKE, true)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT),
            )
        } catch (e: Exception) {
            Log.w(TAG, "Could not open Lobby TV from the background", e)
        }
    }

    /* "Turn the TV off right at the off time": Android's screen lock, if allowed (optional). */

    fun admin(context: Context) = ComponentName(context, LobbyAdmin::class.java)

    fun canSleepNow(context: Context): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager?
        return dpm?.isAdminActive(admin(context)) == true
    }

    /** Put the device to sleep now (only with the permission above). */
    fun sleepNow(context: Context): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager? ?: return false
        if (!dpm.isAdminActive(admin(context))) return false
        return try {
            dpm.lockNow()
            true
        } catch (e: SecurityException) {
            Log.w(TAG, "Could not put the device to sleep", e)
            false
        }
    }
}

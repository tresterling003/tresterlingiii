package com.lobbytv.display

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import android.util.Log

/**
 * Brings Lobby TV back if it is closed, crashes, or the Fire TV restarts.
 * Uses the system alarm clock, which keeps working even when the app's process is gone.
 */
object Watchdog {
    private const val TAG = "LobbyTV"
    const val RELAUNCH_AFTER_CLOSE_MS = 5 * 60_000L
    const val CHECK_EVERY_MS = 15 * 60_000L
    private const val REQ_ONCE = 1
    private const val REQ_PERIODIC = 2

    private fun flags(): Int =
        PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)

    private fun pending(context: Context, request: Int): PendingIntent {
        val intent = Intent(context, WatchdogReceiver::class.java).setAction("com.lobbytv.display.WATCHDOG_$request")
        return PendingIntent.getBroadcast(context, request, intent, flags())
    }

    private fun alarms(context: Context) = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

    /** Open the app again after [delayMs]. */
    fun scheduleRelaunch(context: Context, delayMs: Long) {
        val at = SystemClock.elapsedRealtime() + delayMs
        val pi = pending(context, REQ_ONCE)
        val am = alarms(context)
        if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pi)
        else am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pi)
    }

    fun cancelRelaunch(context: Context) {
        alarms(context).cancel(pending(context, REQ_ONCE))
    }

    /** A check every 15 minutes, in case the system closed the app without telling it. */
    fun schedulePeriodic(context: Context) {
        alarms(context).setInexactRepeating(
            AlarmManager.ELAPSED_REALTIME_WAKEUP,
            SystemClock.elapsedRealtime() + CHECK_EVERY_MS,
            CHECK_EVERY_MS,
            pending(context, REQ_PERIODIC),
        )
    }

    fun launch(context: Context) {
        try {
            context.startActivity(
                Intent(context, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT),
            )
        } catch (e: Exception) {
            // Android 10+ blocks this without the "display over other apps" permission.
            Log.w(TAG, "Could not open Lobby TV from the background", e)
        }
    }
}

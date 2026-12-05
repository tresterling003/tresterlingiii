package com.lobbytv.display

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Power cut, restart or app update: open Lobby TV again. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED &&
            action != "android.intent.action.QUICKBOOT_POWERON" &&
            action != Intent.ACTION_MY_PACKAGE_REPLACED
        ) {
            return
        }
        Watchdog.schedulePeriodic(context)
        val prefs = Prefs(context)
        prefs.pausedUntil = 0L
        if (prefs.isSetUp) {
            Watchdog.launch(context)
            // Second try in case the TV's home screen wins the race at power-on.
            Watchdog.scheduleRelaunch(context, 45_000L)
        }
    }
}

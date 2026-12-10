package com.lobbytv.display

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class WatchdogReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val prefs = Prefs(context)
        if (!prefs.isSetUp || MainActivity.isVisible) return
        // Off for the night (TV power hours): the power alarm brings it back at the "on" time.
        if (Power.isOff(context)) return
        val wait = prefs.pausedUntil - System.currentTimeMillis()
        if (wait > 0) {
            Watchdog.scheduleRelaunch(context, wait)
            return
        }
        Watchdog.launch(context)
    }
}

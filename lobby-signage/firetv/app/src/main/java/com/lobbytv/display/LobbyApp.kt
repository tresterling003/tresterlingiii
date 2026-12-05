package com.lobbytv.display

import android.app.Application
import android.os.Process
import android.util.Log
import kotlin.system.exitProcess

class LobbyApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Watchdog.schedulePeriodic(this)
        // If anything goes badly wrong, restart a few seconds later instead of showing an error.
        Thread.setDefaultUncaughtExceptionHandler { _, error ->
            Log.e("LobbyTV", "Crashed; restarting", error)
            try {
                Watchdog.scheduleRelaunch(this, 3_000L)
            } catch (_: Throwable) {
            }
            Process.killProcess(Process.myPid())
            exitProcess(10)
        }
    }
}

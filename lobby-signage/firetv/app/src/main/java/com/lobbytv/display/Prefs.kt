package com.lobbytv.display

import android.content.Context

/** What the app remembers: this TV's code, the website, and "paused until". */
class Prefs(context: Context) {
    private val sp = context.applicationContext.getSharedPreferences("lobbytv", Context.MODE_PRIVATE)

    var code: String?
        get() = sp.getString("code", null)
        set(value) = sp.edit().putString("code", value).apply()

    /** The saved website, or the one built into the app. */
    var server: String?
        get() = Setup.normalizeServer(sp.getString("server", null)) ?: Setup.normalizeServer(BuildConfig.DEFAULT_SERVER_URL)
        set(value) = sp.edit().putString("server", value).apply()

    /** "Exit for 30 minutes": the watchdog leaves the app closed until then (wall-clock ms). */
    var pausedUntil: Long
        get() = sp.getLong("pausedUntil", 0L)
        set(value) = sp.edit().putLong("pausedUntil", value).apply()

    var autostartTipShown: Boolean
        get() = sp.getBoolean("autostartTipShown", false)
        set(value) = sp.edit().putBoolean("autostartTipShown", value).apply()

    val isSetUp: Boolean
        get() = server != null && Setup.isValidCode(code)
}

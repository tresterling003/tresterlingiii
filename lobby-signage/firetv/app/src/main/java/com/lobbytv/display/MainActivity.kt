package com.lobbytv.display

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.admin.DevicePolicyManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.text.InputType
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.GridLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import java.net.HttpURLConnection
import java.net.URL
import java.util.Calendar
import kotlin.concurrent.thread

/**
 * The whole app: a full-screen web page (the Lobby TV display), plus two simple setup
 * screens (website address and TV code) and a hidden menu (hold OK, or press ☰).
 */
class MainActivity : Activity() {

    companion object {
        private const val TAG = "LobbyTV"
        private const val NAVY = 0xFF0B1F3A.toInt()
        private const val NAVY_2 = 0xFF1D3557.toInt()
        private const val GOLD = 0xFFFFB81C.toInt()
        private const val MUTED = 0xFFB8C4D6.toInt()
        private const val RED = 0xFFFF8A80.toInt()
        private const val LONG_PRESS_MS = 700L
        private const val RECREATE_AFTER_MS = 20 * 3_600_000L
        private const val SLEEP_AFTER_MS = 30_000L

        /** True while the app is on screen (read by the watchdog). */
        @Volatile
        var isVisible = false
    }

    private enum class Mode { DISPLAY, SETUP_SERVER, SETUP_CODE }

    private lateinit var prefs: Prefs
    private lateinit var root: FrameLayout
    private val handler = Handler(Looper.getMainLooper())
    private var mode = Mode.DISPLAY

    // Display
    private var webView: WebView? = null
    private var webCreatedAt = 0L
    private var offline: TextView? = null
    private var mainFrameFailed = false
    private var retryDelayMs = 15_000L
    private var currentUrl = ""
    private var selectDownAt = -1L
    private var longPressFired = false
    private var menu: AlertDialog? = null

    // Setup
    private var codeDigits = StringBuilder()
    private var codeBoxes = emptyList<TextView>()
    private var setupStatus: TextView? = null
    private var setupCancelable = false

    /* ------------------------------------------------------------ lifecycle */

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        setContentView(root)
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)
        route()
        handler.postDelayed(dailyCheck, 30 * 60_000L)
        handleWake(intent)
    }

    override fun onStart() {
        super.onStart()
        isVisible = true
        prefs.pausedUntil = 0L
        Watchdog.cancelRelaunch(this)
        webView?.onResume()
        webView?.resumeTimers()
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
    }

    override fun onStop() {
        super.onStop()
        isVisible = false
        webView?.onPause()
        if (!isChangingConfigurations && prefs.isSetUp && !Power.isOff(this)) {
            val paused = prefs.pausedUntil - System.currentTimeMillis()
            Watchdog.scheduleRelaunch(this, if (paused > 0) paused else Watchdog.RELAUNCH_AFTER_CLOSE_MS)
        }
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        menu?.dismiss()
        destroyWebView()
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        if (mode == Mode.DISPLAY && mainFrameFailed) load()
        handleWake(intent)
    }

    /* ------------------------------------------------------- TV power hours */

    /** The web page tells the app when the TVs are on or off (see Power). */
    private inner class Bridge {
        @JavascriptInterface
        fun power(on: Boolean, wakeAtMs: String?) {
            val wakeAt = wakeAtMs?.toLongOrNull() ?: 0L
            handler.post { if (mode == Mode.DISPLAY && !isFinishing) applyPower(on, wakeAt) }
        }
    }

    private fun applyPower(on: Boolean, wakeAt: Long) {
        handler.removeCallbacks(sleepSoon)
        sleepPending = false
        if (on) {
            Power.markOn(this)
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            Log.i(TAG, "TV power hours: off until ${if (wakeAt > 0) java.util.Date(wakeAt) else "turned on"}")
            Power.markOff(this, wakeAt)
            // The page is black now. Let the device sleep: right away with the permission
            // from the menu, otherwise after its own sleep time. HDMI-CEC turns the TV off with it.
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            if (Power.canSleepNow(this)) scheduleSleep()
        }
    }

    private var sleepPending = false

    private fun scheduleSleep() {
        handler.removeCallbacks(sleepSoon)
        handler.postDelayed(sleepSoon, SLEEP_AFTER_MS)
        sleepPending = true
    }

    private val sleepSoon = Runnable {
        sleepPending = false
        if (isVisible && menu?.isShowing != true && Power.isOff(this)) Power.sleepNow(this)
    }

    /** Woken up by the power alarm: turn the screen on (and with it the TV, over HDMI-CEC). */
    private fun handleWake(intent: Intent?) {
        if (intent?.getBooleanExtra(Power.EXTRA_WAKE, false) != true) return
        intent.removeExtra(Power.EXTRA_WAKE)
        turnScreenOn(true)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        handler.postDelayed({ turnScreenOn(false) }, 15_000L)
        if (mode == Mode.DISPLAY && (webView == null || mainFrameFailed)) load()
    }

    @Suppress("DEPRECATION")
    private fun turnScreenOn(on: Boolean) {
        if (Build.VERSION.SDK_INT >= 27) {
            setTurnScreenOn(on)
            setShowWhenLocked(on)
        } else {
            val flags = WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
            if (on) window.addFlags(flags) else window.clearFlags(flags)
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    @Suppress("DEPRECATION")
    private fun hideSystemBars() {
        window.decorView.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            )
    }

    /** Pick the right screen for what we know so far. */
    private fun route() {
        when {
            prefs.server == null -> showServerSetup(cancelable = false)
            !Setup.isValidCode(prefs.code) -> showCodeSetup(cancelable = false)
            else -> showDisplay()
        }
    }

    /* -------------------------------------------------------------- display */

    private fun showDisplay() {
        mode = Mode.DISPLAY
        root.removeAllViews()
        createWebView()
        load()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView() {
        destroyWebView()
        val wv = WebView(this)
        wv.setBackgroundColor(Color.BLACK)
        wv.isFocusable = false
        wv.isFocusableInTouchMode = false
        wv.isVerticalScrollBarEnabled = false
        wv.isHorizontalScrollBarEnabled = false
        wv.overScrollMode = View.OVER_SCROLL_NEVER
        wv.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_DEFAULT
            textZoom = 100
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            allowFileAccess = false
            allowContentAccess = false
            // Lets the page report "Fire TV app 1.0" on the TVs page.
            userAgentString = "$userAgentString LobbyTV/${BuildConfig.VERSION_NAME}"
        }
        wv.webViewClient = Client()
        wv.webChromeClient = Chrome()
        // Only this website's pages load here (see shouldOverrideUrlLoading).
        wv.addJavascriptInterface(Bridge(), "LobbyTVApp")
        root.addView(wv, 0, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        webView = wv
        webCreatedAt = SystemClock.elapsedRealtime()
    }

    private fun destroyWebView() {
        webView?.let {
            root.removeView(it)
            it.stopLoading()
            it.webChromeClient = null
            it.destroy()
        }
        webView = null
    }

    private fun load() {
        val server = prefs.server ?: return route()
        val code = prefs.code ?: return route()
        handler.removeCallbacks(retry)
        mainFrameFailed = false
        currentUrl = Setup.displayUrl(server, code)
        if (webView == null) createWebView()
        webView?.loadUrl(currentUrl)
    }

    private val retry = Runnable { if (mode == Mode.DISPLAY) load() }

    private fun showOffline(reason: String?) {
        Log.w(TAG, "Page failed to load: $reason")
        webView?.visibility = View.INVISIBLE
        val seconds = retryDelayMs / 1000
        val text = "Lobby TV can't reach the internet right now.\n" +
            "Trying again in $seconds seconds…\n\n" +
            "Check this Fire TV's Wi-Fi (Settings → Network).\n" +
            "Hold OK on the remote for options."
        val view = offline ?: TextView(this).apply {
            setBackgroundColor(NAVY)
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
            setLineSpacing(0f, 1.25f)
            root.addView(this, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            offline = this
        }
        view.text = text
        view.visibility = View.VISIBLE
        handler.removeCallbacks(retry)
        handler.postDelayed(retry, retryDelayMs)
        retryDelayMs = (retryDelayMs * 2).coerceAtMost(120_000L)
    }

    private fun hideOffline() {
        offline?.visibility = View.GONE
        webView?.visibility = View.VISIBLE
        retryDelayMs = 15_000L
    }

    /** Once a day (around 4 AM) start the web page fresh, which keeps memory use low. */
    private val dailyCheck: Runnable = object : Runnable {
        override fun run() {
            val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
            if (mode == Mode.DISPLAY && hour == 4 && SystemClock.elapsedRealtime() - webCreatedAt > RECREATE_AFTER_MS) {
                Log.i(TAG, "Daily refresh")
                createWebView()
                load()
            }
            handler.postDelayed(this, 30 * 60_000L)
        }
    }

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
            !Setup.isSameSite(prefs.server ?: "", request.url.toString())

        @Deprecated("Deprecated in Java")
        override fun shouldOverrideUrlLoading(view: WebView, url: String?): Boolean =
            !Setup.isSameSite(prefs.server ?: "", url)

        override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
            mainFrameFailed = false
        }

        override fun onPageFinished(view: WebView?, url: String?) {
            if (!mainFrameFailed) hideOffline()
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) {
                mainFrameFailed = true
                showOffline(if (Build.VERSION.SDK_INT >= 23) error.description?.toString() else null)
            }
        }

        @Deprecated("Deprecated in Java")
        override fun onReceivedError(view: WebView?, errorCode: Int, description: String?, failingUrl: String?) {
            if (Build.VERSION.SDK_INT < 23 && failingUrl == currentUrl) {
                mainFrameFailed = true
                showOffline(description)
            }
        }

        /** The web page's engine crashed or was closed to free memory: start it again. */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            Log.w(TAG, "Web page process gone (crash=${if (Build.VERSION.SDK_INT >= 26) detail.didCrash() else "?"}); restarting it")
            if (view == webView) {
                webView = null
                root.removeView(view)
                view.destroy()
                handler.postDelayed({ if (mode == Mode.DISPLAY) { createWebView(); load() } }, 1_000L)
            }
            return true
        }
    }

    private inner class Chrome : WebChromeClient() {
        /** No grey "play" picture before a video starts. */
        override fun getDefaultVideoPoster(): Bitmap = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)

        override fun onPermissionRequest(request: PermissionRequest) = request.deny()

        override fun onConsoleMessage(message: ConsoleMessage): Boolean {
            if (BuildConfig.DEBUG) Log.d(TAG, "page: ${message.message()}")
            return true
        }
    }

    /* ------------------------------------------------------------- the remote */

    private fun isSelect(code: Int) =
        code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER ||
            code == KeyEvent.KEYCODE_NUMPAD_ENTER || code == KeyEvent.KEYCODE_BUTTON_A

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (mode != Mode.DISPLAY) return setupKey(event) || super.dispatchKeyEvent(event)
        // Someone is using the remote while the TVs are off: wait a little longer before sleeping.
        if (sleepPending) scheduleSleep()
        val code = event.keyCode
        val down = event.action == KeyEvent.ACTION_DOWN
        when {
            isSelect(code) -> {
                // Hold OK for the menu. (Tracked here because the web page never gets focus.)
                if (down) {
                    if (event.repeatCount == 0) {
                        selectDownAt = event.eventTime
                        longPressFired = false
                    } else if (!longPressFired && event.eventTime - selectDownAt >= LONG_PRESS_MS) {
                        longPressFired = true
                        openMenu()
                    }
                } else if (event.action == KeyEvent.ACTION_UP) {
                    if (!longPressFired && selectDownAt >= 0 && event.eventTime - selectDownAt >= LONG_PRESS_MS) openMenu()
                    selectDownAt = -1L
                }
                return true
            }
            code == KeyEvent.KEYCODE_MENU || code == KeyEvent.KEYCODE_SETTINGS || code == KeyEvent.KEYCODE_INFO -> {
                if (event.action == KeyEvent.ACTION_UP) openMenu()
                return true
            }
            code == KeyEvent.KEYCODE_BACK || code == KeyEvent.KEYCODE_ESCAPE -> {
                // Never close by accident.
                if (event.action == KeyEvent.ACTION_UP) {
                    Toast.makeText(this, "Lobby TV keeps running.\nFor options, hold the middle OK button.", Toast.LENGTH_LONG).show()
                }
                return true
            }
            code == KeyEvent.KEYCODE_DPAD_UP || code == KeyEvent.KEYCODE_DPAD_DOWN ||
                code == KeyEvent.KEYCODE_DPAD_LEFT || code == KeyEvent.KEYCODE_DPAD_RIGHT ||
                code == KeyEvent.KEYCODE_SPACE || code == KeyEvent.KEYCODE_TAB -> return true
        }
        return super.dispatchKeyEvent(event)
    }

    /* ---------------------------------------------------------------- menu */

    private fun openMenu() {
        if (menu?.isShowing == true) return
        val entries = mutableListOf<Pair<String, () -> Unit>>()
        entries += "Reload the screen" to {
            createWebView()
            load()
            Toast.makeText(this, "Reloading…", Toast.LENGTH_SHORT).show()
        }
        entries += "Change TV code (now ${Setup.prettyCode(prefs.code)})" to { showCodeSetup(cancelable = true) }
        entries += "Change website (now ${Setup.prettyServer(prefs.server)})" to { showServerSetup(cancelable = true) }
        entries += autostartLabel() to { fixAutostart() }
        entries += sleepLabel() to { fixSleep() }
        entries += "Exit Lobby TV for 30 minutes" to { exitForAWhile() }
        entries += "Close this menu" to {}
        menu = AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle("Lobby TV ${BuildConfig.VERSION_NAME}")
            .setItems(entries.map { it.first }.toTypedArray()) { _, which -> entries[which].second() }
            .create()
            .also { it.show() }
    }

    private fun canStartByItself(): Boolean = Build.VERSION.SDK_INT < 29 || Settings.canDrawOverlays(this)

    private fun autostartLabel() =
        if (canStartByItself()) "Starts by itself after a power cut: ON" else "Starts by itself after a power cut: OFF (fix it)"

    private fun fixAutostart() {
        if (canStartByItself()) {
            info("All set", "Lobby TV opens by itself when this Fire TV turns on, and comes back if it is closed.")
            return
        }
        try {
            startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
            Toast.makeText(this, "Turn on “Lobby TV”, then press Back.", Toast.LENGTH_LONG).show()
        } catch (e: ActivityNotFoundException) {
            info(
                "One-time setting needed",
                "This Fire TV needs one setting changed before Lobby TV can open itself after a power cut. " +
                    "It takes a computer or the free “Remote ADB Shell” app; the steps are in SETUP.md (“Start by itself”):\n\n" +
                    "adb shell appops set $packageName SYSTEM_ALERT_WINDOW allow\n\n" +
                    "Until then, after a power cut open Lobby TV from the home screen.",
            )
        } catch (e: SecurityException) {
            info("Not available", "This Fire TV doesn't allow changing that setting here. See SETUP.md (“Start by itself”).")
        }
    }

    private fun sleepLabel() =
        if (Power.canSleepNow(this)) "TV off right at the off time: ON" else "TV off right at the off time: OFF (turn on)"

    /** Optional: lets the app put the device to sleep at the off time, instead of after its own sleep time. */
    private fun fixSleep() {
        if (Power.canSleepNow(this)) {
            info(
                "All set",
                "At the off time (TVs page → “Turn the TVs on and off”) Lobby TV puts this device to sleep, " +
                    "and the TV turns off with it if the TV's HDMI-CEC setting is on. It wakes both up at the on time.",
            )
            return
        }
        try {
            startActivity(
                Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
                    .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, Power.admin(this))
                    .putExtra(
                        DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                        "Lets Lobby TV turn the screen off at the off time you set. It can't do anything else.",
                    ),
            )
        } catch (e: ActivityNotFoundException) {
            info(
                "Not available on this device",
                "No problem: at the off time the screen goes black, and this device goes to sleep by itself " +
                    "after its own sleep time. It still wakes up at the on time.",
            )
        } catch (e: SecurityException) {
            info("Not available on this device", "At the off time the screen goes black, and the device sleeps after its own sleep time.")
        }
    }

    private fun exitForAWhile() {
        prefs.pausedUntil = System.currentTimeMillis() + 30 * 60_000L
        Toast.makeText(this, "Lobby TV will come back in 30 minutes.", Toast.LENGTH_LONG).show()
        finish()
    }

    private fun info(title: String, message: String) {
        AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle(title)
            .setMessage(message)
            .setPositiveButton("OK", null)
            .show()
    }

    /* ---------------------------------------------------------------- setup */

    private fun dp(value: Int): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

    private fun rounded(color: Int, radius: Int = 12, stroke: Int = 0): GradientDrawable = GradientDrawable().apply {
        setColor(color)
        cornerRadius = dp(radius).toFloat()
        if (stroke != 0) setStroke(dp(3), stroke)
    }

    /** A button that lights up gold when the remote is on it. */
    private fun remoteButton(label: String, sizeSp: Float = 26f, onClick: () -> Unit): Button = Button(this).apply {
        text = label
        isAllCaps = false
        setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
        typeface = Typeface.DEFAULT_BOLD
        background = StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), rounded(GOLD))
            addState(intArrayOf(android.R.attr.state_pressed), rounded(GOLD))
            addState(intArrayOf(), rounded(NAVY_2))
        }
        setTextColor(
            android.content.res.ColorStateList(
                arrayOf(intArrayOf(android.R.attr.state_focused), intArrayOf(android.R.attr.state_pressed), intArrayOf()),
                intArrayOf(NAVY, NAVY, Color.WHITE),
            ),
        )
        isFocusable = true
        isFocusableInTouchMode = false
        setPadding(dp(16), 0, dp(16), 0)
        setOnClickListener { onClick() }
    }

    private fun label(text: String, sizeSp: Float, color: Int, bold: Boolean = false): TextView = TextView(this).apply {
        this.text = text
        setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
        setTextColor(color)
        if (bold) typeface = Typeface.DEFAULT_BOLD
        setLineSpacing(0f, 1.15f)
    }

    private fun setupFrame(): LinearLayout {
        destroyWebView()
        offline = null
        root.removeAllViews()
        val frame = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setBackgroundColor(NAVY)
            setPadding(dp(48), dp(32), dp(48), dp(32))
        }
        root.addView(frame, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        return frame
    }

    private fun showCodeSetup(cancelable: Boolean) {
        mode = Mode.SETUP_CODE
        setupCancelable = cancelable && Setup.isValidCode(prefs.code)
        codeDigits = StringBuilder()
        val frame = setupFrame()

        val left = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_VERTICAL
        }
        left.addView(label("LOBBY TV", 34f, GOLD, bold = true))
        left.addView(label("Type this TV's code", 28f, Color.WHITE, bold = true).apply { setPadding(0, dp(10), 0, 0) })
        left.addView(
            label(
                "It's the 6-digit number on the Lobby TV website, on the “TVs” page.\nUse the arrows and OK on the remote.",
                17f,
                MUTED,
            ).apply { setPadding(0, dp(6), 0, dp(18)) },
        )

        val boxes = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        codeBoxes = (0 until Setup.CODE_LENGTH).map { i ->
            label("", 34f, Color.WHITE, bold = true).apply {
                gravity = Gravity.CENTER
                background = rounded(NAVY_2, 10, MUTED)
                val lp = LinearLayout.LayoutParams(dp(54), dp(68))
                lp.rightMargin = if (i == 2) dp(20) else dp(8)
                boxes.addView(this, lp)
            }
        }
        left.addView(boxes)

        setupStatus = label("", 18f, RED).apply { setPadding(0, dp(14), 0, 0) }
        left.addView(setupStatus)

        val footer = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(18), 0, 0)
        }
        footer.addView(
            remoteButton("Website: ${Setup.prettyServer(prefs.server)}  ·  Change", 15f) { showServerSetup(cancelable = true) },
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)),
        )
        if (setupCancelable) {
            footer.addView(
                remoteButton("Cancel", 15f) { showDisplay() },
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)).apply { leftMargin = dp(12) },
            )
        }
        left.addView(footer)
        frame.addView(left, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))

        val pad = GridLayout(this).apply {
            columnCount = 3
            rowCount = 4
        }
        val keys = listOf("1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK")
        var first: Button? = null
        keys.forEach { key ->
            val button = remoteButton(key, if (key == "OK") 24f else 30f) {
                when (key) {
                    "⌫" -> backspace()
                    "OK" -> submitCode()
                    else -> typeDigit(key[0])
                }
            }
            if (key == "OK") {
                button.contentDescription = "Done"
                button.tag = "ok"
            }
            if (key == "⌫") button.contentDescription = "Delete"
            val lp = GridLayout.LayoutParams().apply {
                width = dp(104)
                height = dp(70)
                setMargins(dp(6), dp(6), dp(6), dp(6))
            }
            pad.addView(button, lp)
            if (key == "1") first = button
        }
        frame.addView(pad, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        renderCode()
        first?.requestFocus()
    }

    private fun typeDigit(d: Char) {
        if (codeDigits.length >= Setup.CODE_LENGTH) return
        if (codeDigits.isEmpty() && d == '0') {
            setupStatus?.text = "TV codes don't start with 0."
            return
        }
        codeDigits.append(d)
        setupStatus?.text = ""
        renderCode()
        if (codeDigits.length == Setup.CODE_LENGTH) {
            // Jump to OK so one more press finishes.
            root.findViewWithTag<View>("ok")?.requestFocus()
            setupStatus?.setTextColor(MUTED)
            setupStatus?.text = "Now press OK on the keypad."
        }
    }

    private fun backspace() {
        if (codeDigits.isNotEmpty()) codeDigits.setLength(codeDigits.length - 1)
        setupStatus?.text = ""
        renderCode()
    }

    private fun renderCode() {
        codeBoxes.forEachIndexed { i, box ->
            box.text = if (i < codeDigits.length) codeDigits[i].toString() else ""
            box.background = rounded(NAVY_2, 10, if (i == codeDigits.length) GOLD else MUTED)
        }
    }

    private fun submitCode() {
        val code = codeDigits.toString()
        if (!Setup.isValidCode(code)) {
            setupStatus?.setTextColor(RED)
            setupStatus?.text = "Type all 6 digits first."
            return
        }
        prefs.code = code
        Toast.makeText(this, "Saved. This TV is code ${Setup.prettyCode(code)}.", Toast.LENGTH_LONG).show()
        if (!canStartByItself() && !prefs.autostartTipShown) {
            prefs.autostartTipShown = true
            handler.postDelayed({
                Toast.makeText(this, "Tip: hold OK → “Starts by itself after a power cut” to finish setup.", Toast.LENGTH_LONG).show()
            }, 4_000L)
        }
        showDisplay()
    }

    private fun showServerSetup(cancelable: Boolean) {
        mode = Mode.SETUP_SERVER
        setupCancelable = cancelable && prefs.server != null
        val frame = setupFrame()
        frame.orientation = LinearLayout.VERTICAL
        frame.gravity = Gravity.CENTER_VERTICAL

        frame.addView(label("LOBBY TV", 34f, GOLD, bold = true))
        frame.addView(label("What's your Lobby TV website?", 28f, Color.WHITE, bold = true).apply { setPadding(0, dp(10), 0, 0) })
        frame.addView(
            label(
                "The address you use on the computer to change the TVs, for example lobby-tv.vercel.app.\n" +
                    "Press OK on the box below to type it with the on-screen keyboard.",
                17f,
                MUTED,
            ).apply { setPadding(0, dp(6), 0, dp(18)) },
        )
        val input = EditText(this).apply {
            setSingleLine(true)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            imeOptions = EditorInfo.IME_ACTION_GO
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 26f)
            setTextColor(Color.WHITE)
            setHintTextColor(MUTED)
            hint = "lobby-tv.vercel.app"
            setText(Setup.prettyServer(prefs.server))
            background = StateListDrawable().apply {
                addState(intArrayOf(android.R.attr.state_focused), rounded(NAVY_2, 12, GOLD))
                addState(intArrayOf(), rounded(NAVY_2, 12, MUTED))
            }
            setPadding(dp(18), 0, dp(18), 0)
        }
        frame.addView(input, LinearLayout.LayoutParams(dp(640), dp(64)))
        setupStatus = label("", 18f, RED).apply { setPadding(0, dp(12), 0, 0) }
        frame.addView(setupStatus)

        val buttons = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(16), 0, 0)
        }
        val next = remoteButton("Next", 22f) { checkServer(input.text.toString()) }
        buttons.addView(next, LinearLayout.LayoutParams(dp(180), dp(60)))
        if (setupCancelable) {
            buttons.addView(
                remoteButton("Cancel", 22f) { route() },
                LinearLayout.LayoutParams(dp(180), dp(60)).apply { leftMargin = dp(12) },
            )
        }
        frame.addView(buttons)
        input.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                checkServer(input.text.toString())
                true
            } else {
                false
            }
        }
        input.requestFocus()
    }

    /** Make sure the address really is a Lobby TV website before saving it. */
    private fun checkServer(typed: String) {
        val server = Setup.normalizeServer(typed)
        if (server == null) {
            setupStatus?.setTextColor(RED)
            setupStatus?.text = "That doesn't look like a website address. Example: lobby-tv.vercel.app"
            return
        }
        setupStatus?.setTextColor(MUTED)
        setupStatus?.text = "Checking ${Setup.prettyServer(server)}…"
        thread(name = "check-server") {
            val result = try {
                val conn = URL("$server/tv/100000").openConnection() as HttpURLConnection
                conn.connectTimeout = 10_000
                conn.readTimeout = 10_000
                conn.instanceFollowRedirects = true
                val ok = conn.responseCode == 200 && conn.inputStream.bufferedReader().use { it.readText() }.contains("id=\"stage\"")
                conn.disconnect()
                if (ok) null else "That website isn't a Lobby TV site. Check the address and try again."
            } catch (e: Exception) {
                Log.w(TAG, "Server check failed", e)
                "Couldn't reach ${Setup.prettyServer(server)}. Check the address and this Fire TV's Wi-Fi."
            }
            runOnUiThread {
                if (mode != Mode.SETUP_SERVER) return@runOnUiThread
                if (result == null) {
                    prefs.server = server
                    if (Setup.isValidCode(prefs.code)) showDisplay() else showCodeSetup(cancelable = false)
                } else {
                    setupStatus?.setTextColor(RED)
                    setupStatus?.text = result
                }
            }
        }
    }

    /** Number keys (on keyboards or some remotes) and Back while a setup screen is up. */
    private fun setupKey(event: KeyEvent): Boolean {
        val code = event.keyCode
        if (code == KeyEvent.KEYCODE_BACK || code == KeyEvent.KEYCODE_ESCAPE) {
            if (event.action == KeyEvent.ACTION_UP) {
                when {
                    setupCancelable -> route()
                    else -> Toast.makeText(this, "Finish setup to start Lobby TV. (The Home button leaves.)", Toast.LENGTH_SHORT).show()
                }
            }
            return true
        }
        if (mode != Mode.SETUP_CODE || event.action != KeyEvent.ACTION_DOWN) return false
        return when (code) {
            in KeyEvent.KEYCODE_0..KeyEvent.KEYCODE_9 -> {
                typeDigit('0' + (code - KeyEvent.KEYCODE_0)); true
            }
            in KeyEvent.KEYCODE_NUMPAD_0..KeyEvent.KEYCODE_NUMPAD_9 -> {
                typeDigit('0' + (code - KeyEvent.KEYCODE_NUMPAD_0)); true
            }
            KeyEvent.KEYCODE_DEL -> {
                backspace(); true
            }
            else -> false
        }
    }
}

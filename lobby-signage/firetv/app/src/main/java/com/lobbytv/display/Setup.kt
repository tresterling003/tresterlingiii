package com.lobbytv.display

import java.net.URI

/** Plain rules for the setup screens (kept free of Android code so they can be unit tested). */
object Setup {
    const val CODE_LENGTH = 6
    private val CODE = Regex("^[1-9][0-9]{5}$")

    fun isValidCode(code: String?): Boolean = code != null && CODE.matches(code)

    /**
     * Turns what someone typed into a website address the app can open:
     * "Lobby-TV.vercel.app/" -> "https://lobby-tv.vercel.app". Anything after the host
     * (like "/tv/123456") is dropped. Returns null when it can't be a web address.
     * Only https is accepted (plain http is blocked by Android for safety).
     */
    fun normalizeServer(input: String?): String? {
        var s = input?.trim()?.replace(" ", "") ?: return null
        if (s.isEmpty()) return null
        if (!s.contains("://")) s = "https://$s"
        val uri = try {
            URI(s)
        } catch (e: Exception) {
            return null
        }
        if (!"https".equals(uri.scheme, ignoreCase = true)) return null
        val host = uri.host?.lowercase() ?: return null
        if (!host.contains('.') || host.startsWith('.') || host.endsWith('.')) return null
        val port = if (uri.port > 0 && uri.port != 443) ":${uri.port}" else ""
        return "https://$host$port"
    }

    fun displayUrl(server: String, code: String): String = "$server/tv/$code"

    /** "246810" -> "246 810" */
    fun prettyCode(code: String?): String =
        if (code != null && code.length == CODE_LENGTH) "${code.substring(0, 3)} ${code.substring(3)}" else code.orEmpty()

    /** "https://lobby.example.com" -> "lobby.example.com" */
    fun prettyServer(server: String?): String = server.orEmpty().removePrefix("https://")

    /** Is this URL on the Lobby TV website (so it may open inside the app)? */
    fun isSameSite(server: String, url: String?): Boolean {
        if (url == null) return false
        return url == server || url.startsWith("$server/")
    }
}

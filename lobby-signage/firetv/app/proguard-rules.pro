# The web page calls the app through one JavaScript bridge (MainActivity.Bridge): keep its methods.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# The page calls the vault by name.
-keepclassmembers class com.dotmoon.rocks.Vault { @android.webkit.JavascriptInterface <methods>; }
-keepclassmembers class com.dotmoon.rocks.Browser { @android.webkit.JavascriptInterface <methods>; }
-keepclassmembers class com.dotmoon.rocks.Place { @android.webkit.JavascriptInterface <methods>; }
-keepclassmembers class com.dotmoon.rocks.Update { @android.webkit.JavascriptInterface <methods>; }
-keepclassmembers class com.dotmoon.rocks.MainActivity$Share { @android.webkit.JavascriptInterface <methods>; }
-keepclassmembers class com.dotmoon.rocks.WidgetDoor { @android.webkit.JavascriptInterface <methods>; }
-keep class * extends com.dotmoon.rocks.Wid { <init>(); }
-keepclassmembers class com.dotmoon.rocks.DueDoor { @android.webkit.JavascriptInterface <methods>; }
-keep class com.dotmoon.rocks.Native { *; }

# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# react-native-reanimated & turbomodules
-keep class com.swmansion.reanimated.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }

# Keep custom React Native bridge modules in this app
-keep class co.q7labs.shotcoachai.AppIconModule { *; }
-keep class co.q7labs.shotcoachai.AppIconPackage { *; }
-keep class co.q7labs.shotcoachai.PurchaseModule { *; }
-keep class co.q7labs.shotcoachai.PurchasePackage { *; }

# Keep Expo modules & React Native JNI/Hermes entrypoints
-keep class expo.modules.** { *; }
-keep class com.facebook.hermes.unicode.** { *; }
-keep class com.facebook.jni.** { *; }

# Preserve file names and line numbers for readable Firebase Crashlytics & Play Console stack traces
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

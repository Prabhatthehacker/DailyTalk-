package com.dailytalk.app

import android.Manifest
import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import coil.ImageLoader
import coil.ImageLoaderFactory
import coil.decode.GifDecoder
import coil.decode.ImageDecoderDecoder
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import org.json.JSONObject

class DailyTalkApp : Application(), ImageLoaderFactory {
    override fun onCreate() {
        super.onCreate()
        if (FirebaseApp.getApps(this).isEmpty()) {
            val options = FirebaseOptions.Builder()
                .setApiKey(BuildConfig.FIREBASE_API_KEY)
                .setApplicationId(BuildConfig.FIREBASE_APP_ID)
                .setProjectId(BuildConfig.FIREBASE_PROJECT_ID)
                .setDatabaseUrl(BuildConfig.FIREBASE_DATABASE_URL)
                .build()
            FirebaseApp.initializeApp(this, options)
        }
        Notifier.ensureChannel(this)
    }

    override fun newImageLoader(): ImageLoader = ImageLoader.Builder(this)
        .components {
            if (Build.VERSION.SDK_INT >= 28) add(ImageDecoderDecoder.Factory()) else add(GifDecoder.Factory())
        }
        .build()
}

/** Local notifications while the app is running. Real push needs a server and is not included. */
object Notifier {
    private const val CHANNEL = "messages"
    private var counter = 1

    fun ensureChannel(ctx: Context) {
        if (Build.VERSION.SDK_INT >= 26) {
            val nm = ctx.getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Messages", NotificationManager.IMPORTANCE_DEFAULT))
        }
    }

    fun show(ctx: Context, title: String, body: String) {
        if (Build.VERSION.SDK_INT >= 33 && ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val nm = ctx.getSystemService(NotificationManager::class.java)
        val b = if (Build.VERSION.SDK_INT >= 26) android.app.Notification.Builder(ctx, CHANNEL) else android.app.Notification.Builder(ctx)
        b.setSmallIcon(android.R.drawable.ic_dialog_email).setContentTitle(title).setContentText(body).setAutoCancel(true)
        nm.notify(counter++, b.build())
    }
}

object EmojiData {
    @Volatile private var cache: List<EmojiCat>? = null

    fun load(ctx: Context): List<EmojiCat> {
        cache?.let { return it }
        val json = ctx.assets.open("emojis.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
        val cats = JSONObject(json).getJSONArray("categories")
        val out = ArrayList<EmojiCat>()
        for (i in 0 until cats.length()) {
            val c = cats.getJSONObject(i)
            val arr = c.getJSONArray("emojis")
            val items = ArrayList<EmojiItem>()
            for (j in 0 until arr.length()) {
                val e = arr.getJSONArray(j)
                val tones = ArrayList<String>()
                if (e.length() > 2) { val t = e.getJSONArray(2); for (k in 0 until t.length()) tones.add(t.getString(k)) }
                items.add(EmojiItem(e.getString(0), e.getString(1), tones))
            }
            out.add(EmojiCat(c.getString("id"), c.getString("label"), c.getString("icon"), items))
        }
        cache = out
        return out
    }
}

package com.dailytalk.app

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.asRequestBody
import org.json.JSONObject
import java.io.File
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

object Net {
    private val client = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .writeTimeout(300, TimeUnit.SECONDS)
        .build()

    fun mimeOf(ctx: Context, uri: Uri): String? = ctx.contentResolver.getType(uri)

    fun sizeOf(ctx: Context, uri: Uri): Long {
        ctx.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { c ->
            if (c.moveToFirst()) { val i = c.getColumnIndex(OpenableColumns.SIZE); if (i >= 0 && !c.isNull(i)) return c.getLong(i) }
        }
        return -1L
    }

    /** Uploads straight to catbox.moe (or your proxy) and returns the files.catbox.moe link. */
    suspend fun upload(ctx: Context, uri: Uri, mimeHint: String?): String = withContext(Dispatchers.IO) {
        val mime = mimeHint ?: mimeOf(ctx, uri) ?: "application/octet-stream"
        val size = sizeOf(ctx, uri)
        val err = MediaRules.validate(mime, if (size < 0) 1 else size, BuildConfig.MAX_UPLOAD_MB)
        if (err != null) throw IllegalArgumentException(err)
        val ext = when {
            mime.contains("jpeg") -> "jpg"
            mime.contains("png") -> "png"
            mime.contains("gif") -> "gif"
            mime.startsWith("audio") && mime.contains("mp4") -> "m4a"
            mime.contains("mp4") -> "mp4"
            mime.contains("webm") -> "webm"
            else -> mime.substringAfter('/').substringBefore(';').ifBlank { "bin" }
        }
        val tmp = File.createTempFile("up", ".$ext", ctx.cacheDir)
        try {
            ctx.contentResolver.openInputStream(uri)?.use { input -> tmp.outputStream().use { input.copyTo(it) } }
                ?: throw IllegalArgumentException("Could not read that file.")
            val body = MultipartBody.Builder().setType(MultipartBody.FORM)
                .addFormDataPart("reqtype", "fileupload")
                .addFormDataPart("fileToUpload", "file.$ext", tmp.asRequestBody(mime.toMediaTypeOrNull()))
                .build()
            val req = Request.Builder().url(BuildConfig.UPLOAD_URL).post(body).build()
            try {
                client.newCall(req).execute().use { r ->
                    val text = r.body?.string()?.trim() ?: ""
                    if (r.isSuccessful && MediaRules.isCatbox(text)) text
                    else throw IllegalStateException("The upload server refused the file. Try again later.")
                }
            } catch (e: java.io.IOException) {
                throw IllegalStateException("Upload failed. Check your internet connection.")
            }
        } finally {
            tmp.delete()
        }
    }

    suspend fun giphy(query: String): List<Gif> = withContext(Dispatchers.IO) {
        if (BuildConfig.GIPHY_API_KEY.isBlank()) throw IllegalStateException("GIFs are not set up yet. The owner needs to add a Giphy key.")
        val base = if (query.isBlank()) "trending" else "search"
        val q = if (query.isBlank()) "" else "&q=" + URLEncoder.encode(query.trim(), "UTF-8")
        val url = "https://api.giphy.com/v1/gifs/$base?api_key=${BuildConfig.GIPHY_API_KEY}&limit=24&rating=g$q"
        try {
            client.newCall(Request.Builder().url(url).build()).execute().use { r ->
                if (!r.isSuccessful) throw IllegalStateException("Could not load GIFs. Check your Giphy key.")
                val arr = JSONObject(r.body?.string() ?: "{}").optJSONArray("data") ?: return@use emptyList<Gif>()
                val out = ArrayList<Gif>()
                for (i in 0 until arr.length()) {
                    val g = arr.getJSONObject(i)
                    val imgs = g.optJSONObject("images") ?: continue
                    val full = imgs.optJSONObject("fixed_height")?.optString("url") ?: continue
                    val small = imgs.optJSONObject("fixed_height_small")?.optString("url") ?: full
                    if (MediaRules.isGiphy(full)) out.add(Gif(g.optString("id"), small, full))
                }
                out
            }
        } catch (e: java.io.IOException) {
            throw IllegalStateException("Could not load GIFs. Check your internet connection.")
        }
    }
}

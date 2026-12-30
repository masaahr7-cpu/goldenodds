package com.example.data.remote

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

data class GlobalLeaderboardEntry(
    val id: String,
    val username: String,
    val photoBase64: String = "",
    val points: Int = 0,
    val wins: Int = 0,
    val slips: Int = 0,
    val lastActive: String = ""
)

object GlobalLeaderboardService {
    private const val PROJECT_ID = "com-aistudio-goldenodds-a18ed"
    private const val DATABASE_ID = "ai-studio-android-goldenod-2e628a51-ad69-4668-981f-184e1a5d0f38"
    private const val BASE_URL =
        "https://firestore.googleapis.com/v1/projects/$PROJECT_ID/databases/$DATABASE_ID/documents"
    private const val MAX_PHOTO_CHARS = 280_000
    private val BLOCKED_DEMO_IDS = setOf("demo", "test", "john", "jane", "admin")

    fun safeDocId(username: String): String =
        username.lowercase(Locale.US)
            .replace(Regex("[^a-z0-9_-]"), "_")
            .trim('_')
            .take(40)

    fun isDemoName(username: String): Boolean = safeDocId(username) in BLOCKED_DEMO_IDS

    private fun isoNow(): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        return sdf.format(Date())
    }

    private fun httpRequest(urlStr: String, method: String, body: String? = null): Pair<Int, String> {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 8000
            readTimeout = 8000
            setRequestProperty("Accept", "application/json")
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            }
        }
        return try {
            if (body != null) {
                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(body) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.let {
                BufferedReader(InputStreamReader(it, Charsets.UTF_8)).use { r -> r.readText() }
            }.orEmpty()
            code to text
        } finally {
            conn.disconnect()
        }
    }

    private fun parseEntry(doc: JSONObject): GlobalLeaderboardEntry? {
        val fields = doc.optJSONObject("fields") ?: return null
        val idPart = doc.optString("name", "").substringAfterLast("/")
        val rawUsername = fields.optJSONObject("username")?.optString("stringValue", "").orEmpty()
            .ifBlank { idPart }
            .trim()
        if (rawUsername.length < 2 || isDemoName(rawUsername)) return null

        val points = fields.optJSONObject("points")?.let {
            it.optString("integerValue").toIntOrNull() ?: it.optDouble("doubleValue", 0.0).toInt()
        } ?: 0
        val wins = fields.optJSONObject("wins")?.let {
            it.optString("integerValue").toIntOrNull() ?: it.optDouble("doubleValue", 0.0).toInt()
        } ?: 0
        val slips = fields.optJSONObject("slips")?.let {
            it.optString("integerValue").toIntOrNull() ?: it.optDouble("doubleValue", 0.0).toInt()
        } ?: 0
        val photo = fields.optJSONObject("photoBase64")?.optString("stringValue", "").orEmpty()
            .takeIf { it.startsWith("data:image/") && it.length <= MAX_PHOTO_CHARS }
            .orEmpty()
        val lastActive = fields.optJSONObject("lastActive")?.optString("stringValue", "").orEmpty()
            .ifBlank { fields.optJSONObject("date")?.optString("stringValue", "").orEmpty() }

        return GlobalLeaderboardEntry(
            id = idPart.ifBlank { safeDocId(rawUsername) },
            username = rawUsername,
            photoBase64 = photo,
            points = points.coerceAtLeast(0),
            wins = wins.coerceAtLeast(0),
            slips = slips.coerceAtLeast(0),
            lastActive = lastActive
        )
    }

    fun sortTop20(entries: List<GlobalLeaderboardEntry>): List<GlobalLeaderboardEntry> =
        entries
            .filter { it.username.length >= 2 && !isDemoName(it.username) }
            .sortedWith(
                compareByDescending<GlobalLeaderboardEntry> { it.points }
                    .thenByDescending { it.wins }
                    .thenBy { it.username.lowercase(Locale.US) }
            )
            .take(20)

    suspend fun fetchTop20(): Result<List<GlobalLeaderboardEntry>> = withContext(Dispatchers.IO) {
        runCatching {
            val (code, body) = httpRequest("$BASE_URL/leaderboard?pageSize=100", "GET")
            if (code !in 200..299) {
                throw IllegalStateException("Firestore HTTP $code")
            }
            val root = JSONObject(body)
            val docs = root.optJSONArray("documents")
            val entries = mutableListOf<GlobalLeaderboardEntry>()
            if (docs != null) {
                for (i in 0 until docs.length()) {
                    val obj = docs.optJSONObject(i) ?: continue
                    parseEntry(obj)?.let { entries.add(it) }
                }
            }
            sortTop20(entries)
        }
    }

    suspend fun uploadProfilePhoto(username: String, photoBase64: String): Result<Unit> =
        withContext(Dispatchers.IO) {
            runCatching {
                val docId = safeDocId(username)
                if (docId.length < 2 || isDemoName(docId)) throw IllegalArgumentException("Invalid username")
                if (!photoBase64.startsWith("data:image/") || photoBase64.length > MAX_PHOTO_CHARS) {
                    throw IllegalArgumentException("Photo must be <= 200KB")
                }
                val now = isoNow()
                val encodedId = URLEncoder.encode(docId, "UTF-8")
                val profileUrl =
                    "$BASE_URL/profiles/$encodedId?updateMask.fieldPaths=username&updateMask.fieldPaths=photoBase64&updateMask.fieldPaths=updatedAt"
                val profilePayload = JSONObject().apply {
                    put("fields", JSONObject().apply {
                        put("username", JSONObject().put("stringValue", username.trim().take(30)))
                        put("photoBase64", JSONObject().put("stringValue", photoBase64))
                        put("updatedAt", JSONObject().put("stringValue", now))
                    })
                }
                val (pCode, _) = httpRequest(profileUrl, "PATCH", profilePayload.toString())
                if (pCode !in 200..299) {
                    throw IllegalStateException("Profile upload failed ($pCode)")
                }

                // Also keep photoBase64 updated inside leaderboard doc
                upsertLeaderboard(
                    username = username,
                    addPoints = 0,
                    addWins = 0,
                    addSlips = 0,
                    photoBase64 = photoBase64
                ).getOrThrow()
                Unit
            }
        }

    suspend fun fetchProfilePhoto(username: String): String = withContext(Dispatchers.IO) {
        val docId = safeDocId(username)
        if (docId.isEmpty()) return@withContext ""
        runCatching {
            val encodedId = URLEncoder.encode(docId, "UTF-8")
            val (code, body) = httpRequest("$BASE_URL/profiles/$encodedId", "GET")
            if (code !in 200..299) return@runCatching ""
            val fields = JSONObject(body).optJSONObject("fields") ?: return@runCatching ""
            fields.optJSONObject("photoBase64")?.optString("stringValue", "").orEmpty()
                .takeIf { it.startsWith("data:image/") && it.length <= MAX_PHOTO_CHARS }
                .orEmpty()
        }.getOrDefault("")
    }

    suspend fun upsertLeaderboard(
        username: String,
        addPoints: Int,
        addWins: Int,
        addSlips: Int,
        photoBase64: String = ""
    ): Result<GlobalLeaderboardEntry> = withContext(Dispatchers.IO) {
        runCatching {
            val cleanName = username.trim().take(30)
            val docId = safeDocId(cleanName)
            if (docId.length < 2 || isDemoName(docId)) {
                throw IllegalArgumentException("Valid non-demo username required")
            }
            val encodedId = URLEncoder.encode(docId, "UTF-8")
            var prevPoints = 0
            var prevWins = 0
            var prevSlips = 0
            var prevPhoto = ""

            val (gCode, gBody) = httpRequest("$BASE_URL/leaderboard/$encodedId", "GET")
            if (gCode in 200..299) {
                parseEntry(JSONObject(gBody))?.let {
                    prevPoints = it.points
                    prevWins = it.wins
                    prevSlips = it.slips
                    prevPhoto = it.photoBase64
                }
            }

            val nextPoints = (prevPoints + addPoints.coerceIn(0, 5000)).coerceAtMost(10_000_000)
            val nextWins = (prevWins + addWins.coerceIn(0, 10)).coerceAtMost(100_000)
            val nextSlips = (prevSlips + addSlips.coerceIn(0, 20)).coerceAtMost(100_000)
            val finalPhoto = photoBase64.takeIf { it.startsWith("data:image/") && it.length <= MAX_PHOTO_CHARS }
                ?: prevPhoto
            val now = isoNow()

            val masks = mutableListOf("username", "points", "wins", "slips", "lastActive", "date")
            val fields = JSONObject().apply {
                put("username", JSONObject().put("stringValue", cleanName))
                put("points", JSONObject().put("integerValue", nextPoints.toString()))
                put("wins", JSONObject().put("integerValue", nextWins.toString()))
                put("slips", JSONObject().put("integerValue", nextSlips.toString()))
                put("lastActive", JSONObject().put("stringValue", now))
                put("date", JSONObject().put("stringValue", now))
                if (finalPhoto.isNotBlank()) {
                    put("photoBase64", JSONObject().put("stringValue", finalPhoto))
                    masks.add("photoBase64")
                }
            }
            val maskQuery = masks.joinToString("&") { "updateMask.fieldPaths=$it" }
            val payload = JSONObject().put("fields", fields).toString()
            val (pCode, _) = httpRequest("$BASE_URL/leaderboard/$encodedId?$maskQuery", "PATCH", payload)
            if (pCode !in 200..299) {
                throw IllegalStateException("Leaderboard update failed ($pCode)")
            }
            GlobalLeaderboardEntry(
                id = docId,
                username = cleanName,
                photoBase64 = finalPhoto,
                points = nextPoints,
                wins = nextWins,
                slips = nextSlips,
                lastActive = now
            )
        }
    }
}

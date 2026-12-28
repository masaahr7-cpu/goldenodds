package com.example.ui.auth

import android.app.Activity
import com.google.firebase.Firebase
import com.google.firebase.FirebaseException
import com.google.firebase.auth.ActionCodeSettings
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.PhoneAuthCredential
import com.google.firebase.auth.PhoneAuthOptions
import com.google.firebase.auth.PhoneAuthProvider
import com.google.firebase.auth.auth
import kotlinx.coroutines.tasks.await
import java.util.concurrent.TimeUnit

/**
 * White-label Phone (+255) OTP and Passwordless Email Link sign-in helpers.
 * Never exposes underlying provider names in user-facing messages.
 */
object OneAccountAuthHelper {

    const val EMAIL_LINK_CONTINUE_URL = "https://goldenodds.app/auth/email-link"

    fun normalizeTzPhone(raw: String): String {
        val digits = raw.replace(Regex("[^0-9+]"), "")
        return when {
            digits.startsWith("+255") -> digits
            digits.startsWith("255") && digits.length >= 11 -> "+$digits"
            digits.startsWith("0") && digits.length >= 10 -> "+255${digits.drop(1)}"
            digits.length == 9 -> "+255$digits"
            else -> digits
        }
    }

    fun isValidTzPhone(phone: String): Boolean {
        val normalized = normalizeTzPhone(phone)
        return normalized.matches(Regex("^\\+255[67][0-9]{8}$"))
    }

    fun startPhoneVerification(
        activity: Activity,
        rawPhone: String,
        onCodeSent: (verificationId: String) -> Unit,
        onAutoSignedIn: (FirebaseUser) -> Unit,
        onError: (String) -> Unit
    ) {
        val normalized = normalizeTzPhone(rawPhone)
        if (!isValidTzPhone(normalized)) {
            onError("Enter a valid Tanzania number, e.g. +255712345678")
            return
        }

        val auth = Firebase.auth
        val callbacks = object : PhoneAuthProvider.OnVerificationStateChangedCallbacks() {
            override fun onVerificationCompleted(credential: PhoneAuthCredential) {
                auth.signInWithCredential(credential)
                    .addOnSuccessListener { result ->
                        val user = result.user
                        if (user != null) onAutoSignedIn(user)
                        else onError("Could not complete sign-in. Please try again.")
                    }
                    .addOnFailureListener {
                        onError("Verification failed. Please request a new code.")
                    }
            }

            override fun onVerificationFailed(e: FirebaseException) {
                onError("Unable to send code right now. Check your number or use Quick Sign-In.")
            }

            override fun onCodeSent(
                verificationId: String,
                token: PhoneAuthProvider.ForceResendingToken
            ) {
                onCodeSent(verificationId)
            }
        }

        try {
            val options = PhoneAuthOptions.newBuilder(auth)
                .setPhoneNumber(normalized)
                .setTimeout(60L, TimeUnit.SECONDS)
                .setActivity(activity)
                .setCallbacks(callbacks)
                .build()
            PhoneAuthProvider.verifyPhoneNumber(options)
        } catch (_: Exception) {
            onError("Phone verification is temporarily unavailable. Use Quick Sign-In.")
        }
    }

    suspend fun confirmPhoneOtp(
        verificationId: String,
        code: String
    ): Result<FirebaseUser> {
        val cleanCode = code.trim()
        if (cleanCode.length != 6 || !cleanCode.all { it.isDigit() }) {
            return Result.failure(IllegalArgumentException("Enter the 6-digit code sent to your phone."))
        }
        return try {
            val credential = PhoneAuthProvider.getCredential(verificationId, cleanCode)
            val result = Firebase.auth.signInWithCredential(credential).await()
            val user = result.user
                ?: return Result.failure(IllegalStateException("Could not complete sign-in. Please try again."))
            Result.success(user)
        } catch (_: Exception) {
            Result.failure(IllegalArgumentException("Invalid or expired code. Please try again."))
        }
    }

    suspend fun sendEmailSignInLink(rawEmail: String): Result<Unit> {
        val email = rawEmail.trim().lowercase()
        if (!email.contains("@") || !email.contains(".") || email.length < 6) {
            return Result.failure(IllegalArgumentException("Enter a valid email address."))
        }
        return try {
            val settings = ActionCodeSettings.newBuilder()
                .setUrl(EMAIL_LINK_CONTINUE_URL)
                .setHandleCodeInApp(true)
                .setAndroidPackageName("com.aistudio.goldenodds.tzmgnk", false, null)
                .build()
            Firebase.auth.sendSignInLinkToEmail(email, settings).await()
            Result.success(Unit)
        } catch (_: Exception) {
            Result.failure(IllegalStateException("Could not send sign-in link right now. Use Quick Sign-In or try again."))
        }
    }

    suspend fun completeEmailSignInLink(email: String, link: String): Result<FirebaseUser> {
        val auth = Firebase.auth
        if (!auth.isSignInWithEmailLink(link)) {
            return Result.failure(IllegalArgumentException("Invalid sign-in link."))
        }
        return try {
            val result = auth.signInWithEmailLink(email.trim().lowercase(), link).await()
            val user = result.user
                ?: return Result.failure(IllegalStateException("Could not complete sign-in. Please try again."))
            Result.success(user)
        } catch (_: Exception) {
            Result.failure(IllegalArgumentException("Sign-in link expired or invalid. Please request a new one."))
        }
    }
}

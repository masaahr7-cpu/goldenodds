package com.example.ui.auth

import com.google.firebase.Firebase
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.UserProfileChangeRequest
import com.google.firebase.auth.auth
import kotlinx.coroutines.tasks.await

/**
 * Email + Password, Password Reset, and Email Link completion helpers.
 */
object OneAccountAuthHelper {

    suspend fun signInWithEmail(
        rawEmail: String,
        password: String
    ): Result<FirebaseUser> {
        val email = rawEmail.trim().lowercase()
        if (!isValidEmail(email)) {
            return Result.failure(IllegalArgumentException("Enter a valid email address."))
        }
        if (password.isEmpty()) {
            return Result.failure(IllegalArgumentException("Enter your password."))
        }
        return try {
            val result = Firebase.auth.signInWithEmailAndPassword(email, password).await()
            val user = result.user
                ?: return Result.failure(IllegalStateException("Could not complete sign-in. Please try again."))
            Result.success(user)
        } catch (e: Exception) {
            Result.failure(IllegalArgumentException(mapAuthError(e, isSignUp = false)))
        }
    }

    suspend fun registerWithEmail(
        rawName: String,
        rawEmail: String,
        password: String
    ): Result<FirebaseUser> {
        val name = rawName.trim()
        val email = rawEmail.trim().lowercase()
        if (name.length < 2) {
            return Result.failure(IllegalArgumentException("Enter your name (at least 2 characters)."))
        }
        if (!isValidEmail(email)) {
            return Result.failure(IllegalArgumentException("Enter a valid email address."))
        }
        if (password.length < 6) {
            return Result.failure(IllegalArgumentException("Password must be at least 6 characters."))
        }
        return try {
            val result = Firebase.auth.createUserWithEmailAndPassword(email, password).await()
            val user = result.user
                ?: return Result.failure(IllegalStateException("Could not create account. Please try again."))
            runCatching {
                val updates = UserProfileChangeRequest.Builder()
                    .setDisplayName(name)
                    .build()
                user.updateProfile(updates).await()
                user.reload().await()
            }
            // No email verification block: user is signed in immediately.
            Result.success(Firebase.auth.currentUser ?: user)
        } catch (e: Exception) {
            Result.failure(IllegalArgumentException(mapAuthError(e, isSignUp = true)))
        }
    }

    suspend fun sendPasswordReset(rawEmail: String): Result<Unit> {
        val email = rawEmail.trim().lowercase()
        if (!isValidEmail(email)) {
            return Result.failure(IllegalArgumentException("Enter your email address first to reset your password."))
        }
        return try {
            Firebase.auth.sendPasswordResetEmail(email).await()
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(IllegalArgumentException(mapAuthError(e, isSignUp = false)))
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
            Result.failure(IllegalArgumentException("Sign-in link expired or invalid. Please sign in with Email or Google."))
        }
    }

    private fun isValidEmail(email: String): Boolean {
        return email.length >= 6 && email.contains("@") && email.substringAfter("@").contains(".")
    }

    private const val EMAIL_DISABLED_MSG =
        "Email login haija-washwa kwenye Firebase. Mmiliki awashe Email/Password kwenye Firebase Console > Authentication > Sign-in method."

    internal fun isDisabledProviderError(e: Exception): Boolean {
        if (e is FirebaseAuthException && e.errorCode.equals("ERROR_OPERATION_NOT_ALLOWED", ignoreCase = true)) {
            return true
        }
        val msg = e.message.orEmpty().lowercase()
        return msg.contains("operation-not-allowed") ||
            msg.contains("operation is not allowed") ||
            msg.contains("sign-in provider is disabled") ||
            msg.contains("provider is disabled")
    }

    private fun mapAuthError(e: Exception, isSignUp: Boolean): String {
        if (isDisabledProviderError(e)) {
            return EMAIL_DISABLED_MSG
        }
        if (e is FirebaseNetworkException) {
            return "Network error. Check your internet connection and try again."
        }
        if (e is FirebaseAuthException) {
            return when (e.errorCode) {
                "ERROR_OPERATION_NOT_ALLOWED" -> EMAIL_DISABLED_MSG
                "ERROR_INVALID_EMAIL" -> "Enter a valid email address."
                "ERROR_WRONG_PASSWORD", "ERROR_INVALID_CREDENTIAL" ->
                    "Wrong email or password. Try again or tap Forgot?"
                "ERROR_USER_NOT_FOUND" ->
                    "No account found for that email. Tap Create Account."
                "ERROR_EMAIL_ALREADY_IN_USE" ->
                    "An account already exists for that email. Tap Login instead."
                "ERROR_WEAK_PASSWORD" ->
                    "Password is too weak. Use at least 6 characters."
                "ERROR_TOO_MANY_REQUESTS" ->
                    "Too many attempts. Please wait a moment and try again."
                "ERROR_USER_DISABLED" ->
                    "This account has been disabled."
                else -> e.localizedMessage ?: if (isSignUp) {
                    "Could not create account. Please try again."
                } else {
                    "Login failed. Check your details or use Continue with Google."
                }
            }
        }
        return e.localizedMessage ?: "Authentication failed. Please try again."
    }
}

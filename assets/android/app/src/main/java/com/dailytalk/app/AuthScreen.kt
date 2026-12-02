package com.dailytalk.app

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.UserProfileChangeRequest
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

fun authMessage(e: Exception): String {
    if (e is FirebaseNetworkException) return "No internet connection. Check your network and try again."
    val code = (e as? FirebaseAuthException)?.errorCode ?: ""
    return when (code) {
        "ERROR_INVALID_EMAIL" -> "That email address does not look right."
        "ERROR_USER_NOT_FOUND" -> "No account uses that email. Check it or tap Sign Up."
        "ERROR_WRONG_PASSWORD" -> "The password is wrong. Try again or tap Forgot password."
        "ERROR_INVALID_CREDENTIAL" -> "The email or password is wrong."
        "ERROR_EMAIL_ALREADY_IN_USE" -> "An account with that email already exists. Try signing in."
        "ERROR_WEAK_PASSWORD" -> "Choose a password with at least 6 characters."
        "ERROR_TOO_MANY_REQUESTS" -> "Too many tries. Wait a few minutes and try again."
        "ERROR_OPERATION_NOT_ALLOWED" -> "This sign-in method is switched off in Firebase. Turn on Email/Password in Authentication."
        else -> "Something went wrong. Please try again."
    }
}

@Composable
fun AuthScreen() {
    var mode by remember { mutableStateOf("in") } // in, up, reset
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var pw by remember { mutableStateOf("") }
    var show by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf("") }
    var info by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    fun submit() {
        err = ""; info = ""
        if (email.isBlank()) { err = "Please type your email address."; return }
        if (mode != "reset" && pw.isEmpty()) { err = "Please type your password."; return }
        if (mode == "up" && name.isBlank()) { err = "Please type your name."; return }
        busy = true
        scope.launch {
            try {
                val auth = FirebaseAuth.getInstance()
                when (mode) {
                    "in" -> auth.signInWithEmailAndPassword(email.trim(), pw).await()
                    "up" -> {
                        val r = auth.createUserWithEmailAndPassword(email.trim(), pw).await()
                        r.user?.updateProfile(UserProfileChangeRequest.Builder().setDisplayName(name.trim()).build())?.await()
                    }
                    else -> {
                        auth.sendPasswordResetEmail(email.trim()).await()
                        info = "If an account uses that email, a reset link is on its way. Check your spam folder too."
                    }
                }
            } catch (e: Exception) {
                err = authMessage(e)
            }
            busy = false
        }
    }

    Box(Modifier.fillMaxSize().statusBarsPadding().imePadding()) {
        Wave(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(120.dp))
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
        ) {
            Image(painterResource(R.drawable.logo_lockup), contentDescription = "Daily Talk. Small messages. Big connections.", modifier = Modifier.width(190.dp))
            Text(if (mode == "in") "Welcome Back!" else if (mode == "up") "Create your account" else "Reset password", fontSize = 26.sp, fontWeight = FontWeight.ExtraBold)
            Text(if (mode == "in") "Sign in to continue to Daily Talk" else if (mode == "up") "Join Daily Talk in a minute" else "We will email you a reset link", color = Muted)
            if (mode == "up") {
                OutlinedTextField(name, { name = it }, Modifier.fillMaxWidth(), label = { Text("Your name") }, singleLine = true,
                    leadingIcon = { Icon(Icons.Default.Person, null) }, shape = RoundedCornerShape(14.dp))
            }
            OutlinedTextField(email, { email = it }, Modifier.fillMaxWidth(), label = { Text("Email") }, singleLine = true,
                leadingIcon = { Icon(Icons.Default.Email, null) }, shape = RoundedCornerShape(14.dp),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email))
            if (mode != "reset") {
                OutlinedTextField(pw, { pw = it }, Modifier.fillMaxWidth(), label = { Text("Password") }, singleLine = true,
                    leadingIcon = { Icon(Icons.Default.Lock, null) }, shape = RoundedCornerShape(14.dp),
                    visualTransformation = if (show) VisualTransformation.None else PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    trailingIcon = { TextButton(onClick = { show = !show }) { Text(if (show) "Hide" else "Show", color = Orange) } })
            }
            if (err.isNotEmpty()) Text(err, color = Danger, textAlign = TextAlign.Center)
            if (info.isNotEmpty()) Text(info, color = Muted, textAlign = TextAlign.Center)
            Button(
                onClick = { submit() }, enabled = !busy, modifier = Modifier.fillMaxWidth().height(52.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Yellow, contentColor = Cocoa),
            ) { Text(if (mode == "in") "Sign In →" else if (mode == "up") "Create account →" else "Send reset link", fontWeight = FontWeight.ExtraBold) }
            if (mode == "in") TextButton(onClick = { mode = "reset"; err = "" }) { Text("Forgot password?", color = Orange, fontWeight = FontWeight.ExtraBold) }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(if (mode == "in") "Don't have an account? " else "Back to ")
                TextButton(onClick = { mode = if (mode == "in") "up" else "in"; err = ""; info = "" }) {
                    Text(if (mode == "in") "Sign Up" else "Sign In", color = Orange, fontWeight = FontWeight.ExtraBold)
                }
            }
            Text("Google sign-in is available on the website.", color = Muted, fontSize = 12.sp, style = MaterialTheme.typography.bodySmall)
            Box(Modifier.height(80.dp))
        }
    }
}

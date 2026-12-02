package com.dailytalk.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.Image
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { DailyTalkTheme { AppRoot() } }
    }
}

@Composable
fun AppRoot() {
    val auth = remember { FirebaseAuth.getInstance() }
    var user by remember { mutableStateOf<FirebaseUser?>(auth.currentUser) }
    DisposableEffect(Unit) {
        val l = FirebaseAuth.AuthStateListener { user = it.currentUser }
        auth.addAuthStateListener(l)
        onDispose { auth.removeAuthStateListener(l) }
    }
    val u = user
    if (u == null) AuthScreen() else SignedIn(u)
}

@Composable
fun SignedIn(user: FirebaseUser) {
    var me by remember(user.uid) { mutableStateOf<Profile?>(null) }
    var error by remember(user.uid) { mutableStateOf("") }
    var tries by remember(user.uid) { mutableStateOf(0) }
    LaunchedEffect(user.uid, tries) {
        error = ""
        try {
            me = Repo.ensureProfile(user)
        } catch (e: Exception) {
            val m = e.message ?: ""
            error = if (m.contains("ermission", ignoreCase = true)) "The database refused access. Publish database.rules.json in Firebase (see the README)."
            else m.ifBlank { "Could not load your account." }
        }
    }
    val p = me
    if (p != null) {
        MainScreen(p, user)
    } else {
        Box(Modifier.fillMaxSize().statusBarsPadding(), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.padding(24.dp)) {
                Image(painterResource(R.drawable.logo_icon), contentDescription = null, modifier = Modifier.size(96.dp))
                if (error.isEmpty()) Text("Setting up your account…")
                else {
                    Text(error, color = Danger, textAlign = TextAlign.Center)
                    Button(onClick = { tries++ }, colors = ButtonDefaults.buttonColors()) { Text("Try again") }
                    OutlinedButton(onClick = { FirebaseAuth.getInstance().signOut() }) { Text("Log out") }
                }
            }
        }
    }
}

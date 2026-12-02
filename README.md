# Daily Talk

*Small messages. Big connections.*

Daily Talk is a messaging app with two parts that share one backend: a **website** (React + Vite) and a **native Android app** (Kotlin + Jetpack Compose). An account made on one works on the other. Everything runs on free services. No credit card is needed.

> **Read this first.** This code was written without being able to run it. I could check file syntax, JSON and YAML, but I **could not** run npm, Gradle, the Firebase emulator or any test. Your first GitHub run may show errors. That is normal. See [Section 7](#7-something-went-red) for how to fix them with Claude.

---

## 1. Checklist

- [ ] Unzip `Dailytalk.zip` and upload **the contents** to your GitHub repository. Keep the hidden `.github` folder.
- [ ] Create a Firebase project (Section 2). **No credit card.**
- [ ] Turn on Email/Password (and Google) sign-in.
- [ ] Create a **Realtime Database** and publish `database.rules.json`.
- [ ] Register a **Web app** and an **Android app** (`com.dailytalk.app`) in Firebase.
- [ ] Add the GitHub Variables and Secrets (Section 3).
- [ ] Turn on GitHub Pages, run the **Website** workflow (Section 4).
- [ ] Add your Pages address to Firebase **Authorized domains**.
- [ ] Run the **Android** workflow and download the APK.
- [ ] Test with two accounts (Section 5).
- [ ] Edit `.github/CODEOWNERS` and put your GitHub username in it.
- [ ] Protect your repository (Section 9).

---

## 2. Firebase (accounts and database)

Use only **Authentication** and **Realtime Database**. Do **not** use Firestore or Storage. They ask for a credit card.

Firebase menus change names often. If you cannot find something, use the search box at the top of the console.

1. Go to **console.firebase.google.com** and sign in with a Google account.
2. Click **Create a project** (or **Add project**). Name it `dailytalk`. You can turn Google Analytics off. Click **Create**.
3. **Email/Password sign-in:** open **Authentication** (it may be under **Security**). Click **Get started**, then **Sign-in method**, then **Email/Password**, switch **Enable** on, and **Save**.
4. **Google sign-in (website):** in the same **Sign-in method** list click **Google**, switch it on, pick a support email, and **Save**.
5. **Realtime Database:** open **Realtime Database** (it may be under **Databases & Storage**). Click **Create Database**.
   - Only three locations exist: **United States, Belgium, Singapore**. **Singapore** is the closest to India.
   - Choose **Start in locked mode**. Click **Enable**.
   - Copy the **Database URL** at the top of the Data tab. It looks like `https://dailytalk-xxxx-default-rtdb.asia-southeast1.firebasedatabase.app`.
6. **Publish the rules:** open the **Rules** tab. Delete everything in the box. Open `database.rules.json` from this project, copy **all** of it, paste it in, and click **Publish**.
7. **Register the Web app:** click the gear icon, **Project settings**, **General**. Under **Your apps** click the **`</>`** (Web) icon. Name it `Daily Talk Web`. Do **not** tick Firebase Hosting. Click **Register app**. You will see a block of settings (`apiKey`, `authDomain`...). Keep that page open for Section 3.
8. **Register the Android app:** in **Your apps** click **Add app**, then the Android icon. Package name: **`com.dailytalk.app`**. Click **Register app**. You can skip the `google-services.json` download. You do not need that file. Only note the **App ID** (it looks like `1:1234567890:android:abc123...`).
9. **Authorized domains:** go to **Authentication**, **Settings**, **Authorized domains**, click **Add domain**, and add `YOURNAME.github.io` (your GitHub username in lowercase). Without this, Google sign-in on the website is refused.

---

## 3. GitHub settings (Variables and Secrets)

In your repository open **Settings**, **Secrets and variables**, **Actions**. There are two tabs: **Secrets** and **Variables**. Click **New repository variable** (or **New repository secret**). Each setting has two boxes: **Name** and **Value**. **The Name goes in the Name box and the Value in the Value box. Do not paste them together.**

The workflows read each setting from **either** tab, so it does not matter if you mix them up. Names must be typed exactly, in capitals.

### Required

| Name | Value (where to find it) |
|---|---|
| `VITE_FIREBASE_API_KEY` | `apiKey` from the Web app settings (Step 7) |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain`, like `dailytalk-xxxx.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` |
| `VITE_FIREBASE_DATABASE_URL` | The Database URL from Step 5. If the Web settings do not show `databaseURL`, use the one from the Realtime Database page |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `VITE_FIREBASE_APP_ID` | `appId` of the **Web** app (contains `:web:`) |
| `FIREBASE_PROJECT_ID` | Same as `projectId` |
| `FIREBASE_DATABASE_URL` | Same Database URL |
| `FIREBASE_API_KEY` | Same value as `apiKey` (Project settings, General, **Web API Key**) |
| `FIREBASE_APP_ID` | The **Android** app's App ID from Step 8 (contains `:android:`) |
| `DEPLOY_PAGES` | Type `true` |

(`FIREBASE_API_KEY` and `FIREBASE_APP_ID` are put in **Secrets** by habit. Variables work too.)

### Optional

| Name | Value |
|---|---|
| `VITE_GIPHY_API_KEY` and `GIPHY_API_KEY` | Your Giphy key (Section 6). Same value in both |
| `VITE_UPLOAD_URL` and `UPLOAD_URL` | Address of your upload proxy (Section 6) |
| `VITE_MAX_UPLOAD_MB` and `MAX_UPLOAD_MB` | Biggest upload in MB. Default 200 |
| `VITE_TURN_URL`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL` | TURN server for calls (Section 6) |
| `VITE_APP_DOWNLOAD_URL` | Link to your APK, shown to Android phone browsers |

### Copy-ready blocks

Names (paste one per Name box):

```
VITE_FIREBASE_API_KEY
```
```
VITE_FIREBASE_AUTH_DOMAIN
```
```
VITE_FIREBASE_PROJECT_ID
```
```
VITE_FIREBASE_DATABASE_URL
```
```
VITE_FIREBASE_MESSAGING_SENDER_ID
```
```
VITE_FIREBASE_APP_ID
```
```
FIREBASE_PROJECT_ID
```
```
FIREBASE_DATABASE_URL
```
```
FIREBASE_API_KEY
```
```
FIREBASE_APP_ID
```
```
DEPLOY_PAGES
```

Values you type yourself (paste the one that is yours into the Value box):

```
true
```
```
https://YOUR-PROJECT-default-rtdb.asia-southeast1.firebasedatabase.app
```
```
YOUR-PROJECT.firebaseapp.com
```
```
YOUR-PROJECT-ID
```

---

## 4. Turn on the website and build the apps

1. Repository **Settings**, **Pages**. Under **Build and deployment**, **Source**, choose **GitHub Actions**.
2. Open the **Actions** tab, choose **Website** on the left, click **Run workflow**. Wait for the green tick (a few minutes).
3. Your site is at `https://YOURNAME.github.io/REPOSITORY-NAME/`. Open it, create an account, and check you see **My No. ...** as the first chat.
4. Choose **Android** in the Actions tab, click **Run workflow**. When it finishes, open the run and download **`Dailytalk-debug-apk`** from **Artifacts** at the bottom. Unzip it.
5. Send `app-debug.apk` to your phone and open it. Android will ask you to allow installing from that source. Allow it once. This is a debug build, not a Play Store build.

The Android app is built with a fixed debug key, so its fingerprint stays the same on every build.

---

## 5. Test plan (two accounts)

Use two browsers (or one browser and your phone). Call them **A** and **B**.

1. Create account A and account B. Each shows a 10-digit number in the Account dialog (tap your picture at the top left). Write both down.
2. **Self chat:** in A open **My No. ...**. Send a note. Confirm B cannot see it and there are no call buttons.
3. **Wrong number:** in A tap Add, Add a chat, type `1000000000`. You should see a clear "no account" error.
4. **Chat:** in A add B's number and send "hello". B should see it and an unread badge. After B opens it, A's tick turns blue (two ticks).
5. **Rename:** in B open the three-dot menu on A's chat, Rename contact, and save a name. The list shows the name instead of the number.
6. **Media:** in A tap **+**, pick a photo and a short video. Accept the one-time warning. Both should appear in B's chat.
7. **Voice:** tap the microphone, speak, tap Send. B can play it.
8. **GIF and emoji:** send a GIF (needs the Giphy key) and a few emojis (including a skin-tone one and a flag).
9. **Failed send:** turn off the internet, send a message. It must show "Not sent" with **Retry** (never a normal tick). Turn the internet on and tap Retry.
10. **Delete conversation:** in A delete the chat with B. It disappears for A only. Send from B. It comes back for A.
11. **Group:** in A tap Add, Add a group, name it, add B's number. B can rename? It must be refused (only admins). A renames it successfully.
12. **Status:** in A post a text status and then a status with 3 photos and a caption on each. B sees them in the Status tab. A sees a view count. A deletes one.
13. **Call (website only):** A calls B. B sees the incoming screen, accepts, and both can hear. Try mute, camera off, and end.
14. **Wide screen:** open the site on a computer. The chat list is on the left and the chat on the right.
15. **Log out** from the home screen and from Settings. Both ask first.

---

## 6. Optional extras

**Giphy key (GIFs).** Go to **developers.giphy.com**, log in, **Create an App**, choose **API** (not SDK), and copy the **API Key**. Add it as `VITE_GIPHY_API_KEY` and `GIPHY_API_KEY`. New keys start with a low request limit. That is fine for testing.

**Upload proxy.** Photos, videos and voice go straight from the app to **catbox.moe**. I could not check whether catbox allows uploads from a browser page (CORS). If uploads fail on the website with a "Check your internet" message, deploy `worker/catbox-proxy.js` for free on **workers.cloudflare.com** (Workers & Pages, Create, Hello World, paste the file, Deploy). Optional: add a worker variable `ALLOWED_ORIGIN` set to `https://YOURNAME.github.io`. Then set `VITE_UPLOAD_URL` (and `UPLOAD_URL` for Android) to the worker address and run the workflows again.

**TURN server (calls).** Calls use free public STUN servers. Some networks (mobile data, strict Wi-Fi) need a TURN server. Add `VITE_TURN_URL` (like `turn:your-server:3478`), `VITE_TURN_USERNAME` and `VITE_TURN_CREDENTIAL`. Free TURN plans exist on some sites. I have not tested any.

**App download link.** Upload the APK somewhere you control and put its address in `VITE_APP_DOWNLOAD_URL`. Android phone browsers then see a one-time "the Android app works better" message with that link.

**Google sign-in on Android (not included).** The Android app signs in with email and password only. Google sign-in on Android needs your app's SHA-1 fingerprint registered in Firebase and a Web client ID. If you want it, ask Claude to add it. The fixed debug key in `android/app/debug.keystore` makes that possible.

---

## 7. Something went red

1. Open the red run in the **Actions** tab. Scroll to the top of the run page to the **Summary**. It names the missing setting or lists the first errors.
2. Copy the error text and send it to Claude with the words "Fix this error in my Daily Talk project".

| What you see | What it means | Fix |
|---|---|---|
| "Missing settings: VITE_..." | A Variable or Secret is not set | Add it exactly as written in Section 3 |
| Website run is green but the page is blank | A Firebase setting is wrong or empty | Re-check each value; open the browser console (F12) |
| Page shows 404 | Pages is not on | Settings, Pages, Source: **GitHub Actions** |
| "auth/unauthorized-domain" | Domain not allowed | Add `YOURNAME.github.io` to Authorized domains (Step 9) |
| "The database refused access" | Rules not published | Re-paste `database.rules.json` and click **Publish** |
| Sign-in method error | Email/Password is off | Authentication, Sign-in method, enable it |
| Upload fails on the website | Browser blocks catbox | Use the upload proxy (Section 6) |
| GIF panel says "not set up" | No Giphy key | Add `VITE_GIPHY_API_KEY` (Section 6) |
| Android run: `e: ...` lines | Kotlin code error | Send the summary lines to Claude |
| Android run: SDK or license error | Setup hiccup | Run the workflow again; if it repeats, send the summary to Claude |
| Calls stay on "Connecting" | Network blocks direct calls | Add a TURN server (Section 6) |
| "Repository cannot be checked out" | A file with a broken name was uploaded | Run **Cleanup junk files** in the Actions tab |
| Android install says "App not installed" | An older copy has a different key | Uninstall the old copy and install again |

The type-check, lint and unit-test steps are **non-blocking** on purpose. The website only fails if `vite build` fails.

---

## 8. Honest limits

- **No push notifications when the app is closed.** Alerts only appear while Daily Talk is running. Real push needs a server and is not included.
- **Calls are one-to-one only** (no group calls), and **only on the website**. The Android app has no calls yet.
- **Photos, videos and voice are public links** on catbox.moe and **cannot be deleted**. Anyone with a link can open the file. The app warns you once.
- **About 100 simultaneous connections** on the free Firebase database plan.
- **No end-to-end encryption.** Chats are protected by the database rules, but the database owner can read them.
- **No block button.**
- **A deleted account frees its number**, so it could be given to someone else later.
- **Statuses** are hidden after 24 hours by the rules. Old files on catbox stay online.
- **Android app differences:** email sign-in only, photos and videos from the gallery only (no camera button), videos open in your phone's video player, status photos show in a list with a caption box for each one, and tablets get the two-panel layout.
- Emoji list stops at Unicode Emoji 15.1 so older phones do not show empty boxes. On Windows, Chrome shows country flags as two letters. That is a Windows limit, not a bug.
- **Untested.** The code, the rules and the workflows have never been run. Expect to fix a few errors.

---

## 9. Protecting the repository

I am an AI, not a lawyer. `LICENSE` is an **All Rights Reserved** notice. Ask a lawyer if it matters to you.

1. **Put your name in CODEOWNERS.** Open `.github/CODEOWNERS` and replace `YOUR-GITHUB-USERNAME` with your username.
2. **Invite collaborators.** Repository **Settings**, **Collaborators** (under Access), **Add people**. Only people you add can edit.
3. **Turn off Issues, Discussions and Wikis.** Settings, **General**, scroll to **Features**. Untick **Wikis**, **Issues** and **Discussions**.
4. **Limit pull requests.** In Settings, General, **Features** (or **Pull Requests**), set pull requests to **collaborators only**, or turn them off if your page offers that. GitHub moves this setting around, so look for the pull request options on that page.
5. **Protect the main branch.** Settings, **Rules**, **Rulesets**, **New ruleset**, **New branch ruleset**. Name it `protect main`. Set **Enforcement status** to **Active**. Under **Target branches** click **Add target**, **Include default branch**. Tick **Restrict deletions** and **Block force pushes**. Tick **Require a pull request before merging** if you want a review step. Click **Create**.

What these cannot do:

- On a **public** repository **anyone can still read the code**, and GitHub's terms **allow forking**. A licence is a legal notice, not a lock.
- A **private** repository needs a **paid GitHub plan to use GitHub Pages**. If you want it private, host the website free on another service such as Cloudflare Pages or Netlify, and keep using GitHub Actions to build.

---

## 10. What is in this project

- `web/`: the website (React 18, TypeScript, Vite). It is an ordinary website, not a PWA.
- `android/`: the native Android app (Kotlin, Jetpack Compose). It is not a WebView.
- `database.rules.json` and `firebase.json`: the security rules.
- `rules-tests/`: tests for the rules (they need the Firebase emulator, which runs in the workflow).
- `worker/catbox-proxy.js`: optional upload proxy.
- `scripts/build_emojis.py` and `scripts/emoji-test.txt`: rebuild the emoji lists from the official Unicode file.
- `.github/workflows/`: `web.yml`, `android.yml`, `cleanup-junk-files.yml`.
- `assets/logo/`: logo files (icon, square icon, lockup).

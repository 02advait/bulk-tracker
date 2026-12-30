# Bulk tracker

A personal web app: food quest, workout quest and levels. It needs no server.
Your data is saved on your phone and, after you sign in, in your own Google Drive. It is never saved in this repository.

## Part 1: put it online (GitHub Pages)

1. On GitHub, create a new repository called `bulk-tracker`. Make it **Public** (GitHub Pages needs that on a free account).
2. Open **Add file > Upload files**. Drag in **all the files inside this folder**, not the folder itself, then press **Commit changes**.
3. Open **Settings > Pages**. Under **Source** choose **Deploy from a branch**. Choose branch **main** and folder **/ (root)**, then **Save**.
4. Wait a minute or two and reload that page. It shows your link: `https://YOUR-USERNAME.github.io/bulk-tracker/`
5. Open the link in Chrome on your phone. Tap the three dots, then **Add to Home screen** or **Install app**.

The app already works now, saving on your phone only.

## Part 2: connect Google Drive

Use your personal Google account. Google sometimes renames buttons, so look for the closest match.

1. Open https://console.cloud.google.com and create a project called `Bulk tracker`.
2. Search for **Google Drive API** at the top, open it and press **Enable**.
3. Open **Google Auth Platform** and press **Get started**. App name: `Bulk tracker`. Enter your email where asked. Audience: **External**.
4. Under **Audience**, press **Publish app**. If you would rather keep it in testing, add your own Gmail under **Test users**.
5. Under **Clients**, press **Create client**. Application type: **Web application**.
6. Under **Authorized JavaScript origins**, add `https://YOUR-USERNAME.github.io` (no `/bulk-tracker`, no slash at the end). Leave redirect URIs empty. Press **Create**.
7. Copy the **Client ID**. It ends in `.apps.googleusercontent.com`. You do not need the client secret, so never upload it.
8. On GitHub, open `config.js`, press the pencil, paste the Client ID between the quotes and commit:
   `const GOOGLE_CLIENT_ID = "1234-abc.apps.googleusercontent.com";`
9. Wait a few minutes, reopen the app, then **Menu > Me > Sign in with Google**. Allow the Drive permission.
10. Check that a **Bulk Tracker** folder has appeared in your Drive.

The app can open only the files it created itself, not the rest of your Drive.

## Moving data from the old app

In the old app: **Me > Export file**. In this app: **Me > Backup file > Restore**, and choose that file.

## Updating the app

Upload the changed files over the old ones on GitHub. Keep the same repository name and link, and your data stays.
**Do not replace `config.js`**, because it holds your Client ID.

## Good to know

- Friends can use the same link. Each person signs in with their own Gmail, and their data goes only into their own Drive.
- Two people can share one phone: sign out in **Me**, then the other person signs in. Each Gmail's data is kept apart.
- **Me > Start again** resets your progress, or everything. It also clears the synced copy, but exercise images already in Drive stay there.
- A Google sign-in lasts about an hour. After that, tap **Sync** when the app shows it. Logging works without it.
- If the same day is changed on two devices before they sync, the newest change to that day is kept.
- Adding an exercise to a day you already finished lowers that day's XP until you do it.
- Do not edit the files in the Drive folder by hand.

Fonts: Barlow and Rajdhani, SIL Open Font License (see FONT-LICENSES.txt).

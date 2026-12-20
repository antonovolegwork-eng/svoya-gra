# Своя гра

A Jeopardy-style quiz game for a group. The **host** runs the game on a laptop or TV, and **players** join from their phones with a 4-letter room code and press a big buzzer.

- **Host → Створення (Create):** make question sets with **1, 2 or 3 rounds**: 6 categories × 5 questions per round (round 1: 200–1000, round 2: double, 400–2000, round 3: triple, 600–3000), plus an optional **final round with bets**, each question and answer with optional **photo or video**. Includes a demo set and JSON import/export.
- **Host → Гра (Play):** create a room, see players join live, open questions, run the buzz and answer timers, and mark answers **+ Правильно** or **− Неправильно**. The host's main screen never shows answers, so you can share it on a call or a TV; the answers are in the **🎛 Пульт ведучого** (host control panel), in a separate window or on your phone.
- **Player:** enter the room code and a name, pick one of 10 animal avatars, then see the question, the timer, the scores and a big buzzer (the space bar works too). The avatar appears on the scoreboard, on the buzzer and on the host's screen when that player answers.
- **Scores** count up or down when they change, with a small +600 / −600 badge, and players slide into their new place when someone overtakes. The results screen counts everyone's score up from zero and ends with confetti.
- **Host account:** sets are saved in the browser at first. Click **Увійти через Google** (Sign in with Google) on the sets screen and they're kept in your Google account, so you see the same sets on any laptop where you sign in.
- **Interface language:** Ukrainian or English, switched with **Укр / Eng** in the top right corner. Only the buttons and messages change: questions, answers, category names and player names stay exactly as they were typed.

Built with React + Vite + TypeScript, Firebase Realtime Database with anonymous sign-in (and Google sign-in for hosts), and hosted on Vercel.

---

## Setup guide (no terminal needed)

You need three free accounts: **Google** (for Firebase), **GitHub** (you already have one) and **Vercel**. It takes about 15 minutes.

### Step 1: Create a Firebase project

1. Go to <https://console.firebase.google.com> and sign in with your Google account.
2. Click **Create a project** (or **Add project**).
3. Name it, e.g. `svoya-gra`, and click **Continue**.
4. Google Analytics isn't needed. Switch it off and click **Create project**, then **Continue**.

### Step 2: Turn on anonymous and Google sign-in

Anonymous sign-in gives every browser an invisible ID, so players never have to register. Google sign-in lets the host keep their question sets in their account and open them on any computer.

1. In the left menu, open **Build → Authentication** and click **Get started**.
2. Open the **Sign-in method** tab.
3. Click **Anonymous**, switch on **Enable** and click **Save**.
4. Click **Add new provider → Google**, switch on **Enable**, choose your email under **Support email for project** and click **Save**.

You'll come back here once more in Step 6 to allow sign-in from your Vercel address.

### Step 3: Create the Realtime Database and add the security rules

1. In the left menu, open **Build → Realtime Database** and click **Create Database**.
2. Location: choose **Belgium (europe-west1)**, the closest to Ukraine. Click **Next**.
3. Choose **Start in locked mode** and click **Enable**.
4. Open the **Rules** tab at the top.
5. Delete everything in the editor. Then open [`database.rules.json`](database.rules.json) in this repository on GitHub, copy all of it and paste it in.
6. Click **Publish**.

These rules stop players from cheating. Players can't change their own score, see the answers, buzz before the buzzers open, or take over someone else's room.

### Step 4: Get your Firebase settings

1. Click the **gear icon ⚙** next to "Project Overview" (top left) and choose **Project settings**.
2. In the **General** tab, scroll down to **Your apps** and click the **`</>`** (Web) icon.
3. Nickname: `svoya-gra`. **Don't** tick "Firebase Hosting". Click **Register app**.
4. You'll see code with a `firebaseConfig` block like this:

   ```js
   const firebaseConfig = {
     apiKey: "AIza...",
     authDomain: "svoya-gra-xxxx.firebaseapp.com",
     databaseURL: "https://svoya-gra-xxxx-default-rtdb.europe-west1.firebasedatabase.app",
     projectId: "svoya-gra-xxxx",
     storageBucket: "...",
     messagingSenderId: "...",
     appId: "1:123...:web:abc..."
   };
   ```

   Keep this page open, because you'll copy 5 of these values in Step 6. If `databaseURL` is missing, copy the URL shown at the top of the **Realtime Database → Data** tab (it starts with `https://` and ends with `firebasedatabase.app` or `firebaseio.com`).

> These values aren't passwords. Every Firebase web app sends them to the browser. Your data is protected by the rules from Step 3.

### Step 5: Put the code on the `main` branch

Vercel publishes the `main` branch. The code is on the branch `claude/bold-fermi-jpbz8l` for now, so merge it on the GitHub website:

1. Open your repository on GitHub: `github.com/antonovolegwork-eng/svoya-gra`.
2. If you see a yellow bar saying **"claude/bold-fermi-jpbz8l had recent pushes"**, click **Compare & pull request**. Otherwise, open the **Pull requests** tab → **New pull request** → set *compare* to `claude/bold-fermi-jpbz8l`.
3. Click **Create pull request**, then **Merge pull request** → **Confirm merge**.

### Step 6: Deploy on Vercel

1. Go to <https://vercel.com/signup> and choose **Continue with GitHub**.
2. Click **Add New… → Project**.
3. Find `svoya-gra` in the list and click **Import**. If it isn't listed, click **Adjust GitHub App Permissions** and give Vercel access to the repository.
4. **Framework Preset** should say **Vite**. Leave the build settings as they are.
5. Open **Environment Variables** and add these 5, one at a time (Key on the left, Value on the right, without quotes):

   | Key | Value from Step 4 |
   |---|---|
   | `VITE_FIREBASE_API_KEY` | `apiKey` |
   | `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
   | `VITE_FIREBASE_DATABASE_URL` | `databaseURL` |
   | `VITE_FIREBASE_PROJECT_ID` | `projectId` |
   | `VITE_FIREBASE_APP_ID` | `appId` |

6. Click **Deploy** and wait about a minute. 🎉 You'll get a link like `https://svoya-gra-xxxx.vercel.app`.
7. Allow Google sign-in from that address: in Firebase open **Build → Authentication → Settings → Authorized domains**, click **Add domain**, paste the address without `https://` (e.g. `svoya-gra-xxxx.vercel.app`) and click **Add**. If you later add your own domain in Vercel, add it here too.

From now on, every change merged into `main` on GitHub is published automatically.

### Step 7: Play

1. **Host:** open the site on a laptop (connect it to a TV if you can) → **Я ведучий** → **Демо-набір** to try it, or **+ Новий набір** to write your own questions → **Зберегти**.
2. Go to **Гра**, choose the set and timers, and click **Створити кімнату**. A big room code appears.
3. **Players:** scan the QR code on the host's screen, or open the same site on their phones → **Я гравець** → type the code and their name, and pick an avatar. They appear on the host's screen right away.
4. Host: **Почати гру** → click a cell on the board. The buzzers are live right away, so a player who already knows the answer can press while you are still reading. When you finish reading, click **⏱ Запустити таймер**: the buzz countdown only starts then.
5. The first player to press the buzzer answers out loud. The host clicks **+ Правильно** (they gain the points) or **− Неправильно** (they lose the points, and the buzzers reopen for everyone else with the countdown already running).
6. If the buzz timer runs out with nobody pressing, the answer is shown automatically. Click **До табло** to return to the board, and **Завершити гру** to show the final standings.

**Sharing your screen: the host control panel (🎛 Пульт ведучого)**

The main host screen never shows the answers, so it's safe to share with players. To see the answers, open the control panel from the right-hand sidebar. These buttons are only shown in the lobby, before you click **Почати гру**, so set up the panel first:

- **🪟 Відкрити в окремому вікні:** opens the panel in a separate window on your computer. Only use this if you share just the game tab or window, not your whole screen.
- **📱 Пульт на телефоні:** shows a QR code. Scan it with your phone camera and the panel opens on your phone. This is the safest option, and you can run the whole game from your phone. ⚠ Don't let players see the QR code, because it unlocks the answers. Open it and hide it again before you start sharing.

The panel shows the answer (with its photo or video) and has all the same buttons: picking questions, opening the buzzers, + / −, and so on. Keep the main host screen open during the game, because it's the one that runs the timers.

**Changing a question's value**

In the editor, drag a question by its **⠿** handle (under the points) and drop it on another row, or use the small **▲ ▼** buttons. The question moves there with its answer, photo or video, and takes that row's value. The other questions shift to make room.

**More rounds**

- In the editor, click **+ Додати 2-й раунд** to add a second round with 6 more categories, worth double points (400–2000). Once there is a round 2, **+ Додати 3-й раунд** adds a third, worth triple points (600–3000). Switch between rounds with the **Раунд 1** / **Раунд 2** / **Раунд 3** tabs. The last round has a delete button.
- When you create a room, choose how many of the set's rounds to play.
- During the game, a **Раунд 1** / **Раунд 2** / **Раунд 3** badge shows which round you're in. When you're done with a round, click **▶ Раунд 2** (or **▶ Раунд 3**) under the board. Scores carry over.

**Final round with bets**

- In the editor, click **+ Додати фінал зі ставками** and fill in the final's category (theme), one question and its answer (photo or video work too).
- When you create a room, tick **Зіграти фінал зі ставками**. After the last round, click **▶ Фінал** under the board.
- Players see only the category and bet any amount from 0 up to their points (players with 0 or less bet 0). Nobody sees the others' bets: the host's screen only shows who has bet.
- Click **Закрити ставки й показати питання**. Bets are now locked and players have **45 seconds** to type their answer on their phone.
- Click **Показувати відповіді**. One by one, lowest score first, show each player's answer with their bet and click **+ Правильно** (bet added) or **− Неправильно** (bet taken away). Then show the correct answer and the results.
- The final needs the latest [`database.rules.json`](database.rules.json): paste it into Realtime Database → Rules and click **Publish**.

**Tips**

- **Language:** each browser remembers its own choice of **Укр / Eng**, so the host and every player can use different languages in the same game. New sets, and the demo set, start in the language you're using when you create them; after that they're your content and don't change when you switch.
- If a score is wrong, the host can click it in the sidebar and type the correct number.
- If the host refreshes the page, go to **Гра → Повернутися** to get back into the room. Players who refresh rejoin automatically.
- **Your sets on any computer:** until you sign in, sets are tied to the browser you made them in. Click **Увійти через Google** on the sets screen to keep them in your Google account: sets you already made stay, and when you sign in on another laptop you see the same list. If you made sets in that second browser before signing in, they're added to your account too. **Вийти** (Sign out) hides your sets on that browser until you sign in again. Players never need to sign in.
- **Експорт** saves a set as a `.json` file, as a backup or to give to someone else, and **Імпорт .json** loads one.
- **Photos and videos:** under each question and answer, click **📷 Фото** to upload a picture (it's shrunk automatically and stored for free in the database), or **🔗 Посилання** to paste a link. A YouTube link (you can add a start time like `?t=45`) or a link to an `.mp4` file becomes a video player; any other link is shown as a picture. The question's media appears for everyone when the question opens, and the answer's media appears when the answer is revealed. Before that, only the host sees a small preview of it.
- Each question has two timers: the buzz timer (default 10 s, how long players have to press) and the answer timer (default 15 s). When the answer timer runs out, the host still decides with + or −.

---

## Troubleshooting

| What you see | Fix |
|---|---|
| "Firebase ще не налаштовано" / "Firebase isn’t set up yet" | The environment variables are missing. In Vercel open **Settings → Environment Variables**, check the 5 keys, then **Deployments → ⋯ → Redeploy**. |
| "Анонімний вхід вимкнено" / "Anonymous sign-in is turned off" | Redo Step 2. |
| "Вхід через Google вимкнено" / "Google sign-in is turned off" | Redo Step 2, point 4. |
| "Firebase не дозволяє вхід з адреси…" / "Firebase doesn’t allow sign-in from…" | Add the site's address to **Authentication → Settings → Authorized domains** (Step 6, point 7). |
| The Google sign-in window doesn't open | The browser blocked the pop-up. Allow pop-ups for the site and click the button again. |
| "Permission denied" / "Помилка доступу" / "Can’t access the database" | The rules weren't published. Redo Step 3, steps 4–6. |
| Players all get random avatars instead of the ones they picked | The database rules are from before avatars. Paste the latest [`database.rules.json`](database.rules.json) into Realtime Database → Rules and click **Publish**. The game works either way. |
| Photo upload fails with "Permission denied" | The rules are from an older version. Paste the latest [`database.rules.json`](database.rules.json) into Realtime Database → Rules and click **Publish**. |
| Stuck on "Підключення…" / "Connecting…" | `VITE_FIREBASE_DATABASE_URL` is wrong. Copy it again from Realtime Database → Data. |
| "Кімнату з таким кодом не знайдено" / "There’s no room with this code" | Check the code, or the host closed the room. |

The free Firebase plan (Spark) allows 100 people connected at once, which is plenty for a party.

---

## Running it on your own computer (optional, for developers)

Install [Node.js](https://nodejs.org) (LTS) and [Git](https://git-scm.com), then run these in a terminal:

```bash
git clone https://github.com/antonovolegwork-eng/svoya-gra.git
```

```bash
cd svoya-gra
```

```bash
npm install
```

Copy `.env.example` to a new file named `.env.local`, fill in the values from Step 4, then run:

```bash
npm run dev
```

Open the address it prints (usually http://localhost:5173).

### Project structure

```
database.rules.json      Firebase security rules (paste into the console)
src/firebase.ts          Firebase connection (reads VITE_FIREBASE_* variables)
src/types.ts             Data shapes for sets, rooms and players
src/lib/account.ts       Host sign-in with Google (links the anonymous account, brings sets along)
src/lib/sets.ts          Saving/loading question sets, demo set, import/export
src/lib/media.ts         Photo shrinking/storage, YouTube & video link handling
src/lib/room.ts          Game actions: create/join room, buzz, open question, score
src/lib/i18n.tsx         Interface texts in Ukrainian and English, and the language switch
src/pages/host/          Create mode (SetList, SetEditor) and Play mode (PlaySetup, HostGame)
src/pages/player/        Join screen and the player game screen with the buzzer
```

How a round works: the host's browser is the referee. Players can only write their own entry and the single `buzz` slot. The database rules allow just one buzz, and only while the buzzers are open and the timer is running, so whoever reaches the server first wins. The host's browser sees the buzz, starts the answer timer and updates the scores. The answers live in a separate `roomSecrets` area that only the host can read, and each one is sent to players only when it is revealed. In the final, each player writes their bet and answer to `finalEntries/{room}/{player}`, which only that player and the host can read. The rules accept a bet only while bets are open and only up to the player's score, and an answer only while the 45-second timer runs; the host copies each one into the room when revealing it.

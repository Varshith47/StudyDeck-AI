# StudyDeck 5

[Open the hosted studio](https://studydeck.129.225.94.236.sslip.io) · Python · Flask · SQLite · PowerPoint

## Revision workspace

- The library shows completion counts across projects. Select ready lectures and open **Revise & PDF** for flashcards, a scored quiz and a missed-card review. Alternatives come from other saved answers, so check for ambiguous options. Use Printable notes → Print / Save as PDF to export from the browser.
- **Ask & exam** sends selected excerpts, a question and up to two preceding questions to Groq. Choose conversation or a 2, 5 or 10-mark format. The tutor uses retrieved passages and can miss context. Answers and citations require review. Conversations last for this browser tab until logout or refresh.
- Full decks include editable lecture maps with ordered concept headings. Deduplication compares normalized bullet text across the selected lectures, retaining the first occurrence. Chapter overviews remain separate.
- With GEMINI_API_KEY configured, failed caption requests send public video URLs to Gemini. Even local extraction can use this fallback for links. Gemini produces approximate timestamped AI notes. Pasted transcripts avoid this step. Playlist discovery still requires YouTube metadata access.
- Admin usage is opt-in. Set STUDYDECK_ADMIN_ID to the numeric ID of a trusted existing user. The Usage button shows aggregate account, project and source counts, source status, engines and daily Gemini fallback and tutor attempts. Counts do not measure tokens or provider bills. Existing Groq generation and audio requests are outside these two counters.

## Oracle upgrade from V4

Use the existing Ubuntu VM. Clone this repo into a fresh temporary folder and run **sudo bash deploy/upgrade.sh FULL_COMMIT_SHA** from the checked out release. It expects /opt/studydeck, port 5084, the original systemd service, /etc/studydeck.env and /var/lib/studydeck. Enter your existing StudyDeck username to enable admin metrics or press Enter to skip. Keep backups private. It stops the service briefly and backs up data before copying code. A failed startup restores the earlier app and environment. Database records are preserved. The upgrade does not change DNS or Nginx. Do not run the original V4 installer over V5.

Optional automatic updates require a separate protected production branch. Only grant push access to trusted release maintainers since updates run on the server with access to configured credentials. Create production at your approved release, then run **sudo bash deploy/enable-auto.sh** from that release. The timer checks this branch every 30 minutes and skips unchanged commits or releases requiring new dependencies. Review backup disk usage. To disable, run **sudo systemctl disable --now studydeck-release.timer**. Use **sudo journalctl -u studydeck-release** for diagnostics.

To use your own domain, point an A record at your VM, add the domain to the StudyDeck Nginx server_name, validate and reload Nginx, then obtain a certificate for that hostname using Certbot. Keep the original domain until the new one works.


Create an editable PowerPoint from one lecture or several, review the original text, and practise questions. This is a self-hosted Python app for a personal computer or trusted small group. The interface and slide labels are in English. AI can write the actual study material in other languages.

## Windows quick start

1. Install [Python 3.12 for Windows](https://www.python.org/downloads/windows/) with the Python launcher. The dependencies require Python 3.11 or later.
2. Extract the ZIP fully into a writable folder such as Documents. Open the studydeck folder and double-click **Start-StudyDeck.cmd**. Keep its console open. First setup downloads the dependencies into .venv. Later launches reuse them.
3. Open http://127.0.0.1:5000 if the browser does not open automatically. Choose **Try a sample lecture**, keep **Local extracts**, and click **Create study deck**.
4. Create a local username and password when prompted. The server stores a salted password hash. There is no email recovery, so keep your login.
5. Open **Guide** and expand **Check source passage**. Use **Edit slides** to change the title, summary, slide order, bullet points or questions. Click **Save changes**.
6. Choose **Practice** to recall each answer, reveal it and grade yourself. The revision checkboxes are stored in this browser. A practice score lasts for the current round.
7. Select completed lectures on the left. Choose **Export PowerPoint** and download the full or compact presentation. **Save notes** downloads a text copy of the current guide. To reopen a project, sign in and choose **Library**.
8. Press Ctrl+C in the console to stop the server. Running sources rejoin the queue on restart. An interrupted AI source starts again from its saved transcript and may consume additional quota.

## Manual installation

From the extracted studydeck folder, run these commands in PowerShell if the launcher is unavailable.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe app.py
```

Skip the copy command if you already configured .env. On macOS or Linux use the following commands.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
cp -n .env.example .env
.venv/bin/python app.py
```

## Choose a study engine

| Engine | What it does | Setup |
| --- | --- | --- |
| Local extracts | Ranks passages across the lecture, creates an extractive overview, selects bullet text and blanks out words for recall. It keeps the source language. | None after installation. Pasted text and file imports work offline. |
| Ollama | Requests explanations, references and questions from a local model. | Install [Ollama](https://ollama.com/download). Run `ollama pull qwen2.5:3b` and keep the local service running on port 11434. Set OLLAMA_MODEL in .env to use another installed model. |
| Groq | Sends transcript chunks to a hosted model. The Recording tab also supports Whisper speech recognition with this key. | Create a [Groq API key](https://console.groq.com/keys). In .env put the key after GROQ_API_KEY=, save and restart StudyDeck. Check [account limits](https://console.groq.com/settings/limits) before batch use. |

AI mode adds Beginner, College and Advanced levels and a choice of Original or 16 output languages including English, Telugu and Hindi. The language selector affects generated text. Caption track is a preference for the input language. If unavailable, the adapter tries other tracks. The model controls actual translation quality. Smaller local models can struggle with long or multilingual text. Model names are configurable. AI is never selected automatically when you paste a key. There is no automatic switch from local to cloud generation.

Use **Exam revision** for definitions and comparisons, **Explain simply** for introductory notes and **Briefing** for a shorter overview. Cloud access may have costs, and a long lecture may require many model requests. For a zero API spend workflow, keep the key blank and select Local extracts or Ollama. Do not share .env or the data folder.

## Importing material

- **Transcript** accepts plain speech, copied timestamps such as 2:14 and captions. Adding a video reference preserves source links. It uses your pasted text directly.
- **Videos** accepts one YouTube watch, short, Shorts or live URL per line. **Playlist** reads the first 200 entries of a public playlist. Choose which to queue. Use the Playlist tab for a watch URL that also contains a list parameter.
- Public caption access is best effort through [youtube-transcript-api](https://github.com/jdepoix/youtube-transcript-api). Playlist metadata uses [yt-dlp](https://github.com/yt-dlp/yt-dlp). These unofficial integrations can break, be blocked, or lack access. The app does not download YouTube video files or bypass login. Use material you have permission to process.
- **Needs input** keeps the other sources moving. Select the affected lecture and paste or upload captions, then queue it again. A saved transcript takes precedence over the link. Clear the transcript to try another YouTube caption track. Adjust the engine here if you reached quota. Regeneration replaces the saved guide and edits when submitted. Export a copy first if you want to keep the old result.
- **Files** accepts UTF-8 TXT, SRT and WebVTT. Each file becomes a lecture. Limit each to 350,000 characters and 1.4 MB. Use batches under 23 MB total. Each batch accepts 200 sources and one project holds 300.
- **Recording** accepts MP3, MP4, M4A, WAV, WEBM, OGG or FLAC up to 22 MB. Transcription sends your file to Groq even if you later choose Local extracts for the guide. Review the returned transcript and click Create. The application stores the resulting submitted text, not the original media.
- These guides use speech and captions. Diagrams, silent demonstrations and formulas shown only on screen require your own extra notes. Time links point to supporting passages when available. Check generated claims and formulas before revising. A source reference does not independently establish accuracy.

## A playlist before an exam

Start with five lectures. Once ready, select the lectures you want, choose Compact and turn questions off for only the overviews. Export full slides for the lectures that need more attention. The deck follows source order. Compact mode with questions adds one available question and answer per source. Full mode includes every saved concept and the available question pairs. Questions and answers appear on separate slides. Notes on individual concept slides include a supporting passage when available. Very large exports use more memory. Split them by unit on low-memory computers.

## Application layout

| File | Responsibility |
| --- | --- |
| app.py | Flask API, account sessions, project ownership, SQLite queue, recovery, recording transcription and exports |
| services/sources.py | YouTube URLs, playlist discovery, captions, timecodes and subtitle cleanup |
| services/ai.py | Local passage scoring, AI chunking, section summaries, structured concepts and questions |
| services/slides.py | Native editable 16:9 slides, four themes, question pages and evidence notes |
| static/app.js and static/styles.css | Responsive workspace, project list, progress, editor and practice |
| example/Neural-Networks.txt | Original short lecture for the first walkthrough |

## Storage and deployment

Waitress serves the UI and API on loopback by default. Use **python app.py** so the database and queue worker start. Keep one server process per database. A single worker processes jobs in order, and the browser polls while work is pending. Stop prevents late work from replacing a cancelled job. It cannot retract an already sent request. Closing the browser leaves the worker running.

Back up the whole data folder while the app is stopped. It contains studio.db and the signing secret. Accounts, transcripts, AI output, and edits persist locally. Use Remove source or Delete project to remove stored records. PowerPoint exports stream to the browser. Downloaded copies remain on the device. The database is not encrypted by this app. Protect the folder and any backups.

Optional Docker setup from this directory uses a named volume. Create .env first. The Docker command overrides the loopback host inside the container and publishes only on the host loopback.

```sh
docker build -t studydeck:4 .
docker run --rm --name studydeck --env-file .env -e HOST=0.0.0.0 -e PORT=5000 -e STUDYDECK_DATA=/data -p 127.0.0.1:5000:5000 -v studydeck-data:/data studydeck:4
```

Use native installation for local Ollama. Its loopback address inside Docker refers to the container. For personal use, leave HOST at 127.0.0.1. To close account creation after registering, set SIGNUP=0 and restart. All accounts share the server's configured cloud quota. Before public deployment add HTTPS, proxy request and login limits, per-user quotas, monitoring, credential recovery and operational backups. Preserve the external Host header and set HTTPS_ONLY=1 behind HTTPS. For larger installations move the worker and data into independently managed services. No public deployment is included.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Python or py missing | Install Python 3.12, reopen the extracted folder and run the launcher again. |
| The port is occupied | Stop the old server or change PORT in .env and reopen the launcher. |
| No Groq option | Make sure the file is named .env and not .env.txt. Restart after setting the key. |
| No captions | Supply text on that lecture or retry after checking public access. |
| Ollama connection error | Open Ollama, run `ollama list`, and match the model name to OLLAMA_MODEL. |
| Wrong language or malformed AI output | Choose the correct input track, retry with a capable model, or edit the saved slides. |
| Text display differs in PowerPoint | Install fonts for the target script and open the editable deck in PowerPoint. |

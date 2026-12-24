# TorinAI

Windows desktop chat window that uses YOUR OWN key from almost any AI service (Google's free one is the easiest start). In a chat the AI can only chat: it cannot run programs, open files or browse, and sees only the pictures you send it. If you say yes to it, TorinAI itself looks facts up on Wikipedia for the chat. In a task it may use a few fixed tools, and only the ones you switched on under Security & Permissions (all are off at first). Two of them, Windows commands and MCP servers, can do anything your account can once you say yes. Reminders and planned tasks run only while it is open. It remembers only sentences you save yourself on the Memory page or with a Save button in a chat; using them is off until you switch it on.

## Install
Open "Releases" on this page, download the newest `TorinAi-<version>.exe` and double-click it. No Node.js and no commands. It is not signed, so Windows may warn you ("More info", then "Run anyway"), and a PC with Smart App Control on may refuse it. After that, new versions arrive by themselves (Settings, "New versions").

## Or run a model on your own PC
Settings, "Run a model on this PC (no key)": TorinAI looks at the processor, memory, graphics card and free disk space, and suggests up to three models (fastest, best balance, most capable). Running one needs the free program Ollama and a download of several GB; "Set up TorinAI" shows the size first, then downloads the model and the speech files after your yes; it installs no programs. Speeds and memory use are estimates.

## Speed or care, and the shutdown timer
Next to the message box you choose how much care an answer gets: Fast, Balanced, Deep or Max. Deep and Max think or check first, so they take longer.
Utilities has a Shutdown timer: 15, 30, 45 or 60 minutes, or a time you type. Only you can start it; Windows closes every program when the time is up, so save your work first.

## Facts from Wikipedia
With a model on your PC, TorinAI can check a question about the world on Wikipedia before it answers, and shows the page and the sentence the answer came from. It asks you once (choosing Advanced is also a yes) and there is a switch in Settings under "Chats and voice". Only a few words of your question go to Wikipedia. With an online key nothing is looked up by itself: press "Look it up" under an answer. Every answer says one of three things: "Supported by the source" (page, year, names and numbers fit and the sentence is shown), "Source found, but not certain" (with the reason), or "Not checked". It can still be wrong, so check what matters.

## Commands and MCP
In a task (not in a chat) TorinAI can run a Windows command or use an MCP server you added, if you switch that on under Security & Permissions. It shows you the exact request and waits for your yes every time.

With Qwen 3.5 4B on an NVIDIA card, the same place offers "Turn on faster writing": an 81 MB download that makes long answers come about a quarter sooner and takes 2.7 GB on the drive.

## Calls on this PC
With a model on this PC and the free speech files in place (the "Set up TorinAI" button gets both), the phone button starts a call that never leaves the PC: just talk, and a voice answers after about 1.3 seconds of silence. One sentence can ask for several things, such as "open Notepad, then Spotify, then google thai places near me". The model on this PC thinks before each step of a Task, and in chat when you write "think hard". It asks once whether it may open things; after that, saying "open Spotify" or "open my school folder" does it at once. You can also say "remind me to call Anna at 5", "remember that ...", "add milk to my list" or "start a task to ..."; it repeats what it understood and saves only after your yes. A shortcut shown in Settings starts talking from any program.

## Copies of your saved data
Before a new version opens your chats, memories and plans for the first time, TorinAI copies them to `%APPDATA%\TorinAI\copies`. The last three copies stay, encrypted like the originals. Your keys and permissions are not in them, and what you delete in TorinAI is deleted there too.

To go back to one: quit TorinAI (also in the tray), open that folder, and copy the `.bin` files of the copy you want over those in `%APPDATA%\TorinAI`. Everything saved after that copy is then gone, so keep the newer files somewhere first. A copy opens only in the same Windows account.

## Run from the code
1. Install Node.js (nodejs.org).
2. In this folder: `npm install` then `npm start`.
3. Open Settings, press "Get a free key" (opens aistudio.google.com/apikey in your browser), make your key there, paste it in the key box and press "Check and save key". TorinAI never creates keys for you.
4. Tests: `npm test`

## Layout
- src/files.js, src/pdf.js, src/hidden.js, src/archive.js the File workshop; src/layouts.js window layouts; src/clips.js the clipboard lab; src/helper.js + native/ fixed Windows scripts; src/recommend.js, src/catalog.js and ui/local.js the models on this PC.
- src/say.js the natural voice, src/sounds.js how words sound, src/loaded.js and src/speaker.js the voice that stays loaded
- src/vault.js the encrypted files, src/copies.js the copy before a new version
- src/start.js entry; src/main.js windows and the only IPC; src/providers.js the AI services; src/gemini.js the chat engine (key in a header, no tools in a chat); src/keystore.js encrypted key (Windows safeStorage); src/store.js settings file; src/utils.js, ui/utilities.js and ui/utils/ the utilities (how to add one: HANDOFF.md); src/agent.js tasks and permissions (map: HANDOFF.md); src/chats.js saved chats; src/memory.js and src/recall.js memories; src/planner.js reminders and planned tasks; src/skills.js skills; src/measure.js the test with fixed tasks; src/nowplaying.js the music panel; src/capture.js the sound for the moving bars; src/guide.js and src/marks.js the Live guide call; src/updates.js new versions; src/preload.js the bridge for TorinAI's own screens
- ui/ TorinAI's screens (theme.css and assets are the original look; don't redesign)
- test/ unit tests, source scan, and a real-Electron run with a fake Gemini server

## Rules
No tools for the model in a chat. In a task only the tools in src/capabilities.js, switched on by the person, checked by src/broker.js and not by the AI. A command or MCP request runs only after your yes to its exact words; without that, nothing it writes can reach a command, the content of an existing file, the keyboard or the screen; no web page is ever shown or run (web research reads pages as plain text, only when switched on), key never returned to the screen or logged. test/no-capabilities.test.js enforces this.
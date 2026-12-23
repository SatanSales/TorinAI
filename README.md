# TorinAI

Windows desktop chat window that uses YOUR OWN key from almost any AI service (Google's free one is the easiest start). In a chat the AI can only chat: it cannot run programs, open files or browse, and sees only the pictures you send it. In a task it may use a few fixed tools, and only the ones you switched on under Security & Permissions (all are off at first). Reminders and planned tasks run only while it is open. It remembers only sentences you save yourself on the Memory page or with a Save button in a chat; using them is off until you switch it on.

## Install
Open "Releases" on this page, download `TorinAI-Setup.exe` and double-click it. No Node.js and no commands. It is not signed, so Windows may warn you ("More info", then "Run anyway"), and a PC with Smart App Control on may refuse it. After that, new versions arrive by themselves (Settings, "New versions").

## Run from the code
1. Install Node.js (nodejs.org).
2. In this folder: `npm install` then `npm start`.
3. Open Settings, press "Get a free key" (opens aistudio.google.com/apikey in your browser), make your key there, paste it in the key box and press "Check and save key". TorinAI never creates keys for you.
4. Tests: `npm test`

## Layout
- src/files.js, src/pdf.js, src/hidden.js, src/archive.js the File workshop; src/layouts.js window layouts; src/clips.js the clipboard lab; src/helper.js + native/ two fixed Windows scripts.
- src/start.js entry; src/main.js windows and the only IPC; src/providers.js the AI services; src/gemini.js the chat engine (key in a header, no tools in a chat); src/keystore.js encrypted key (Windows safeStorage); src/store.js settings file; src/utils.js, ui/utilities.js and ui/utils/ the utilities (how to add one: HANDOFF.md); src/agent.js tasks and permissions (map: HANDOFF.md); src/chats.js saved chats; src/memory.js and src/recall.js memories; src/planner.js reminders and planned tasks; src/skills.js skills; src/measure.js the test with fixed tasks; src/nowplaying.js the music panel; src/capture.js the sound for the moving bars; src/guide.js and src/marks.js the Live guide call; src/updates.js new versions; src/preload.js the bridge for TorinAI's own screens
- ui/ TorinAI's screens (theme.css and assets are the original look; don't redesign)
- test/ unit tests, source scan, and a real-Electron run with a fake Gemini server

## Rules
No tools for the model in a chat. In a task only the tools in src/capabilities.js, switched on by the person, checked by src/broker.js and not by the AI. Nothing it writes can reach a command, the content of an existing file, the keyboard or the screen; no web page is ever shown or run (web research reads pages as plain text, only when switched on), key never returned to the screen or logged. test/no-capabilities.test.js enforces this.
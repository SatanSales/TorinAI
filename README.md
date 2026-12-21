# TorinAI (Gemini edition)

Windows desktop chat window for Google AI Studio (Gemini), using YOUR OWN free key (bring your own key). Chat and pictures only: it cannot run programs, open files, browse, or see your screen.

## Run
1. Install Node.js (nodejs.org).
2. In this folder: `npm install` then `npm start`.
3. Open Settings, press "Get a free key" (opens aistudio.google.com/apikey in your browser), make your key there, paste it in the key box and press "Check and save key". TorinAI never creates keys for you.
4. Tests: `node --test test/`

## Layout
- src/start.js entry; src/main.js windows and the only IPC; src/gemini.js the chat engine (one Google address, key in a header, no tools); src/keystore.js encrypted key (Windows safeStorage); src/store.js settings file; src/preload.js the bridge for TorinAI's own screens
- ui/ TorinAI's screens (theme.css and assets are the original look; don't redesign)
- test/ unit tests, source scan, and a real-Electron run with a fake Gemini server

## Rules
No tools for the model, no commands, no file or screen access, no web pages loaded, key never returned to the screen or logged. test/no-capabilities.test.js enforces this.
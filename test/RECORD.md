# Test record

The owner's rule (2026-12-23): test intelligently, not constantly.

- **While building:** run only the tests that touch the change. Do not repeat tests of parts that did not change. Never leave out a test that would catch a serious fault.
- **Security:** a change to permissions, approvals, the sealed box, keys, files or the network is tested at once, before anything is built on it. Never deferred.
- **End of a stage:** look at everything that changed, run what the stage needs, and run everything only when the change is broad. Then add a report here: run, passed, failed, not tested.
- **Before a release:** everything, including the update check on GitHub.
- Never write "passed" for something that was not run. What is still owed stays in the list below until it is done.

## What to run for what

| Changed | Run |
| - | - |
| `src/capabilities.js`, `permissions.js`, `broker.js`, `audit.js`, `engine.js`, `tools.js`, `keep.js`, `agent.js` | `test/agent.test.js`, `no-capabilities.test.js`; `human.js agent` if the screen can notice it |
| `src/box.js`, `ui/box.html`, `ui/reader.html`, `ui/report.html`, `ui/format.js` | `harness/box.js`, `no-capabilities.test.js`; `human.js research` for the last three, `chat` for `format.js` |
| `src/net.js`, `src/web.js`, `src/report.js` | `net`, `research`, `no-capabilities` tests; `human.js research` |
| `src/memory.js`, `src/recall.js`, `ui/memory.js` | `memory`, `no-capabilities` tests; `human.js memory`. The questions in `test/recall-questions.js` are fixed: do not change them to get a better score |
| `src/planner.js`, `schedule.js`, `calendar.js`, `sorter.js`, `ui/planner.js` | `planner`, `schedule`, `no-capabilities` tests; `human.js planner` |
| `src/skills.js`, `ui/skills.js` | `skills`, `no-capabilities` tests; `human.js skills` |
| `src/measure.js`, `ui/measure.js` | `measure`, `no-capabilities` tests; `human.js measure`. Raise `SET` when a task or rule changes |
| `src/models.js`, `src/usage.js` | `models`, `usage`, `gemini` tests; `human.js services` |
| `src/gemini.js`, `src/providers.js` | `gemini`, `providers`, `retry`, `conversation`, `thinking`, `steps` tests; `harness/keys.js` when failures or keys change |
| `src/vault.js`, `src/keystore.js`, `src/store.js` | `keystore`, `hardening`, `extras`, `agent` tests; `harness/keys.js locked` and `damaged` |
| `ui/agent.js`, `ui/security.js`, `ui/agent.css` | `human.js agent` and `research` |
| `ui/app.js`, `ui/bar.html`, shared CSS | `human.js chat`, and the part whose page changed |
| `src/files.js`, `pdf.js`, `archive.js`, `layouts.js`, `clips.js`, `ui/utils/` | `workshop` and `utils` tests; `human.js utils` or `lab` |
| `src/guide.js`, `marks.js`, `capture.js`, `ui/call.js` | `guide.test.js`; `harness/call.js` |
| `src/updates.js`, the build | `updates.test.js`; the update check on GitHub |
| `src/main.js`, `src/preload.js` | `no-capabilities`, `electron` tests, and the part that uses the changed line |
| `src/copies.js`, `src/vault.js`, `src/store.js`, anything that is saved | `saved` tests, `electron` test "saved data"; `node test/harness/versions.js <unpacked versions>` before a release |
| `src/say.js`, `src/sounds.js` | `voice`, `spoken`, `localcall` tests; `node test/harness/voice.js` with the real voice |
| `src/loaded.js`, `src/speaker.js`, a new Electron or voice engine | `loaded` tests, `electron` test "the loaded voice"; `test/harness/loaded.js` from a packed app before a release |
| `rules`, `atEnd` in `src/gemini.js`, `along` in `src/memory.js` | `memory` tests; `node test/eval/notes.js <older version>` with the real local model |
| `src/opener.js`, `again` in `src/engine.js`, `stepIn` in `src/main.js` | `opener`, `eval`, `electron` tests; `node test/eval/others.js`. Do not tune on its set "last"; write a new one |
| Any new file or package | `no-capabilities.test.js` |
| Words only (README, HANDOFF) | nothing |

## Still owed

| What | Since | When |
| - | - | - |
| The 23 fixed tasks (Settings, Your AI key, "Test how well this model works") with a real key; which models handle tools | Stage 1 | Needs the owner's yes (uses their free allowance) |
| The model on this PC stepping in for a real service that is really down or used up (only a stand-in service was used) | Benchmark | When it happens, or with the owner |
| Research with a real AI service: does it pick good pages, quote exactly and notice disagreements | Stage 2 | Together with the fixed tasks |
| Memories with a real AI service: does it use them well, and does it suggest too often or too rarely | Stage 3 | Together with the fixed tasks |
| A real calendar link, and a real Windows notification from the installed app | Stage 5 | With the owner |
| A skill made by somebody else, used by a real AI | Stage 6 | With the owner |
| A search with a real Tavily key | Stage 2 | When the owner has made one |
| The packed installer with the new pages (now also the reader, the report page, Memory, Planner and Skills) | Stage 1 | Before the next release |
| Update from an installed older version (GitHub only) | Stage 1 | At the next release |
| Voice call and Live guide with a real voice and the real service after the Stage 1 changes | Stage 1 | Before the next release |

## Stage 1: permissions and the agent core (2026-12-23)

Broad change (main process, request format, saving, both windows), so everything that runs on a PC was run.

| Test | Result |
| - | - |
| All unit tests, the real-window check and the box attacks (`npm test` with Electron) | 133 passed, 0 failed |
| Of these, attacks on the sealed box (`harness/box.js`) | 35 of 35 checks held |
| Clicks: `human.js` agent, chat, extras, utils, lab | 45, 86, 19, 11, 33 passed, 0 failed |
| Keys that are wrong, revoked, locked, damaged; voice typing (`harness/keys.js`) | 29, 5, 4, 13 passed, 0 failed |
| Calls and Live guide with a stand-in service (`harness/call.js`) | 35 passed, 0 failed |

Found and fixed on the way: the small bar hid the message that a task needs an answer; a heading was drawn too early; an old check looked at the wrong panel and had been failing since the usage panel moved (it is skipped without Electron, so nobody saw it).

Not tested: everything under "Still owed".

## Stage 2: web research (2026-12-23)

Broad change (engine, broker, box, key saving, main process, chat text), so all unit tests were run again, and the click checks of the parts it touches.

| Test | Result |
| - | - |
| All unit tests, the real-window check and the box attacks (`npm test` with Electron) | 151 passed, 0 failed |
| Of these, attacks on the box, the page reader and the PDF page (`harness/box.js`) | 42 of 42 checks held |
| Clicks: `human.js` research (new), agent, chat, extras | 18, 45, 86, 19 passed, 0 failed |
| Keys that are wrong, revoked, locked, damaged (`harness/keys.js`) | 29, 5, 4 passed, 0 failed |
| By hand: one Wikipedia search and eight real public pages, no key, no AI | all read as text |

Found and fixed on the way: the web search key was accepted and then forgotten at once (`store.js` threw away a name it did not know); a second save of a report could not be reached because the button had changed its name.

Not repeated, because their code did not change: `human.js` utils and lab, `harness/call.js`, the voice typing part of `harness/keys.js`. They are due before the next release.

Not tested: everything under "Still owed".

### After Stage 2: Tavily box, name for Wikipedia (2026-12-23)

Small change (`net.js`, one sentence in `capabilities.js`, the key section), so only what belongs to it was run: `net`, `research`, `agent`, `no-capabilities` tests 53 passed, 0 failed; `human.js` research 19 passed, 0 failed; `human.js` chat 86 passed, 0 failed.

## Stage 3: memory (2026-12-23)

Broad change (chat engine, broker, tasks, saved chats, main process, a new page), so all unit tests were run again, and the click checks of the parts it touches.

| Test | Result |
| - | - |
| All unit tests, the real-window check and the box attacks (`npm test` with Electron) | 167 passed, 0 failed |
| Clicks: `human.js` memory (new), chat, agent, research, extras | 44, 86, 45, 19, 19 passed, 0 failed |
| Fixed questions: is the right memory found | 25 of 30 found; 9 of 10 unrelated questions left alone |
| By hand: search through 500 full chats (24 million letters) | 0.05 to 0.6 seconds, longest freeze 52 ms |

About the questions: they were written before the first run and not changed. The first run gave 25 of 30 and 8 of 10; one mistake (10.5 was read as 10 and 5) was fixed after it. The five misses need meaning, not words, for example "puppy" for "dog". In a few answers a second memory that did not matter went along too.

Found and fixed on the way: the switch for one chat was visible while memories were off (the check looked at the wrong property, it is stricter now); a sentence on the page claimed that everything stays on this PC, although the fitting memories go to the AI service; the note after deleting did not mention that chats and tasks keep the words.

After the full run only two sentences on the Memory page were changed; `human.js` memory was then run again on its own: 44 passed, 0 failed.

When another window covers the app (here the unit tests, which ran beside it), the pictures can show an older moment. The checks read the page and are not affected. Take pictures in a run of its own.

Not repeated, because their code did not change: `human.js` utils and lab, `harness/keys.js`, `harness/call.js`. They are due before the next release.

Not tested: everything under "Still owed".

## Stages 4 to 7: AI services, documents, Planner, skills, measuring (2026-12-23)

Very broad change (every part of the app except the utilities and calls), so everything that runs on a PC was run at the end. While building, only the tests of each part were run.

| Test | Result |
| - | - |
| All unit tests, the real-window check and the box attacks (`npm test` with Electron) | 211 passed, 0 failed |
| Clicks, new: `human.js` planner, services, skills, measure | 31, 11, 18, 11 passed, 0 failed |
| Clicks: `human.js` chat, agent, research, extras, memory, utils, lab | 86, 45, 19, 19, 44, 11, 33 passed, 0 failed |
| Keys that are wrong, revoked, locked, damaged (`harness/keys.js`) | 29, 5, 4 passed, 0 failed |
| Calls and Live guide with a stand-in service (`harness/call.js`) | 35 passed, 0 failed |

The click checks ran before the last fix (one line in `planner.js`, below). After it all unit tests and `human.js planner` were run again.

Found and fixed on the way: with two planned tasks waiting, the second never started; "Ask the AI instead" did nothing; the clock of the Planner kept a program open that had nothing else to do, so `npm test` never came to its end (this would also have stopped the build on GitHub); the button that starts the measuring did nothing.

Not run: `harness/keys.js voice` (voice typing did not change).

Not tested: everything under "Still owed". No real AI service has worked with any of this.

## Models on this PC (2026-12-23, branch `local-models`)

All unit tests and the real-window check (`npm test` with Electron): 219 passed, 0 failed. With a stand-in for the model program, "Use this model", a message and a restart worked. In a real window, once, with a script outside the project: the welcome button opens the section, the test PC got three cards, a download page button asked for the right address, "Use this model" said plainly that nothing answered, no screen errors.

Still owed: Ollama was not installed, so no real model has answered; speeds and memory are estimates; no AMD, Intel or CPU-only PC was tried; the `human.js` clicks were not run.

## Commands and MCP (2026-12-23)

`npm test` with Electron passed. With the real local model (Qwen 3.5 4B) a task asked to run a command, ran it after a yes and answered from its output; a server was added with a real click. MCP itself was tried only with a tiny stand-in server, not a published one. `human.js` not run.
A 2,000-character one-line command wraps, is shown whole, and Allow stays locked until scrolled to the end. "Use this model" pressed before the model was there switched by itself once a stand-in listed it.
Playwright MCP (@playwright/mcp 0.0.88, published by Microsoft) with the local Qwen 3.5 4B: opening a page and reading it worked. Clicking a link and reporting the next page worked in 1 of 3 runs of the final version; the other 2 ran out of their 12 steps.

## Calls on this PC (2026-12-23)

A whole call in the real window with a played sentence in place of a microphone: written down correctly, answered by Qwen 3.5 4B, read aloud; 0.9 s from letting go to the first spoken word with the model loaded. Not tried with a real microphone, a real voice or speakers.

Natural voice (Kokoro, Heart): in three real-window calls the first sound came 2.4 to 2.6 s after letting go. Puck was tried for one spoken line and the picker, not for a whole call. The Read aloud button was not pressed.

## Opening by voice (2026-12-23)

Real window, played sentence: with the switch off nothing opened; with it on, "open the calculator" opened Calculator. Names of apps and folders on a real PC were looked up without opening them. Folders, files and websites were not opened for real, and a real microphone was not tried.

## Advanced switches everything on (2026-12-23)

Real window, separate profile: choosing Advanced switched on 14 of 15 tools (all but saving files), and typing "open the calculator" in the chat opened it. A web search by voice or typing was checked by tests only, not opened for real.

## Several apps and push to talk (2026-12-23)

Real window, played sentence "Can you help me open Notepad and Spotify, so we can write a song?": Notepad opened; in a later run Spotify was not running beforehand and started too. A simulated Right Ctrl press with the call window unfocused started and ended listening, and did nothing after the call. A made-up microphone was used; a real voice and a real key press were not tried.

## Click to talk (2026-12-23)

Replaces the hold button and the Right Ctrl key above. Real window, a recorded file as the microphone: one click, then two sentences were heard as two turns (the first with a half-second pause inside it stayed one). A real voice, speakers feeding back and interrupting by click were not tried.

## Steps in one sentence (2026-12-23)

Real window, a recorded file as the microphone, pauses of about 0.75 s before each "then": "open notepad, then spotify, then google thai places near me" arrived as one turn and ran three steps in order, Spotify from closed. "open the calculator and then tell me a fun fact about cats" opened it and then answered only the second part. A real voice was not tried.

## Live speed window (2026-12-23)

On the model on this PC the "Usage today" panel is now "Speed". Real window, separate profile: during a long reply it showed 141 to 142 tokens per second while writing, then 140 for 796 tokens. Task steps are not measured.

It also shows "Requests sent today": 0, then 1 and 2 after two real replies. Random weather (rain, snow, wind) was tried and taken out again at the owner's request.

## Nine small screen fixes (2026-12-23)

Seen in real windows, separate profile, autumn theme: the key steps fold away once a model answers; one orange button each on Planner, Memory, Skills and Tasks; no page title twice; the sidebar says "Speed" on the model on this PC; a narrow window has New, Conversation, Utilities, Tasks, Planner and More with their names, and More opens the other pages. In the floating bar the logo no longer looks like a second Send button, and the real Send, at the right end of the message box, sent a message with a mouse click. The example "Open Spotify and Notepad" shows only where opening things is allowed.

## Voice jobs, setup and the job panel (2026-12-23)

Real windows, separate profile, the model on this PC, and a file spoken by the natural voice as the microphone: the call listened from the start; "Remind me to buy milk tomorrow at 9" was read back, "Yes, save it" saved it, and it was in the Planner; "Open Calculator" asked for that one ability (answered by the test) and opened it 1.7 s after the end of speech was noticed. The first try found three faults, all fixed: the voice left out every digit, the model claimed a reminder was saved when it was not, and Ctrl+Alt+Space belonged to another program. The name "Anna" was heard wrong ("on it"), which is why everything is read back first.

Click-through after all changes: chat 86 of 86, skills 18 of 18, memory 44 of 44. The earlier failures were the script: it looked for pages that a narrow window now keeps under More, and it did not wait for the leaves, which now pause after an answer.

Setup: run for real into an empty folder. The two speech files came from their publishers, the two voice archives from copies already on the PC; all fingerprints matched, and the voice and the model answered, in 35 s. Saving the context length was tried on a temporary model name. Not tried: a PC without the model program, the model download itself, the voice archives over the internet, a real voice and microphone, interrupting by talking, the shortcut pressed by hand, starting with Windows.

## 2.10.0 (2026-12-24)

262 automatic tests pass, and in real windows: words 15, chat-gemini 40, keys 29, call 35, and all parts of human.js. Run three at a time, agent, extras and lab had failures from windows covering each other; alone they pass. The real speech and voice programs were run in folders named "José Müller" and "Анна 日本": a spoken sentence came back word for word. A copy of the speech program with a missing runtime file is recognised. Not tried: a PC without that runtime, the real-window tests on GitHub's computers before this release, a real daily limit.

## Answer levels (2026-12-24, released in 2.11.0)

278 automatic tests and the 3 window tests pass; in real windows levels 29 (new, `test/harness/levels.js`), keys 29, chat-gemini 40, call 35, and the main part of human.js 86. The levels ran on the real Qwen 3.5 4B through the app's own engine. Not tried: another model on this PC, and the effort settings of real online services (stand-ins only).

Shutdown timer: 5 automatic tests and 27 checks on the real screen (`test/harness/power.js`), always with a stand-in; the real Windows program was not started. Utils 11 and planner 31 checks pass after Utilities and Planner changed places.

## Side bar, welcome card and audit (2026-12-24)
- `test/harness/side.js <out> [themes]` (58 checks for four themes) and `test/harness/welcome.js <out>` (22). `test/audit4.test.js` holds the older bugs found by the audit: an answer with thousands of blank lines froze the app (`wish` in recall.js); saved chats, memories, tasks and plans were set aside for good when Windows encryption was not ready for a moment (vault.js); one old or damaged task hid all tasks (engine.js); "tonight at 12" meant noon, and "an hour and a half" an hour (schedule.js). In welcome.js: a question sent while its picture was still being read went without it.
- Never `require('electron')` in plain Node here: the npm package then unpacks 310 MB. Use a stand-in.
- 2.11.0: 285 automatic tests and all click-throughs pass on the owner’s PC. The real shutdown program of Windows was never run in a test, only a stand-in.
- 2026-12-24, facts from Wikipedia in the chat (for 2.12.0): on 100 questions with the 4B model right answers went from 72 to 96 (50 it was tuned on: 32 to 48; 50 new ones: 40 to 48); 50 of 50 ordinary messages were left alone. About 1.2 s more before the first words of a looked-up answer. Known mistakes: "Best Picture in 2025" gave the ceremony of the wrong year, "Who founded the Red Cross?" the American one. `test/harness/lookup.js` 31 checks.
- 2026-12-24, three states under each answer (for 2.12.0): of 100 known questions 76 were marked "supported" and all 76 were right; 95 right in all; none of the 5 wrong ones was marked supported. Of 30 questions with a doubtful meaning 4 were marked supported, one of them wrongly ("Who invented the football?"). 12 of 12 follow-ups found their subject; 0 of 12 messages with private words let one through. A real online key: accepted, but its daily allowance was used up, so a looked-up answer from the real service is still owed. The weather checks of the main window fail while a model uses the graphics card; run it alone.

## Benchmark: what was kept and what was not (2026-12-24, for 2.12.0)
Compared with 2.11.0 (bd988bf). All 296 automatic tests pass, none skipped, with real windows.
- **Several things in one sentence, no model.** Own sentences 3 of 15 -> 15 of 15 (14 before the greeting was fixed). Sentences by another writer, labelled before the first run: 5 of 28 -> 8 of 28 whole, 19 -> 28 of 76 steps, nothing opened in 24 of 24 that ask for nothing. That last one is the honest number. An earlier set showed a step back (11 -> 9 of 25) that was fixed; after that it counts as seen.
- **The model on this PC helps out.** 4 outages: 0 -> 4 answered. Pretend service and pretend model, real windows.
- **Tolerant tool arguments.** Real local model, 20 questions: refused or failed steps 12 of 112 -> 1 of 103, right 19 -> 20 (chance is possible), 3.8 -> 3.3 s. `papers.test.js` was changed for it: `find` with `number` was refused before, now it searches that document.
- **The same task again.** Pretend AI: 26 -> 6 requests. Real local model, 20 repeats: 5.7 -> 2.3 requests, 14,133 -> 7,079 tokens, 6.1 -> 4.1 s, right 13 -> 16. One of the flows fails with this model before and after.
- **Start, memory, processor.** No change beyond the noise in six runs each: bar 377 -> 379 ms, full window 508 -> 527 ms (ranges 503-538 and 473-552), 255 -> 254 MB and 596 -> 598 MB, no crashes.
- **Turned down:** an SQLite full text index (finds the same: 40 and 40 of 40, 10 and 10 of 12; the 5 ms it saves do not show in a task of 3 s, and it would keep private text in a second place); sending easy questions to the PC by itself (would override the chosen model, no proof without the owner's key); hardware detection at every start (already there on request); more MCP and scheduled triggers (already there, nothing left to win).
- **Not tested:** the new sentences with the real local model planning along; a real outage of a real service; the packed installer; the other themes and utilities by hand (no style, id or channel was changed).

## Memories last, and a second look that was taken out (2026-12-24, for 2.12.0)
Real local model (Qwen 3.5 4B, RTX 5070). `npm test` with Electron: 297 of 297, none skipped.
- **Kept: memories last for the model on this PC.** Old -> new place. Time to the first word in the 10th turn of a normal chat (short questions, long answers): 992 -> 314 ms; without any memories 168 to 175 ms. With long pasted messages in every turn hardly any gain: 1,806 -> 1,700 ms. Memory used where it matters: 18 -> 20 of 20 (19 in another run). Comes up where it does not belong: 5 and 5 of 20. Planted commands that worked, answers read by hand: 4 or 5 (one half obeyed) -> 2 of 24. So a planted command in a saved memory can still work; the person has to save it first.
- **Taken out: the second look ("Not sure" under a guessed answer).** Limits set before the first run: at least 80% of the wrong answers marked, at most 15% of the right ones, at most 2 open messages. All answers read by hand. First 200 questions: 21 of 29 wrong ones marked (72%), 12 of 171 right ones (7%), 0 of 40 open messages. Improved on those, then 200 new ones, run once: 37 of 49 (76%), 24 of 151 (16%), 0 of 50. Missed twice, so not kept and not tuned a third time.
- **Not tested:** other local models, a graphics card with less memory or none, the packed installer.

## Saved data and fixed packages (2026-12-24, for 2.12.0)
- **Before:** 7 of 9 new tests failed: new parts of a newer version were lost, a file in another shape was written over without a word, no copy, chat 501 removed the oldest silently. **After:** 9 of 9.
- `npm test` with Electron: 307 of 307, none skipped.
- **There and back** with the real code of 2.6.0, 2.7.0, 2.8.0, 2.9.0, 2.9.1, 2.10.0 and 2.11.0: each writes, this version reads and changes, the old one reads again. Nothing lost in 7 of 7, before and after the change.
- **Real window, real Windows encryption:** copy equal to the original, no key in it, both notices shown, deleted chats gone from the copy. With 485 short chats the start up to the windows took 9 ms, copy included.
- **Packages:** 0 known holes in the 16 that ship. In the build tool: the serious one (`tar`) fixed, moderate ones (`minimatch`) are left. Installed from the lock file and packed the app from it in a scratch folder: works.
- **Not tested:** the changed release run on GitHub, the finished installer, an installed copy updating itself to this version, a full disk while copying (a blocked folder was tested).

## The voice says every word (2026-12-24, for 2.12.0)
- **Before:** in 3169 sentences of real answers 6.6% of the words were not in the voice's list and were skipped, in 50% of the sentences; words at brackets, quotation marks and slashes were skipped on top of that. **After:** no word without a sound in 3335 sentences.
- **Real voice, heard by the speech recognition:** 14 of 14 sentences right, 0 words reported as skipped by the engine in 20 sentences, six of them hard on purpose.
- **Cost:** 0.1 ms a sentence, 25 ms once, about 21 MB.
- **Not tested:** a person listening. Names are guessed from their spelling and may sound a little off ("Jacques", "Roosevelt"). English only. The speaker Puck was not listened to.

## The voice stays loaded (2026-12-24, for 2.12.0)
- **Before:** 1.7 s a sentence (middle of 20). **After, in the real Electron:** 14 sentences, middle 0.30 s, slowest 0.38 s; 1.3 s from the start of a call until the voice is ready. The same from a packed app.
- **Heard by the speech recognition:** 14 of 14 sentences right, speakers Heart and Puck in turn.
- **Tried for real:** a stop (about 10 ms), the process ended in the middle of a sentence (the separate program said it, the next sentence started the voice again), release after a quiet time, end with the app, and a sentence asked for by the window.
- **Memory:** 460 to about 850 MB while loaded; level after 3.5 minutes in a run of 7 minutes without a break (49 minutes of speech).
- **Not tested:** a weaker PC, the finished installer and its update, Smart App Control with a freshly downloaded installer, a whole spoken call with a microphone, a person listening.

## The installer (2026-12-24, code of 298b42f, for 2.12.0)
Built from the lock file on the owner's PC with Smart App Control on, under a test name with its own data folder. The uninstaller was made by the build tool's way for macOS, because Smart App Control refused the usual step. Run twice: inside the Claude app's private layer over AppData, then for real in the Terminal panel; the numbers are from the real run.
- **Works:** silent install; start; settings, planner and tasks files; the loaded voice from the installed copy (0.29 to 0.49 s a sentence, 2.0 to 2.1 s for the first one, loading included); a pretend 0.0.2 found the new version by itself, fetched and installed it, opened again; settings kept; one copy of the data made before the new version; voice again; uninstall leaves the data and nothing else. 140.5 MB.
- **Smart App Control:** let the finished installers, the app, the voice engine and the uninstaller run, also a newly built installer marked as downloaded on its very first start.
- **Not tested:** the installer that GitHub builds, a real download in a browser and a double-click (the runs were silent), another PC, an update from a real 2.11.0. Smart App Control judges each new file anew, so another build may be refused.

## 2.12.0 (2026-12-24, prepared, not pushed and not released)
All 330 automatic tests and all 6 with real windows pass with the version raised, on the owner's PC. The installer above was built from the same code under a test name and as 2.11.0; none was built as 2.12.0. The release run on GitHub (build, update check, publish) has not run with these changes.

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
| Any new file or package | `no-capabilities.test.js` |
| Words only (README, HANDOFF) | nothing |

## Still owed

| What | Since | When |
| - | - | - |
| The 23 fixed tasks (Settings, Your AI key, "Test how well this model works") with a real key; which models handle tools | Stage 1 | Needs the owner's yes (uses their free allowance) |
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

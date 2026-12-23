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
| About 20 small tasks with a real AI service and a free key; which models handle tools | Stage 1 | Needs the owner's yes (uses their free allowance) |
| Research with a real AI service: does it pick good pages, quote exactly and notice disagreements | Stage 2 | Together with the 20 tasks |
| A search with a real Tavily key | Stage 2 | When the owner has made one |
| The packed installer with the new pages (now also the reader and the report page) | Stage 1 | Before the next release |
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

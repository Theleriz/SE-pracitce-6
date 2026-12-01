# AI review log — PR #1 by plan (GitHub #3)

Practice work #13, Task #07 "Simulate an AI-agent review". Author of this log: Don Vladimir (`coldkey12`), Member 3.

| Item | Value |
|---|---|
| Reviewed change | [GitHub PR #3](https://github.com/Theleriz/SE-pracitce-6/pull/3) (PR #1 in the team plan), branch `fix/duration-feedback`, head `d30456f`, base `main` @ `a5eda21` |
| Linked issue | [#1 Improve validation feedback for booking duration > 120 minutes](https://github.com/Theleriz/SE-pracitce-6/issues/1) |
| AI assistant | Bolt.new, Bolt Agent in "Standard" mode (the free plan does not show a model name), 2026-12-01 |
| Mode | Read-only. Bolt's **Plan** toggle was on (no file edits) and the prompt forbids edits and commands |
| Input given to the AI | The PR diff of the code files only (`src/`, `lowcode/`, `docs/lesson-13/ui-check/`), pasted as text. Bolt had no access to this repository |
| Prompt | [`docs/lesson-13/ai-review/prompt.txt`](lesson-13/ai-review/prompt.txt) |
| Full AI answer | [`docs/lesson-13/ai-review/bolt-answer.txt`](lesson-13/ai-review/bolt-answer.txt) |
| Screenshots | [security + performance](lesson-13/ai-review/screenshots/bolt-review-security-performance.png), [tests](lesson-13/ai-review/screenshots/bolt-review-tests.png), [agent mode](lesson-13/ai-review/screenshots/bolt-agent-mode.png) |

## How I ran it

1. Saved the diff: `git diff origin/main...origin/fix/duration-feedback -- src lowcode docs/lesson-13/ui-check`.
2. Opened a fresh chat in Bolt (`/clear`), switched Plan on, pasted the prompt with the diff.
3. First attempt: Bolt started searching its own project files for `tooLongMessage` and `MAX_DURATION` (it is a different project) and then hung for about 12 minutes. I stopped it. No answer came from that attempt.
4. Second message: "the diff is from a different repository, review only the diff text". This produced the answer below.
5. I verified every finding myself on a local clone of this repository (macOS, Node 23). Nothing was accepted because the AI said so.

Classification used:

- **confirmed** — I reproduced it with a command or by reading the exact lines.
- **unverified** — could be true, but I could not prove or disprove it.
- **unsupported** — my check shows the claim is wrong, or the diff does not support it.

## Findings

Line numbers in the "AI said" column are what Bolt wrote. The "Real line" column is what I found in the files at `d30456f`.

| ID | Role | File | AI said line | Real line | AI severity | Claim (short) | Status | My severity |
|---|---|---|---|---|---|---|---|---|
| S1 | Security | `docs/lesson-13/ui-check/duration-message.mjs` | 6 (and 15) | 7 (and 16) | Low | Script imports any module path from `PW_MODULE` and any browser path from `BROWSER` | **confirmed** | Low |
| S2 | Security | `src/contract/roomContract.ts`, `lowcode/appsmith/RoomCheck.js` | ~84, ~38 | 84, 38 | Low | A non-integer, `Infinity` or a string could be echoed into the message | **unsupported** | none |
| P0 | Performance | all | — | — | — | No findings | **confirmed** (agree) | none |
| T1a | Tests | `src/utils.ts`, `src/contract/roomContract.ts` | ~44, ~84 | 44, 84–87 | High | No unit test asserts the new message text | **confirmed** | Medium |
| T1b | Tests | same | same | same | High | Boundary 120 / 121 and the unchanged reason code are not tested | **unsupported** | none |
| T1c | Tests | same | same | same | High | An existing test with the old exact string would fail | **unsupported** | none |
| T2 | Tests | `docs/lesson-13/ui-check/duration-message.mjs` | 30–46 | 31–47 | Medium | The UI script asserts nothing and always exits 0 | **confirmed** | Low |
| T3a | Tests | `docs/lesson-13/ui-check/duration-message.mjs` | 49–58 | 56–67 | Medium | Full-checker part has no "bookings unchanged" check | **confirmed** | Low |
| T3b | Tests | same | 55 | 62 | Medium | The filter `/minute\|120/` also matches unrelated list items | **confirmed** | Low |
| T3c | Tests | same | 49–58 | 56–67 | Medium | The full checker is "the section most likely to touch bookings" | **unverified** | — |
| T4 | Tests | `docs/lesson-13/ui-check/duration-message.mjs` | 8 | 8 | Low | `before` / `after` is only a file-name label, the script compares nothing | **confirmed** | Low |

Totals: 11 claims, 7 confirmed (one of them "no findings"), 3 unsupported, 1 unverified. Bolt's line numbers were off by 1 to 9 lines in the script file, because it counted lines inside the pasted diff. The numbers for `src/` and `lowcode/` were right.

## Verification details

### S1 — confirmed (Low)

Line 7: `await import(process.env.PW_MODULE ? pathToFileURL(process.env.PW_MODULE).href : "playwright-core")`. Line 16 takes `BROWSER` the same way.

I pointed `PW_MODULE` at a harmless file that only prints a line, and the script ran it: [`verification/S1_env_import.txt`](lesson-13/ai-review/verification/S1_env_import.txt).

```
$ PW_MODULE=fake-pw.mjs node docs/lesson-13/ui-check/duration-message.mjs after
FAKE MODULE: top-level code executed by duration-message.mjs
```

It is true, but the value comes from the person who runs the script on their own machine, not from a user of the app. The script is evidence tooling in `docs/`, it is not shipped and not run in CI. I keep it Low and do not ask for a change in PR #3.

### S2 — unsupported

Bolt could not see `parseDuration` (it is not in the diff) and said the claim holds "only if parseDuration is guaranteed to return a finite number". I read it: both copies accept only `/^\d{1,4}$/` and return `Number(text)`, otherwise `NaN` (`src/contract/roomContract.ts:64-68`, `lowcode/appsmith/RoomCheck.js:25-28`).

I ran 15 inputs through `checkRoom` and through the Appsmith copy `RoomCheck.check`: [`verification/S2_probe.txt`](lesson-13/ai-review/verification/S2_probe.txt).

| Input | Result |
|---|---|
| `"121.5"`, `121.5` | old generic message, value not echoed |
| `"1e999"`, `1e999`, `Infinity`, `"Infinity"` | old generic message, no "Infinity minutes" |
| `"121abc"`, `"<b>121</b>"`, `"١٢١"` | old generic message, value not echoed |
| `"0121"`, `" 121 "`, `"121\n"` | "121 minutes is too long…" (only the parsed number) |
| `"9999"` | "9999 minutes is too long…" |
| `"10000"` | old generic message |

Only 1 to 4 ASCII digits can reach the message, and the TypeScript and JavaScript copies gave the same result for all 15 inputs. So the echo risk does not exist. (The `10000` row is a usability point I already raised in my human review of PR #3, not a security one.)

### P0 — no performance findings, confirmed

I read the three hunks. The condition was split into two `if`s (one extra comparison at most) and `tooLongMessage` builds one string. Nothing runs in a loop. The whole `parity.test.ts` file (3 000 generated inputs included) took 35 ms on the branch. I agree there is nothing to report.

### T1 — partly confirmed

Output: [`verification/T1_existing_tests.txt`](lesson-13/ai-review/verification/T1_existing_tests.txt).

- **T1a confirmed.** `grep -rn "too long"` over the test files finds only a test *title* in `src/explain/explain.test.ts:54`, no assertion on the new sentence. The PR description says the same and points to Issue #2. I lowered the severity from High to Medium: the wording test is already planned as Issue #2, and the decision itself is covered (see T1b).
- **T1b unsupported.** The boundary and the codes are tested, Bolt just could not see the test files: `src/utils.test.ts:104` (T06, exactly 120 → available), `src/utils.test.ts:110-113` (T07, 121 → unavailable), `src/contract/data.ts:36-40` (T4 duration 0, T5 duration 121, checked with their reason codes in `roomContract.test.ts`), and `parity.test.ts:27` compares the full result, message included, for `120`, `121` and `999`.
- **T1c unsupported.** `npm test` on the branch: 8 files, 109 passed. The only old-text assertion is `/exceed 120/` in T07, and the new sentence still contains "exceed 120".

### T2 — confirmed (Low)

The script has no `expect`, `assert`, `throw` or `process.exit`. I ran the PR's script against `main` (old message) with the label `after`: [`verification/T2_script_on_old_code.txt`](lesson-13/ai-review/verification/T2_script_on_old_code.txt).

```
one-room desktop start 12:00, duration 121: INVALID_INPUT INVALID_DURATION – Duration must be a whole number of minutes from 1 to 120.
...
exit code: 0
```

It finished with exit code 0 and wrote `ui-after.json` with the old text. So the script records what the page shows, it does not check it. I lowered Medium to Low because the PR presents it as evidence, not as a test, and the real check is Issue #2.

### T3 — partly confirmed

- **T3a confirmed.** `getByTestId("fingerprint")` is used on lines 25 and 49, inside the one-room loop only. The fingerprint element exists only in `src/components/RoomContractChecker.tsx:159`, so the full-checker tab has nothing to compare.
- **T3b confirmed.** In the PR's own `ui-after.json` the `reasons` array has two items, and the second one, "• Bookings may not exceed 120 minutes.", is a static hint from `src/App.tsx:309`, not a validation reason. The run in T2 shows the same.
- **T3c unverified.** "Most likely to touch bookings" is a guess. At rule-engine level it is already guarded: `src/utils.test.ts:202` ("without mutating bookings") and `src/regression.test.ts:25` (R2) pass on the branch. I did not check the same thing through the full-checker page in the browser, so for the UI level I leave it unverified.

### T4 — confirmed (Low)

`LABEL` appears on lines 8, 42, 64 and 69, only inside file names. The T2 run proves it: label `after` on old code produced a file called `ui-after.json`.

## What I did with the findings

| Finding | Action |
|---|---|
| T1a | Passed to Issue #2 (owner `Fedor-Hill`): the regression test should assert the stable parts of the >120 message. No change needed in PR #3 |
| T2, T3a, T3b, T4 | Noted for the team as limits of the evidence script. Not blocking PR #3, because the unit tests are the gate, not the script |
| S1 | No action, see reasons above |
| S2, T1b, T1c | Rejected with evidence |
| T3c | Left open as unverified |

None of the AI findings changes my human review of PR #3. My three review comments (wrong "split it into two bookings" advice, the 5-digit edge, the hardcoded "(2 hours)") were not found by Bolt.

## Update after the author's fix

After my human review the author pushed `82d48f0` and `e5f2199` to PR #3 (head is now `e5f2199`). I re-ran `npm test` (109 passed), typecheck, lint and build on that head and approved the PR.

- The AI review above was done on `d30456f`, and all line numbers in this log refer to that commit.
- On `e5f2199` the reviewed lines moved: `src/utils.ts` 22–24 → 29–31 and 44 → 51, `lowcode/appsmith/RoomCheck.js` 38 → 45. `src/contract/roomContract.ts:84` did not move.
- `docs/lesson-13/ui-check/duration-message.mjs` was not changed by the fix, so S1, T2, T3 and T4 are still valid as written.
- The message text changed ("Shorten it to 120 minutes or less.", and "(2 hours)" is now derived from `MAX_DURATION`). This came from the human review, not from an AI finding. The `S2_probe.txt` output shows the old wording, the conclusion (only 1 to 4 digits reach the message) is the same.

## What I learned from this

- 3 of 11 claims were wrong and all three had the same cause: the AI saw only the diff and guessed about code it could not see (`parseDuration`, the existing tests). Each guess sounded confident.
- The AI rated a missing test as High although the team had already planned it as a separate issue. Severity needs project context.
- The confirmed findings were about the evidence script, which I had only skimmed in my own review. That part was useful.
- The first attempt hung and produced nothing. An AI review step needs a time limit and a retry.

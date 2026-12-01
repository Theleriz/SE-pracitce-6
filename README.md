# Smart Campus Room Availability Checker — team workflow practice

AI-Driven Software Engineering (KBTU), **Practice work #13 (Lesson 13): Team Workflow and Collaboration**.

This repository continues the Smart Campus Room Availability Checker from the previous practices. The team practices the full collaboration cycle on one small, safe change: **improve the validation message for a 121-minute booking request** without changing any booking decision or the fictional booking data.

Workflow: issue → branch → commit → pull request → human review → tests → merge. Nobody pushes directly to `main`.

## Shared acceptance criteria

| ID | Rule |
|---|---|
| AC1 | Start time is in the future. |
| AC2 | Duration is > 0 and ≤ 120 minutes. |
| AC3 | Overlapping bookings are unavailable (touching endpoints are allowed). |
| AC4 | A blocked room is unavailable. |
| AC5 | The result is clear; bookings remain unchanged. |
| AC6 | Invalid inputs show understandable feedback. |

## Requirements

- Node.js 18 or newer (tested with Node 22) and npm
- No account, database or API key is needed. All data is fictional (`src/data.ts`, `src/contract/data.ts`).

## Setup and run

```bash
git clone https://github.com/Theleriz/SE-pracitce-6.git
cd SE-pracitce-6
npm ci
npm run dev        # opens http://localhost:5173
```

The page has two tabs:

- **One-room check (Lesson 12)** — one fictional room, start time + duration + blocked flag. Type a duration (for example `121`) and press **Check availability**. Rules: [`src/contract/roomContract.ts`](src/contract/roomContract.ts).
- **Full checker (Practices 6–11)** — the multi-room checker with the timeline and the optional "Explain availability" feature. Rules: [`src/utils.ts`](src/utils.ts).

## Run the tests and checks

```bash
npm test           # Vitest, all suites (src/**/*.test.ts, server, lowcode/appsmith/parity.test.ts)
npm run typecheck
npm run lint
npm run build
```

Run one file: `npx vitest run src/contract/roomContract.test.ts`.

## Secrets

The optional live explanation model reads `LLM_API_KEY` and `LLM_MODEL` from the server environment only. Copy [`.env.example`](.env.example) to `.env` (git-ignored) if you ever need it; mock mode is the default and needs nothing. Never commit `.env`, keys or tokens.

## Project layout

| Path | Purpose |
|---|---|
| `src/utils.ts` | Rule engine of the full checker (`evaluateAvailability`, `validateInterval`) |
| `src/contract/` | One-room contract (`checkRoom`, `validateInput`), its fixture and tests |
| `src/components/` | React UI (presentation only) |
| `src/explain/`, `server/` | Optional "Explain availability" feature (mock by default) |
| `lowcode/appsmith/` | Low-code copy of the one-room rules and the parity test |
| `docs/` | Reports of the previous practices (Lessons 11–12) |
| `AGENTS.md` | Rules for AI agents and maintainers working on this code |

## Team rules

- Work in a feature branch (`fix/…`, `test/…`, `docs/…`), open a pull request into `main`, link the issue.
- Every PR needs an approving review from a teammate who did not write it; authors do not self-approve.
- `npm test`, `typecheck`, `lint` and `build` must pass before merge.
- Do not change booking logic, AC1–AC6 or the fictional data unless an issue asks for it.

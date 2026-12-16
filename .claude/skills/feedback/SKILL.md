---
name: feedback
description: Gör om Alfreds speltest-feedback till ändringar i PEAKFALL.
disable-model-invocation: true
argument-hint: "<vad du tyckte>"
---
Alfred has playtested and says (in Swedish): $ARGUMENTS

1. Turn the feedback into concrete changes. Prefer tuning values in `src/config/tuning.ts`; change code only when tuning can't fix it. If he pasted JSON from the debug panel's **Copy settings**, apply those values.
2. If something is ambiguous, make the call that makes the game more fun. Ask at most one short question, and only if it really matters.
3. Make the changes, verify (typecheck, tests, build, smoke), add a line to `docs/CHANGELOG.md`, commit.
4. Reply in Swedish: what you changed (short bullets, with before → after for numbers) and what to try now ("ladda om sidan" if the dev server is running, otherwise `/spela`).

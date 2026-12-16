---
name: nasta
description: Bygg nästa milstolpe i PEAKFALL enligt docs/ROADMAP.md och rapportera till Alfred på svenska.
disable-model-invocation: true
argument-hint: "[valfria önskemål]"
---
Build the next milestone in `docs/ROADMAP.md` that still has unticked boxes.

Alfred's wishes for this round (may be empty): $ARGUMENTS

1. Read `CLAUDE.md`, `docs/ROADMAP.md` and the sections of `docs/GAME_DESIGN.md` this milestone touches. Check `git status`, `git log --oneline -5` and `docs/CHANGELOG.md` (if it exists) to see where we left off.
2. Tell Alfred in Swedish, in 2–3 short lines, what you are building now. Don't wait for a reply unless a decision is truly his.
3. Plan with a todo list. Build in small steps and keep the game runnable after each one.
4. Verify: `npm run typecheck`, `npm test`, `npm run build`, and `npm run smoke` once it exists – then look at the smoke screenshots. Fix until everything is clean.
5. Tick the finished boxes in `docs/ROADMAP.md`, add an entry to `docs/CHANGELOG.md`, and commit.
6. Report to Alfred in Swedish, short:
   - **Nytt:** max 5 bullets
   - **Testa:** iPhone only (now): merge the PR when everything is green, wait for the Pages deploy, then "Öppna https://hharald1.github.io/peakfall/ i Safari (ladda om sidan)". On the PC (later): "Skriv /spela".
   - **Känn efter:** the milestone's playtest list
   - 1–2 questions about the feel

If the milestone is too big for one go: finish a playable part, commit, and say exactly what's left – the next `/nasta` continues from there.

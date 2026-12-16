---
name: spela
description: Ge Alfred länken så att han kan testa PEAKFALL på iPhonen (och på datorn när han använder den).
disable-model-invocation: true
---
Get the game in front of Alfred for a playtest. Reply in Swedish, short.

## Now: iPhone only (GitHub Pages)
1. If the project isn't set up yet (no `package.json`), tell Alfred to build the first milestone first, and stop.
2. Make sure the latest work is merged to `main` and that the "Build and deploy to GitHub Pages" workflow run on `main` succeeded (check the Actions runs). If it failed because Pages isn't turned on, give Alfred these steps: github.com/Hharald1/peakfall → **Settings** → **Pages** → **Source: GitHub Actions**, then re-run the workflow.
3. Tell Alfred:
   - **Spela:** https://hharald1.github.io/peakfall/ – öppna i **Safari**.
   - "Vrid telefonen till liggande läge och tryck för att droppa in."
   - If he had the page open before: "Ladda om sidan" (wait a minute after a merge).
4. Only if he says it doesn't work, troubleshoot in Swedish: reload / close the tab and open the link again · check that the latest Pages deploy succeeded · private browsing can block saves.
5. Remind him: tell Claude what he thought (or paste **Copy settings** from the three-finger debug panel).

## Later: on the Windows PC (LAN dev server)
1. Run `npm install` if dependencies are missing.
2. Start `npm run dev` in the background (reuse it if it's already running) and read the Local and Network URLs it prints.
3. Tell Alfred in Swedish:
   - **Datorn:** the Local link (open it in Chrome or Edge)
   - **iPhone:** the Network link – type it into Safari. Also create `qr.png` in the project root with the Network link and tell him he can open it on the PC and scan it with the iPhone camera.
4. Only if he says it doesn't work: same Wi-Fi on both devices · Windows Firewall – allow Node.js on private networks (or set the Wi-Fi to "Privat nätverk") · guest/company Wi-Fi may block devices from reaching each other → use the phone's hotspot, or use the GitHub Pages link instead.
5. Remind him: when he has played, he writes `/feedback` followed by what he thought.

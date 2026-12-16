---
name: spela
description: Starta PEAKFALL så att Alfred kan testa på datorn och på iPhonen.
disable-model-invocation: true
---
Start the game for a playtest.

1. If the project isn't set up yet (no `package.json`), tell Alfred in Swedish to run `/nasta` first, and stop.
2. Run `npm install` if dependencies are missing.
3. Start `npm run dev` in the background (reuse it if it's already running) and read the Local and Network URLs it prints.
4. Tell Alfred in Swedish:
   - **Datorn:** the Local link (open it in Chrome or Edge)
   - **iPhone:** the Network link – type it into Safari. Also create `qr.png` in the project root with the Network link and tell him he can open it on the PC and scan it with the iPhone camera.
   - "Vrid telefonen till liggande läge och tryck för att droppa in."
5. Only if he says it doesn't work, troubleshoot in Swedish: same Wi-Fi on both devices · Windows Firewall – allow Node.js on private networks (or set the Wi-Fi to "Privat nätverk") · guest/company Wi-Fi may block devices from reaching each other → use the phone's hotspot, or `/iphone` to publish the game online.
6. Remind him: when he has played, he writes `/feedback` followed by what he thought.

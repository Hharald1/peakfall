# Getting PEAKFALL onto Alfred's iPhone

Alfred has an iPhone and a Windows PC (no Mac). **Right now he works only from the iPhone.** There are three levels – do them in order. Always guide Alfred in Swedish with numbered steps. He creates accounts and logs in himself: never ask for his passwords, and explain any cost before he pays for anything.

## Level 1 – Playtest on GitHub Pages (free, current setup)
- `.github/workflows/pages.yml` builds the game on every push to `main` and publishes it to **https://hharald1.github.io/peakfall/** (Vite `base: '/peakfall/'`). Pull requests run typecheck, tests and build only.
- One-time setup by Alfred: repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
- Alfred plays by opening the link in Safari (landscape). After a merge, the new build is live in ~1–2 minutes; he reloads the page.
- It's HTTPS, so motion sensors (tilt, with a permission tap) and service workers work here – this also makes M5's hosting step simple: GitHub Pages is the host.

## Level 1b – Playtest over Wi-Fi from the PC (later, when Alfred uses the PC)
- `npm run dev` (Vite with `--host`). Give Alfred the Network URL (e.g. `http://192.168.x.x:5173`) to type into Safari.
- Requirements: PC and iPhone on the same Wi-Fi; Windows Firewall allows Node.js on private networks; the Wi-Fi profile in Windows is set to "Privat".
- Plain HTTP on the LAN means motion sensors (tilt) and service workers won't work here – that's expected.
- Guest or company Wi-Fi often blocks devices from talking to each other: use the phone's hotspot, or move on to level 2.

## Level 2 – Home Screen app / PWA (free, milestone M5)
- Add `vite-plugin-pwa`: manifest (name "PEAKFALL", display "fullscreen", landscape, theme and background colors), generated icons (including a 180×180 apple-touch-icon), offline caching of the built game, `apple-mobile-web-app-capable` and status-bar meta tags.
- Host: **GitHub Pages** (already set up in level 1). Every merge to `main` deploys; no `npm run deploy` needed. Remember the `/peakfall/` base path in the manifest `start_url`/`scope` and the icon URLs.
- Alfred's steps (write them in Swedish): open the link in **Safari** → tap **Dela** → **Lägg till på hemskärmen** → start PEAKFALL from the Home Screen.
- Updates: redeploy, then the app shows "Update available – tap to reload" on next launch.
- iOS limits on the web: no vibration/haptics, audio starts only after a tap, orientation can't be locked (keep the rotate-phone screen).

## Level 3 – Real iPhone app via TestFlight / App Store (milestone M9)
- Wrap the same web build with **Capacitor** (iOS platform). Add native touches: haptics, hidden status bar, landscape lock, icons and splash, safe areas.
- Apple requires a paid **Apple Developer Program** membership for TestFlight and the App Store (99 USD per year when this was written; local prices vary). Alfred enrolls himself with his Apple Account (two-factor authentication on).
- Building an iOS app needs Xcode, which only runs on macOS. Alfred has no Mac, so use a **cloud build service** that builds and signs Capacitor iOS apps on cloud Macs and uploads to TestFlight (options include Codemagic, Capgo Build and Capawesome Cloud). Check current pricing and free tiers online, pick the simplest, and explain the cost to Alfred before he signs up.
- Flow: Capacitor project in the repo → push to GitHub (Alfred creates the account/repo; you guide him) → cloud build → TestFlight → Alfred installs the TestFlight app on his iPhone and plays. The App Store release comes later (screenshots, description, privacy details, review).

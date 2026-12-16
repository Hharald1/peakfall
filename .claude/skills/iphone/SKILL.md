---
name: iphone
description: Få upp PEAKFALL på Alfreds iPhone – först som app på hemskärmen, senare via TestFlight/App Store.
disable-model-invocation: true
argument-hint: "[t.ex. app store]"
---
Follow `docs/IPHONE.md`. Alfred's note (may be empty): $ARGUMENTS

Pick the right step:
- **M5 not done yet:** do the M5 work in `docs/ROADMAP.md` (manifest, icons, service worker, deploy script, update toast) and publish to HTTPS hosting. If earlier milestones aren't playable yet, tell Alfred in Swedish that it's better to finish them first and offer to do it anyway.
- **M5 done:** rebuild and redeploy (an update), then remind him how the Home Screen app updates.
- **He asks for the App Store, TestFlight or a "riktig app":** do M9 as described in `docs/IPHONE.md`. Check the current requirements, prices and the cloud build options online first.

Always: numbered steps in Swedish, Alfred logs in to every service himself (never ask for passwords), and explain any cost before he pays for anything.

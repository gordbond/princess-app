# Ice Castle

A small pixel-art toy for a young child: four short activities (dance, sing, snow, snap) with music and sound effects, and no spoken words. It runs in the browser as an installable web app, works offline, and is meant to be put on a spare phone or tablet.

The app is being built in stages. This version is the grown-ups' device check, used to confirm audio, camera, microphone and motion work on the device before the toy itself is built.

## Privacy

- No accounts, no analytics, no ads, no third-party code or fonts.
- After the first load the app makes no network requests. Camera pictures are never saved or sent.
- `npm run check:security` checks all of this on every build.

## Developing

```
npm ci
npm run dev          # local preview
npm test             # unit tests
npm run lint         # also checks the code runs on iOS 15 Safari
npm run build
npm run check:security
```

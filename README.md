# Comeback Planner

A calm daily and weekly planner that installs like an app and syncs between devices.
Static site (no build step). Data is stored on the device and, when signed in, synced to the owner's own Supabase account with row-level security.

## Notes for changes

- `sw.js`, `gym-log/sw.js`, `rosette/sw.js` and `documents/sw.js` open the saved copy first. Change `VERSION` in each one whose listed files changed, otherwise devices keep the old copy. `appsync.js` is listed in all of them.
- `documents/vault.js` encrypts everything on the device (AES-256-GCM, key locked by the passphrase and by a recovery code). The account rows `app-doc-*` hold only encrypted text. There is no way to recover a vault without the passphrase or the code.
- Content: `S.videos`, `S.shots`, `S.hooks`. Plans are loaded from a private text file (`readPack`), never committed here: this repository is public.
- Trophies are kept in `S.trophies` and are only ever added to.

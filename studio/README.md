# Studio

Private clip storage, automatic editing and scheduled posting for the Content page.

- `setup.sql`: run once in the Supabase SQL editor. Storage and tables only the owner's account can use.
- `function.ts`: Supabase Edge Function named `studio`. Secrets: `EDIT_URL`, `EDIT_TOKEN`, `BUFFER_KEY`.
- `cut.py`: the editing kit the video editor uses. Trims, small captions, clean voice, nothing flashy.
- `mediabunny.js`: unmodified Mediabunny 1.66.8 (MPL-2.0, https://mediabunny.dev). Makes big clips smaller on the phone before upload.
- `fonts/`: Inter (SIL Open Font License 1.1, https://rsms.me/inter).

No keys, clips or scripts belong in this folder.

# Studio

Private clip storage, automatic editing and scheduled posting for the Content page.

- `setup.sql`: run once in the Supabase SQL editor. Storage and tables only the owner's account can use.
- `function.ts`: Supabase Edge Function named `studio`. Secrets: `EDIT_URL`, `EDIT_TOKEN`, `BUFFER_KEY`.
- `cut.py`: the editing kit the video editor uses. Trims, small captions, clean voice, nothing flashy.
- `fonts/`: Inter (SIL Open Font License 1.1, https://rsms.me/inter).

No keys, clips or scripts belong in this folder.

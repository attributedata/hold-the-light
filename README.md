# Hold the light
Year-end game for Attribute Data clients and partners. One static page, no backend, no tracking, no outside requests.

- Run: `cd fonts && npm i --ignore-scripts`, then `python3 build.py` and open `index.html`
- Test: `python3 test.py` (plays full rounds in Chrome: scoring, mouse, touch, keyboard, small screens)
- Settings: `CONFIG` at the top of the script in `src/index.html` (WhatsApp number, reply email)
- Deploy: GitHub Pages serves `main`. The built game sits in the main folder and in `docs/`, so either Pages setting works. Rebuild, commit, push. `python3 preview.py` redraws the link-preview image
- New address: `python3 build.py https://play.example.com`, then add a `CNAME` file
- Logo: `brand/trace.py` made the vector version from the 295x63 website logo. Swap in an official SVG if there is one
- Greeting by name: add `#to=Mei+Ling` to the link. The name stays in the browser and never reaches the server.

## The board
Supabase project `hold-the-light` (Singapore). The page can only call `board`, `log_crossing`, `remove_crossing` and `get_in_touch`. The tables sit in a private schema. The database works out the distance from the steering trace, and keeps each browser's best run. The tally stays up: `db/005_keep_board.sql` took away the closing date and the January wipe that `db/001_board.sql` set up.
- Hide a name: set `hidden` to true on its row in `private.crossings`
- Names to refuse: add lowercase words to `private.blocked_words`
- Free projects pause after a quiet spell. The game still works; the board says it is out of reach until the project is resumed

## Confirmation emails
When someone leaves an email in the form, `supabase/functions/contact-receipt` sends them a copy from contactus@attributedata.com through Resend. It needs one secret in Supabase, `RESEND_API_KEY`. Until that is set, entries wait and are sent once it is, for up to 7 days.

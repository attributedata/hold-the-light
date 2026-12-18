# Hold the light
Year-end game for Attribute Data clients and partners. One static page, no backend, no tracking, no outside requests.

- Run: `cd fonts && npm i --ignore-scripts`, then `python3 build.py` and open `dist/index.html`
- Test: `python3 test.py` (plays full rounds in Chrome: scoring, mouse, touch, keyboard, small screens)
- Settings: `CONFIG` at the top of the script in `src/index.html` (WhatsApp number, reply email)
- Deploy: GitHub Pages serves `docs/` on `main`. Rebuild, commit, push. `python3 preview.py` redraws the link-preview image
- New address: `python3 build.py https://play.example.com`, then add a `CNAME` file in `docs/`
- Logo: `brand/trace.py` made the vector version from the 295x63 website logo. Swap in an official SVG if there is one
- Greeting by name: add `#to=Mei+Ling` to the link. The name stays in the browser and never reaches the server.

## The board
Supabase project `hold-the-light` (Singapore). The page can only call three functions: `board`, `log_crossing`, `remove_crossing`. The tables sit in a private schema. The database works out the distance from the steering trace, keeps each browser's best run, and wipes everything after 31 January 2027. The migration is `db/001_board.sql`.
- Hide a name: set `hidden` to true on its row in `private.crossings`
- Names to refuse: add lowercase words to `private.blocked_words`
- Free projects pause after a quiet spell. The game still works; the board says it is out of reach until the project is resumed

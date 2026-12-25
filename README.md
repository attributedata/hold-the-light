# Hold the light
Year-end game for Attribute Data clients and partners. One static page, with a small public board and Google Analytics.

- Run: `cd fonts && npm i --ignore-scripts`, then `python3 build.py` and open `index.html`
- Test: `python3 test.py` (plays full rounds in Chrome: scoring, mouse, touch, keyboard, small screens)
- Settings: `CONFIG` at the top of the script in `src/index.html` (WhatsApp number, reply email)
- Deploy: GitHub Pages serves `main`. The built game sits in the main folder and in `docs/`, so either Pages setting works. Rebuild, commit, push. `python3 preview.py` redraws the link-preview image
- New address: `python3 build.py https://play.example.com`, then add a `CNAME` file
- The otter question is the first section after the result, above the board. Answering is optional; a right count adds 100 m (`OTTERS`), and a boat already on the board is logged again with it. The page sends which groups it sent (`p_swims`, one bit per swim) and the answer (`p_count`); `db/011_otter_count.sql` checks the shape and adds the 100
- "Open the logbook" on the start screen only shows once someone has finished a crossing in that browser (`htl-done`)
- Logo: `brand/trace.py` made the vector version from the 295x63 website logo. Swap in an official SVG if there is one
- Greeting by name: add `#to=Mei+Ling` to the link. The name stays in the browser and never reaches the server.

## The address on the card
The card prints `CONFIG.short`, tinyurl.com/holdthelight (made by Jo). For visits to show as "card" in Google Analytics it must forward to `https://attributedata.github.io/hold-the-light/?s=im`. Cards saved on 19 Dec 2026 before about 01:25 carry attributedata.vercel.app or the GitHub address.

## The board
Supabase project `hold-the-light` (Singapore). The page can only call `board`, `log_crossing`, `remove_crossing` and `get_in_touch`. The tables sit in a private schema. The database works out the distance from the steering trace, and keeps each browser's best run. The tally stays up: `db/005_keep_board.sql` took away the closing date and the January wipe that `db/001_board.sql` set up.
- Hide a name: set `hidden` to true on its row in `private.crossings`
- Names to refuse: add lowercase words to `private.blocked_words`
- Free projects pause after a quiet spell. The game still works; the board says it is out of reach until the project is resumed

## Counting (Google Analytics)
Put the measurement ID in `GA` at the top of `build.py` and rebuild. Empty means nothing is counted. Google's script runs in `count.html`, a hidden frame that can't see the game, the links or the form. It only gets what `track()` passes on (`src/track.js`). Never pass names, boat names, contact details or anything typed: Google's terms count names and usernames as personal data. `board_log` carries `player_code`, the first 8 characters of `token_hash` in `private.crossings`, so a boat's name can be looked up on our side.
- Where visits come from: `?s=wa` WhatsApp, `?s=em` Outlook email, `?s=mc` Mailchimp, `?s=sh` shared by a player, `?s=im` card image, `?s=li` shared on LinkedIn, `?s=ar` the LinkedIn article. The same codes work as `?utm_source=im`. tinyurl.com/holdthelight carries no label, so visits from the card mostly show as Direct. Put it before `#to=Name`.
- Pages: each part of the scroll sends a page view of its own, such as `/hold-the-light/customers`, the first time someone stays on it for a second. `section_time` carries the seconds
- Events: game_start, game_finish, game_skip, message_open, board_log, section_time, quiz_answer, card_save, share, follow_click, contact_click, website_click, generate_lead, feedback_send, music_toggle

## Feedback
The "What did you think?" form saves to `private.feedback` (`db/006_feedback.sql`). Nothing public can read it. A name is only kept when the player ticks that the comment may be quoted.

## Daily tables
`supabase/functions/daily-tables` emails the contacts, feedback and tally as CSV files at 23:55 Singapore time (`db/009_daily_tables.sql`). It goes to the `tables` addresses in `private.recipients`.
- Stop it: `select cron.unschedule('daily-tables');`
- Send one now: `select private.start_export();`

## Confirmation emails
Every entry also sends the team a "New enquiry from the game" email, to contactus@attributedata.com, with the other `enquiry` addresses in `private.recipients` on cc. Replying goes to the person.

When someone leaves an email in the form, `supabase/functions/contact-receipt` sends them a copy from contactus@attributedata.com through Mailgun or Resend. It needs one secret in Supabase: `MAILGUN_API_KEY` (the DNS is already set up for Mailgun; `MAILGUN_DOMAIN` is optional) or `RESEND_API_KEY`. Until that is set, entries wait and are sent once it is, for up to 7 days.

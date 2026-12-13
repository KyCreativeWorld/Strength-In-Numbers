# Connecting a Google Sheet

Levels can live in a Google Sheet. The game reads them when the page loads, and (optionally)
saves edits made in the in-game level editor back to the sheet.

## 1. Create the sheet

1. Make a new Google Sheet and rename the first tab to `Levels` (or change `tab` in `js/config.js`).
2. Put this header in row 1, one word per column, A to I:

   `id | name | lives | monsterCount | travelTime | spawnInterval | labelsMin | labelsMax | rules`

3. Add one row per level. Example:

   | id | name | lives | monsterCount | travelTime | spawnInterval | labelsMin | labelsMax | rules |
   |----|------|-------|--------------|------------|---------------|-----------|-----------|-------|
   |    | Odds & Evens | 3 | 8 | 16 | 4 | 1 | 1 | odd; even |
   |    | Mix It Up | 3 | 12 | 20 | 3.5 | 1 | 3 | odd; even; moreThan:1-9; tensPlace:1-9 |

   - `id` can stay blank; the game fills it in the next time it saves.
   - `rules` is a list separated by `;`. Names come from `js/rules.js`: `odd`, `even`, `moreThan`,
     `lessThan`, `multipleOf`, `onesPlace`, `tensPlace`, `hundredsPlace`. Rules that take a number add `:from-to`.
   - Bad values are corrected automatically (clamped to allowed ranges); rows that can't be used are skipped.
   - Row order = level order in the menu.

## 2. Read from the sheet

1. Click **Share** and set General access to **Anyone with the link: Viewer**.
2. Copy the sheet id from its URL (`docs.google.com/spreadsheets/d/<ID>/edit`) into `sheetId` in `js/config.js`.

That is enough to load levels.

**Serve the page over http.** Google only allows the sheet to be read by pages served from a web address,
not by a file opened by double-clicking `index.html` (that shows "Could not load the sheet: Failed to fetch").
From this folder run `python3 -m http.server 8000` and open http://localhost:8000. Saving to the sheet (step 3)
works either way. If the sheet can't be loaded, the game falls back to the built-in levels
and does not write anything to the sheet.

## 3. Save edits to the sheet (optional)

Browsers can't write to a Google Sheet without a small script, so:

1. In the sheet: **Extensions > Apps Script**. Replace the contents with `apps-script/Code.gs`, then save.
2. **Deploy > New deployment > Web app**. Execute as: **Me**. Who has access: **Anyone**. Authorize when asked.
3. Copy the **Web app URL** into `scriptUrl` in `js/config.js`.

Now every add/edit/delete/reorder in the level editor (and every Import) overwrites the tab with the full
level list a moment later. The status line on the Edit levels screen shows whether it saved.

Notes:
- Anyone who has the web app URL can overwrite the tab, so don't share it publicly. If the site will be public,
  skip this step and edit levels in the sheet directly (read-only mode is safe).
- If you change the script, deploy a **new version** (Deploy > Manage deployments > edit) for it to take effect.
- Because the whole tab is overwritten, edits made directly in the sheet are picked up by reloading the game page
  or pressing **Reload from sheet** (only do that before making edits in the game, or the sheet's version wins).

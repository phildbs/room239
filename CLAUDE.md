# Room 239 Classroom: handoff notes for Claude sessions

Read this first. More than one person (and more than one Claude session) edits this repo, so keep this file current: when you finish a piece of work, update **Status** and **Next up** below in the same commit.

## What it is
A classroom tool for a high school teacher, served at room239.com (GitHub Pages from `main`, `CNAME` file). Plain HTML, CSS and JS modules. No build step, no package.json, no tests. Edit the files and reload.

Three views, chosen by URL hash (`js/app.js` router):
- `#teacher` (default): the workspace, with tabs Live, Planner, Seating, Roster, Schedule and Settings
- `#projector`: the student-facing screen (press F for full screen)
- `#remote`: the phone remote, with bottom tabs Live, Screen and Students

## Data and privacy
- No student data lives in this repo. Rosters live in a private Firebase project (`js/config.js`, public by design; access is controlled by Firebase Auth and Firestore rules). Never commit real student names, including in screenshots or test fixtures.
- `js/store.js` has three modes: `firebase` (GitHub Pages), `cloud` (inside a Claude artifact, via `window.claude.use('db')`) and `local` (browser only). Docs are `app/config`, `live/state`, `classes/<id>` and `rooms/<id>`.
- Projector privacy: it shows display names only, never last names, tallies or flags.
- **Firestore refuses a list directly inside a list** (`[[a, b], [c]]`), and the whole document then fails to save ("Last change didn't save"). Local mode doesn't care, so local tests miss it. Wrap inner lists in objects (`[{ ids: [...] }]`, or name them: `{ left: [...], right: [...] }`). `write()` in `store.js` logs a console error naming the spot if one slips through, and converts the two old shapes that were once saved this way (tile layout, random groups).
- Save status: `store.js` counts changes the server hasn't confirmed yet (`S.saving`), notes the last confirmed save (`S.savedAt`), a refused save (`S.saveFailed`) and the browser being offline (`S.offline`). These go out on their own `onStatus()` channel so they don't redraw every tab. `statusText()` in `app.js` turns them into the label in the top bar and on the phone remote: Saving…, All changes saved, Offline · will save when back online, Last change didn't save. On phones the "saved" state shrinks to a green check. Local mode always says "This device only". To test it without the real server, intercept the three `gstatic.com/firebasejs` modules in Playwright (route `**/firebasejs/**`) with small fakes that can be slow, refuse a save, or hang while offline. Make the fake `setDoc` refuse lists inside lists like the real one.

## Files
| File | Role |
|---|---|
| `js/app.js` | Router, workspace shell (one top bar: brand, tabs, sync status, "Open projector" split button with link menu), remote mount, onboarding, sign-in |
| `js/ui.js` | Shared UI helpers: `icon(name)` inline SVG set, `initMenus()` for `<details class="menu">` pop-ups, `confirmTap()` for two-tap destructive buttons, `flashLabel()`, `foldCard()` / `foldOpen()` / `initFolds()` for folding cards, `LOGO` (the room-from-above mark; `index.html` has the same drawing as the tab icon, so change both) |
| `js/live.js` | Live dashboard and phone remote (same DOM; `remote: true` adds `.is-remote` and bottom tabs via `data-rt` / `data-tab`) |
| `js/actions.js` | Shared actions: cold call, pass, timer, blank, widgets, live class |
| `js/planner.js` | Planner tab: a Mon–Fri week of class periods with a note box and done checkbox per class meeting. `savePlan()` / `savePlanSoon()` are shared with the Live tab's Notes card |
| `js/projector.js` | Student screen |
| `js/seating.js`, `js/roomview.js`, `js/pdf.js` | Seating builder, room drawing, printable sub chart |
| `js/roster.js`, `js/schedule.js`, `js/settings.js` | The other tabs |
| `js/util.js` | Pure helpers (schedule detection, names, shuffle, `keyName`) |
| `js/calendar.js` | 2026–27 A–G block rotation calendar |
| `sw.js` | Service worker (registered at the end of `app.js`, not inside the Claude artifact). For this site's own files it always asks the server first (`cache: 'no-cache'`, a quick 304 when unchanged), marks what it returns `Cache-Control: no-cache` so the tab's memory cache can't reuse an old file, and falls back to its saved copy when offline. Keep it network-first: a cache-first worker would freeze teachers on an old version. Cross-origin requests (Firebase, fonts) pass straight through. |
| `app.css` | All styles. The header comment explains the design rules; tokens are on `:root` with `light-dark()` for dark mode |

## Design rules (from the Nov 2026 redesign; keep to them)
- Font: Atkinson Hyperlegible Next. Use 500 for controls, 600 for headings and 700 only for names. Its slashed zero is built in and can't be turned off; that's accepted.
- White cards (`.card`) on a grey page (`--page`). Use brand green only for the one main action and for "on" states.
- One control per kind of choice: `.sw` switch for on/off, `.seg` segmented for pick-one, `<details class="menu">` for rare actions, `.btn.quiet` / `.ic` for minor ones.
- Don't add duplicate toggles. Each projector element has exactly one switch on the Live tab's "On the projector" card (Groups too; the Groups tile only has a one-way "Show on the projector" button). Banner and agenda use the class's `banner.on` / `agenda.on`; the switch also turns `live.widgets.banner/agenda` back on if an older setup had them off. Chart and timer use `live.widgets`.
- "Follow the bell schedule" (`live.auto`) is an item in the Live class picker menu. Projector theme lives in Settings only.
- Workspace light/dark is Settings → This device → Appearance (Automatic, Light, Dark). It is saved per device in localStorage (`room239-appearance`), not in Firebase, and sets `data-theme` on `<html>` via `applyAppearance()` in `js/ui.js`. It never applies to the projector, which has its own look.
- Pass, +1 and Done appear only once a student has been called. Timer ±1 buttons appear only while it runs.
- Destructive actions take two taps (`confirmTap`) and live in ⋯ menus.
- Folding cards: less-used cards fold up, with a one-line summary shown only while folded. Build them with `foldCard()` (or `<details class="card fold" data-fold-key="…">` plus `foldOpen(key, default)` when the markup is inline). Each device remembers what's folded (localStorage `room239-folds`, saved by `initFolds()`). Settings cards start folded. On Schedule, Block rotation and Special days fold. On Seating, Room, Add to the room, Shuffle rules and Saved arrangements fold. Roster stays unfolded. On the Live tab, Cold call, Timer, Notes and On the projector fold with a chevron in their header (a `.fold-tg` button, state in localStorage `room239-live-open`, the same object as Banner/Agenda/Attendance); a folded card shows a live summary such as "12 of 24 left" or "Running · 3:42". They aren't `<details>` because their headers hold menus and the Blank button. Keep buttons and menus out of a `<summary>` (a click there toggles the card), and keep each summary short and up to date in `render()`.
- Roll animation is one setting: Instant (rollLen 0), Quick (2), Standard (3.5, near miss) or Dramatic (5.5, near miss). `actions.coldCall` uses `rollLen ?? 3.5`, so 0 means instant.

## Status (last updated 2026-11-29)
Redesign is done on every tab: shared visual system, Live tab, phone remote, Settings, Roster, Seating and Schedule.
- Settings has an Appearance choice (Automatic / Light / Dark) for the workspace and phone remote.
- New logo (classroom from above), also the browser tab icon.
- The save label now follows every change (Saving… / All changes saved / offline / didn't save) and shows on phones too. Server retries after a dropped connection now wait about a second instead of looping.
- Less-used cards fold up with a summary line (Settings, Schedule, Seating side panel), remembered per device.
- `sw.js`: a normal refresh always loads the newest version after an update (no more 10-minute wait or half-updated blank pages), and the app opens without internet.
- Seating: Clear unlocked seats and the room actions (new, duplicate, delete) are in ⋯ menus with two-tap confirms. "Shuffle rules" and "Saved arrangements" are `details.fold` cards (open state kept in `ui.open`, since the side panel redraws on every change; fold contents go in `.fold-body` because `<details>` children don't get the card's grid gap). The canvas is a card with a legend under it (seats mode only).
- Roster has a Notes column (`student.note`, also in the add form) for private teacher notes like home language or pronouns. It is teacher-only: never show it on the projector or anywhere students can see.
- Roster paste (`parseRoster` in `util.js`) reads `Last, First, Goes by, Notes` per line (commas or spreadsheet tabs; the last two are optional, extra commas stay in Notes). Pasting a student already on the roster fills in their Goes by / Notes instead of skipping them.
- Projector looks: Chalkboard, Daylight, High contrast, Ocean, Paper, Grape, Slate (`settings.theme`, picked from colour tiles in Settings → Projector). Theme tokens are `[data-pt=…]` rules in `app.css` (not `:root`-only, so the Settings tiles can preview them); add a new look there and in `THEMES` in `settings.js`. Two looks follow the class on the projector: `cbold` (dark, high contrast) and `clight` (pale tint, board in a deep shade). Their CSS mixes everything from `--cc`; `setClassLook()` in `util.js` sets `--cc` plus a highlight brightened (`--ccBright`) or deepened (`--ccDeep`) until it shows on that look. The projector sets these on `<html>` on every render; the Settings tiles preview them in the live class's colour. With no class colour they use the brand green.
- Class colours: `class.color` (hex, or '' for none), picked from the Colour menu on the Roster tab. Without a pick, `classColor()` in `util.js` uses a default per block letter. It shows as a stripe and a dot by the class name on the projector, and as dots in the Roster class list and the Live class picker.
- Settings → Cold call → "Use the class colour" (`settings.callColor`, off by default) sets `--pacc` / `--paccInk` on the projector's `#pjChart`, so the roll, the winner and the name card use the class colour. It falls back to the look's own highlight when the colour would vanish (`lum()` in `util.js`: near-black on dark looks, very pale on Daylight/Paper).
- Schedule: bell times are read-only with an Edit button (`editingBells`), "Right now" points to the Live picker instead of a second auto switch, 5 upcoming days, "Remove the calendar" is in a ⋯ menu. The 30 s refresh skips the rotation card while its menu is open, so close the menu (`closeMenu`) before an action that should redraw it.

- Planner tab (Nov 2026): a week grid like a paper plan book. Rows are periods, columns Mon–Fri, each cell the class that meets then (from the block rotation or the fixed schedule) with its colour, a note box and a done checkbox. Arrows, Today and Pick a date move between weeks; weekends open on the coming week; off days show their name. On phones it shows one day with a Mon–Fri switcher. Notes are `class.plans['YYYY-MM-DD'] = { text, done }` on the class doc (empty ones are deleted). They are teacher-only, like `student.note`: never show them on the projector.
- Planned agendas: each Planner box has "Plan the agenda" and a copy button, both opening a day editor (`<dialog>` in `planner.js`) with the note, the agenda (a textarea, one item per line, `-` for a sub-item; `textToAgenda()` keeps ids and ticks of unchanged lines) and "Copy to another class" (any class meeting in the next 4 weeks; notes and/or agenda; two taps if it would replace something). A planned agenda is `plans[day].agenda = { title, items }`. `class.agenda` is still what the projector shows: on the day, `agendaFor(cls)` in `util.js` returns the planned agenda until `class.agenda.day` says today's has been loaded. All agenda edits go through `editAgenda(c, day, fn)`, which for today updates `class.agenda` and keeps a copy in that day's plan. Always read the agenda with `agendaFor()` (Live, projector), never `cls.agenda` directly.
- Live tab: a Notes card edits the same note for the class on the projector, for today if it meets today, else its next meeting (`noteDay()` in `util.js`), and shows "Last time" (`lastNote()`). Clicking the date at the top opens the Planner. Cold call, Timer, Notes and On the projector can fold.

- Live tab tiles can be arranged (Nov 2026). "Arrange tiles" at the bottom of the Live tab turns each tile into a bar with a drag handle, ↑ ↓, ⇄ (other column, computer only) and ✕ (hide), plus an "Add a tile" tray; ⋯ has "Go back to the standard layout". The layout is saved in `settings.layout` (app/config) as `{ desk: { left, right }, phone }` (`layoutDoc()`), so it's the same everywhere: `desk` is two columns for computers (an array of two in the app, after `normLayout()`), `phone` is one list for the phone remote's Live tab (its Screen and Students tabs always show the projector card and attendance). Tiles are sections with `data-tile`; the ids and names are `TILES` in `util.js`, defaults `DEFAULT_LAYOUT`, cleanup `normLayout()`. `placeTiles()` in `live.js` moves only out-of-place tiles so typing keeps focus. A new tile needs: a `data-tile` section in `live.js`, an entry in `TILES` and `TILE_DESC`, and (optionally) a place in `DEFAULT_LAYOUT`; existing saved layouts won't show it until it's added from the tray. Hiding a tile only hides it on the teacher side (a running timer stays on the projector).
- Random groups tile: people per group 2–5, "Make groups" (skips students absent today; extras join groups so none is smaller than asked). Groups live in `live.groups = { cls, size, list: [{ ids }], show }` (read them with `groupLists()`) (`makeClassGroups`, `showGroups`, `clearGroups` in `actions.js`; `makeGroups()` in `util.js`). On the projector they replace the seating chart (display names only), switched on the "On the projector" card. While groups are shown, the cold-call roll isn't visible on the projector.

## Next up
- Ideas not built yet: a printable week, dragging a box onto another day to copy it, more tiles (time left in the period, hall pass, participation list, links, a second timer), saved layouts per kind of day.
- Check dark mode and phone widths (390 wide) on every tab after changes.

## How to check your work
No server is needed. To test without Firebase, serve the folder and swap `js/config.js` to `export const FIREBASE_CONFIG = null;` **without committing it**, or intercept that file in Playwright. That puts the app in local mode, where onboarding creates fake data. Take screenshots at 1440 wide and 390 wide, and watch the console for errors. The service worker installs during tests; if a Playwright route seems to be ignored, create the context with `serviceWorkers: 'block'`. To test caching itself, serve a copy of the site with `Cache-Control: max-age=600` (like GitHub Pages), change a file, and check that a normal reload picks it up.

## Publishing to room239.com (read this before you finish)
The people who ask for changes here are teachers, not developers. More than one teacher works with Claude on this repo (Dave among them). They will say "deploy it", "make it live", "put it on the site" or "just do it for me". They don't know git, and they won't open GitHub to click buttons. You do the whole publish for them.

Talk to them in plain words. Don't say PR, merge, branch or commit without explaining it. Say "the change is saved but not on the website yet", then "it's live now".

Steps:
1. **Before starting**, fetch `main` and start your branch from it, because the other teacher may have published since. If your session's branch was already merged, reset it to `origin/main` first.
2. **Make and check the change** (see "How to check your work"). Update **Status** and **Next up** above in the same commit.
3. **Push the branch and open a pull request into `main`** with the GitHub tools. Short title, plain description of what the teacher will see.
4. **Ask once whether to publish it now** ("Want me to put this on the live site?"), unless they already said to publish. Merging changes the site students and the class see, so get a yes for each change.
5. **Merge it yourself** with the GitHub merge tool (merge method `merge`, pass the head SHA). Don't send them to GitHub to click the button.
6. **Tell them it's live** and what to look at. GitHub Pages takes 1–2 minutes, then a normal refresh shows the new version (`sw.js` takes care of browser caching, so no hard refresh is needed). Pages that stay open, like the projector, keep the old version until they are refreshed. Cloud sessions often can't open room239.com (the network blocks it), so say you couldn't check it yourself and tell them to refresh the site and what they should see.

If the pull request can't merge because the other teacher changed the same files, merge `main` into your branch, fix the conflicts, check again, push, then merge. Never force-push `main` or push to it directly.

## Git
- Work on a feature branch and open a PR into `main`. Merging into `main` publishes the live site (see above).
- Write short commit messages that say what changed for the teacher.

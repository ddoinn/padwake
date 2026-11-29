# Padwake: plan

What's next for Padwake, and the decisions behind it. The PS5 measurements the UI follows are in the sibling repo
`ch-night` (`design/ps5/`); code comments that say "row A…" mean rows in `ch-night/PLAN.md`. Rows here are "B".

## Decisions (2026-11-07, Madhav: "lock it")

1. **Next up: four features.** Display settings per game (B2), collections and smart lists (B3), a monthly and yearly
   recap for each user (B1 + B4), and a PS5-feel polish pass (B5).
2. **No game recommendations.** Neither "pick for tonight" from your own library, nor games you don't own, nor an
   AI chat ("kind of ass right now"). Don't propose them again unless Madhav asks.
3. **Later, not now:** the real trophy case (game achievements as trophies). PlayStation / Switch controllers moved
   up: they are next, as row C1 (Madhav, 2026-11-07: "I mostly don't use Steam... It's more for PlayStation and
   Switch controls"). Context for the trophy case: every game, from any store, gets Padwake's six trophies.
   Real achievements show only where the game keeps an unlock file Padwake reads (`library/progress.rs`); Epic,
   GOG, Xbox and EA app achievements aren't read.
4. **Recaps need a session log, which starts when B1 ships.** Today only totals are kept (time, sessions, first and
   last played), and trophies have no dates. Months before B1 can't be shown. A "so far" view of the current month
   is always there, so nobody waits for the 1st.
5. **Who owns what.** Display profiles and your own collections are shared, like games and settings. Smart lists,
   the session log and recaps belong to each user, like the Journal.
6. **Standing rules still apply.** Nothing the player can set (journal status, rating) earns a trophy. Sony's
   assets, names, font and sounds never ship. No 3D controller or connect animation. Home's measured speed and idle
   cost (`docs/performance.md`) must not get worse.

## Working on the Avita

- Rust: set `CARGO_HOME` and `RUSTUP_HOME` under `W:\system\tools\rust` and put `cargo\bin` on PATH.
- Line endings differ per file and there's no `.gitattributes`: edit with tools that keep them, and check
  `git ls-files --eol` before committing.
- Gates: `cargo test --lib --locked` in `app/src-tauri/`, and the UI probe checks listed in `DEVELOPMENT.md`.
- Test library: `W:\games-test`. Pushing needs a `ddoinn` token.

## Rows

Rows run in order: B2, B3 and B5 all touch `app/ui/home/home.js`, and B1 and B2 both touch
`app/src-tauri/src/games/mod.rs`. Each row's "done when" is red if any check misses; write what was measured into
the row when it's done. B1 is worth a release of its own, so the log starts collecting sooner.

### Row B1: Session log (each user's)
- **Outcome:**
  - Each finished session adds one line to `data\users\<id>\sessions.jsonl`: game id, start, end, seconds. It's
    written where `library::record_session` already records time, and goes to whoever started the game.
  - The log goes in the GitHub backup (`library/portable.rs`). A restore merges by game id and start time, so the
    same session is never counted twice, and no session from either PC is lost.
  - No UI in this row.
- **Done when:** a stand-in game from `W:\games-test`, played twice, leaves two lines in that user's log, and its
  seconds match the time `play.json` added. Unit tests: an append survives a crash mid-write (no broken line is
  read back), backup merge doesn't double or drop sessions, and a second user's session lands in their own file.
- **Owns:** `app/src-tauri/src/library/mod.rs` (record_session), a new `app/src-tauri/src/library/sessions.rs`,
  `app/src-tauri/src/library/portable.rs`.
- **Done (2026-11-07), measured:**
  - On the Avita, a debug build with its own data dir and `Hades` from `W:\games-test` (the 5 s stand-in), played
    twice from Home with the test pad, left two lines in `users\<id>\sessions.jsonl`:
    `{"game":"hades","start":1794076117762,"end":1794076122762,"secs":5}` and
    `{"game":"hades","start":1794076151552,"end":1794076156552,"secs":5}`. `play.json` went from 0 to 5 to 10 s and
    2 sessions; its `firstPlayed` is the first line's start and its `lastPlayed` the second line's end.
  - Unit tests: `appends_survive_a_crash_mid_write`, `a_backup_merge_never_doubles_or_drops_sessions`,
    `sessions_add_playtime_and_go_to_the_players_log` (second user, own file), `a_backup_from_before_the_session_log_reads_with_none`.
    `cargo test --lib --locked`: 95 passed, 12 ignored.
  - Also touched, outside the owned files: `app/src-tauri/src/cloud/backup.rs` builds the gist, so it now hashes,
    uploads and restores the log too (merged with what the gist holds, like the games).
  - For B4: sessions keep the game id they were played under. A game whose id differs between two PCs shows as two
    ids in a merged log; match by `portable.rs`'s rules if that ever matters. A PC still on 0.3.4 that uploads drops
    the log from the gist, but the next upload from a PC with B1 puts it back (its own log is merged in).

### Row B1b: Log everything cheap about play (each user's)

Decisions (2026-11-08, Madhav: "log everything you can so that we can make detailed stats"):
1. Padwake writes down what it can learn cheaply about each session, so later rows can build detailed stats. No UI.
2. All of it stays on the PC, except the user's own private backup gist.
3. Never logged: FPS, GPU or temperature sampling, single keys or buttons, window titles, search text, note text.
4. It mustn't cost anything you'd notice: running-game CPU and Home idle cost stay within `docs/performance.md`.
   Only OS events and job counters, with idle checked at most once a minute.

- **Outcome:**
  - Each line in `sessions.jsonl` gets new optional fields. Lines from B1 still read.
    - Where the time went: seconds with the game in front, Home (any Padwake screen), Control Center, or another app
      in front. This comes from `games/front.rs` foreground events, Guide, and the page reporting its top screen.
      Windows' alt-tab switcher, taskbar and desktop don't count as another app. After alt-tab, the window picked
      sometimes gets no event, so each event arms a single re-read of the foreground 500 ms later.
    - Idle seconds: stretches of 5+ min with no pad, keyboard or mouse input, checked once a minute.
    - Launch to first window (ms). Where it was launched from: Home, Library, Search or Switch Game.
    - How it ended: quit, Close Game, crash (a non-zero exit, with the code) or Padwake restart.
    - The job's CPU time and peak memory, read once at the end. Best effort: processes outside the job aren't counted.
    - At start and at end: pad name, connection and battery; display mode and HDR; AC or battery, and battery %.
    - Guide opens, screenshots taken, Padwake trophies earned, achievements before→after (when an unlock file
      exists), and the Padwake version.
  - Media apps (YouTube, Netflix, …) log lines too, with `"kind":"media"` and the app. They add no playtime.
  - A session cut short by a Padwake restart is still logged. A small file next to the log is updated once a minute
    while a game runs. At the next start it becomes a line ending "restart", and its time counts up to the last
    minute seen, so the log and `play.json` still agree.
  - A new `users\<id>\events.jsonl` with dated events: journal status set or cleared, rating changed, note edited
    (no text), user switched to, Padwake started and stopped. It goes in the backup and merges without doubles.
  - `addedAt` on library games (shared) was already there: every game gets it when its folder joins (0.1.0).
- **Done when:** unit tests for every field and for the backup merge of events. A live debug run (own data folder,
  test pad) of a stand-in from `W:\games-test` plays two sessions, one ended with Close Game and one alt-tabbed, and
  their lines show the right values. `cargo test --lib --locked` passes, and so do the UI probe checks in
  `DEVELOPMENT.md`. Running-game CPU and Home idle cost are measured against `docs/performance.md`.
- **Owns:** `app/src-tauri/src/library/{sessions,events,jsonl}.rs`, `games/{mod,stats,session,front}.rs`, the backup
  (`library/portable.rs`, `cloud/backup.rs`). `from` and the top-screen report in `app/ui/{app,host}.js`,
  `home/home.js`, `library/library.js`, `search/search.js`.
- **Done (2026-11-08), measured:**
  - On the Avita, a debug build with its own data dir, the test pad and `Stand-in Long` from `W:\games-test`
    (before the review fixes) logged, in `users\<id>\sessions.jsonl`:
    - Close Game: `"from":"home","ended":"close","launchMs":164,"front":{"game":10,"home":0,"controlCenter":8,
      "other":0},"cpuMs":187,"peakMb":25,"guide":1`, display `1920×1080@60`, HDR off, `"power":{"ac":true}`.
    - Alt-tabbed: `"secs":43,"ended":"quit","front":{"game":11,"controlCenter":3,"other":28}`. This matches the
      Padwake log's timestamps (6.6 s game, 28.2 s other app, 3 s Control Center, 4.6 s game). The Stand-in Long
      line `"trophies":["first-steps"]` matches `play.json` going from 39 to 82 s.
    - A screenshot during a session: `"screenshots":1`.
    - Padwake killed mid-game, then started again: one line `"ended":"restart","secs":60`. `play.json` went from
      82 to 142 s and 4 sessions, and the open-session file was removed.
    - `events.jsonl`: `started` (with `restarted`) and `stopped` on a clean close.
    - No `pad` fields: the test pad isn't XInput. No battery fields: the Avita reports no system battery.
  - Unit tests cover every field, the backup merge of events, restart recovery counted exactly once, and Switch Game
    keeping the new session's open file. `cargo test --lib --locked`: 111 passed, 13 ignored, no warnings.
  - UI probes: every check in `DEVELOPMENT.md` passes, including the new `play-log.json` (8 checks).
    `gallery.json` fails with its documented `captures=9` query on the base too; it passes with `scene=home`.
- **Done (2026-11-09), final run after the rebase onto #1 and #2:**
  - The re-run found a hole: about 10 ms after the "Ready to play" toast shows, Windows hands the foreground to the
    app's hidden window (and sometimes first to the window in front before the game). After that, Windows sends no
    foreground event when focus goes back to the game, so an alt-tab could go unseen. Seen in the session log
    as a 55 s alt-tabbed session with `"other":0`.
  - Fix (`games/mod.rs`, `came_to_front`): our own window coming to the front while the game is up and the app
    asleep is an accident, so the app hands the foreground straight back to the game (logged as "our window took
    the front over the game: given back"). That also gives the game its keyboard back.
  - Release build of the rebased head, own data dir, test pad, `Stand-in Long`, run in the desktop session through a
    one-shot scheduled task (the agent shell is session 0):
    - Close Game: `"secs":19,"ended":"close","launchMs":331,"front":{"game":10,"home":0,"controlCenter":9,
      "other":0},"guide":1,"cpuMs":281,"peakMb":26`. The log: 9.7 s game, then 9.0 s Control Center.
    - Alt-tabbed and back, then the game quit: `"secs":48,"ended":"quit","front":{"game":26,"controlCenter":0,
      "other":22}`, `"trophies":["first-steps"]`. A separate foreground-event listener saw the other window
      from 22:49:04.292 to 22:49:26.521 (22.2 s); Padwake logged 22:49:04.293 and 22:49:26.525.
    - `events.jsonl`: `started` (`"restarted":false`) and `stopped` on a clean close. The open-session file is gone.
  - Cost against `docs/performance.md` (release, 8 logical cores, 60 Hz, test pad, no XInput pad):
    - Home idle: 0.0575% of the PC, GPU 0.006% average (baseline 0.0830%, 0.006%). One earlier sample read 0.0945%;
      the other was 0.0575%. B1b adds no work on Home but a hook that waits for focus changes.
    - While a game runs (10 s after launch, before the fix): 0.0508% of the PC, GPU 0.000% (baseline 0.0576%,
      0.000%). The fix runs once per accidental focus change, never on a timer.
  - `cargo test --lib --locked` on the rebased head: 125 passed, 14 ignored, no warnings. UI probes: all 13 lines in
    `DEVELOPMENT.md` pass, `gallery.json` only with `scene=home` (its documented query fails on `main` too).
  - On the Avita, idle stays 0 because a phantom keyboard key keeps resetting the idle timer.

### Row B2: Display settings per game (shared)
- **Outcome:**
  - The Options menu (Menu on a game, `openMenu` in `home.js`) gets "Display for This Game". It offers the modes
    Settings → Display already lists (resolution and refresh rate, `system/display.rs`), HDR on/off, and "Use PC
    Setting", the default.
  - At launch, the profile's mode and HDR are applied as a temporary change (not saved to the registry). When the
    session ends, the display goes back to what it was before. If Padwake restarts during a game, it puts the saved
    display back at its next start.
  - The game hub shows the profile in one line when the game has one ("1280 × 720 · 60 Hz · HDR on").
  - Profiles are stored with the shared settings (`settings/mod.rs`), keyed by game id.
- **Done when:** on the Avita, a stand-in with a 1280 × 720 profile runs at that mode, and quitting brings back the
  previous mode within 2 s. Killing Padwake mid-game and starting it again restores the previous mode too. Unit
  tests: a profile for a mode the monitor no longer offers is skipped, not applied.
- **Owns:** `app/src-tauri/src/system/display.rs`, `app/src-tauri/src/games/mod.rs` (launch and end),
  `app/src-tauri/src/settings/mod.rs`, the Options menu entry and its picker in `app/ui/home/home.js`.
- **Done (2026-11-09), measured:**
  - On the Avita (its display offers 1280 × 720 at 40 and 60 Hz; it was at 1920 × 1080 · 60 Hz, also its saved mode),
    a release build with its own data dir, the test pad and `Stand-in Long` with a 1280 × 720 · 60 Hz profile, run
    in the desktop session through a one-shot scheduled task:
    - The display was at 1280 × 720 · 60 Hz 60 ms after the game's process appeared (18 ms on the final head), and a
      screenshot of the game is 1280 × 720. Windows' saved mode stayed 1920 × 1080 · 60 Hz.
    - Quitting brought 1920 × 1080 · 60 Hz back 69 ms after the game's process ended (93 ms on the final head).
    - Padwake killed mid-game: its watchdog restarted it, and the restart put 1920 × 1080 · 60 Hz back 230 ms after
      the kill (`padwake.log`: "a game's display was still on from before Padwake stopped: put back"). The dynamic
      mode outlives the killed process, so it was the restart that put it back. Run on the first head; the final
      head's run stopped before this part because the person guard tripped, and this path is unchanged since.
    - The session log has the mode the game ran at: `"atStart"` and `"atEnd"` both
      `{"width":1280,"height":720,"hz":60,"hdr":false}`; the restart's line has it in `"atStart"`.
  - Unit tests: `a_profile_changes_only_what_the_display_can_do_and_isnt_on` (a mode the monitor no longer offers is
    skipped, HDR without HDR is skipped, what is already on changes nothing),
    `profiles_and_what_to_put_back_read_and_write_with_only_their_parts`, `a_games_display_profile_is_found_by_its_id`.
    `cargo test --lib --locked`: 128 passed, 14 ignored.
  - UI probes: every line in `DEVELOPMENT.md` passes, including the new `display-profile.json` (17 checks: the menu
    entry, every mode listed, a long list scrolling, saving by game id, HDR, B back, the hub line, a mode that's no
    longer offered, Use PC Setting). `gallery.json` only with `scene=home`, as on `main`.
  - Decisions:
    - A profile is `{"mode": {width, height, hz}, "hdr": bool}` in settings `displayProfiles`. Either part may be
      missing, which means the PC's setting. The picker has "Resolution: …", "HDR: …" (only on a display with HDR,
      or when a profile already has it) and "Use PC Setting" to clear both.
    - What changes is written to `data\display-restore.json` before the change. HDR is switched first, then the mode
      (switching HDR may reset it). The mode from before is always kept to put back. It's put back as the session
      ends, before Home shows, and at the next start.
    - A mode the display no longer offers stays listed in the picker as "(not available)", so it can be seen and
      changed. At launch it is skipped and logged.
    - Media apps never get a profile. Option menus now scroll a whole item at a time when they're taller than the
      screen.
  - Not proven live: HDR, because the Avita's display has none. Its order (HDR, then the mode) came from the review.

### Row B3: Collections and smart lists
- **Outcome:**
  - The Game Library gets a "Lists" tab beside Your Collection and Journal. It shows a grid of list tiles: smart
    lists first, then yours, then "New List". A opens a list as the usual cover grid; Menu there renames or deletes
    your list.
  - Smart lists, for whoever is playing, worked out every time and hidden when empty:
    - Playing (journal status Playing)
    - Never Played (no sessions)
    - Finished (status Finished or Completed)
    - Paused (status Paused)
    - Short Games (HowLongToBeat main story ≤ 10 h, `hltb_main_sec`)
    - Not Played in 3 Months (last played over 90 days ago, not Finished, Completed or Dropped)
  - Your own lists are shared by everyone on the PC, kept in `data\collections.json`. Options on a game gets "Add to
    List…", which ticks lists on and off and can make a new one with the on-screen keyboard.
- **Done when:** a new UI probe check (`tools/app/checks/lists.json`, mock data) passes. It covers each smart list
  with seeded games, making, renaming and deleting a list, adding a game from Options, and two users seeing
  different smart lists but the same own lists. Plus a screenshot of the Lists tab on the Avita.
- **Owns:** `app/ui/library/library.js` (tab), a new `app/ui/library/lists.js` and its CSS, "Add to List…" in
  `app/ui/home/home.js`, a new `app/src-tauri/src/library/collections.rs`, `tools/app/checks/lists.json`.
- **Done (2026-11-10), measured:**
  - UI probe `lists.json` (`--query "scene=home&users=3"`, 49 checks) passes: each smart list with seeded games
    (Playing, Never Played, Finished incl. 100% complete, On Hold, Short Games ≤ 10 h, Not Played in 3 Months
    without Finished, Completed or Dropped), your list showing only games in the library, A opening a list as the
    cover grid and B back to its tile, making a list on the keyboard, a taken name (any case) reopening it with the
    reason, rename, Remove from List (also on a scrolled third row), delete with a confirm, Add to List… on Home
    (tick on, off, New List… with the game in it), the sort button's focus moving to the tiles, and a second user
    (Asha) seeing her own smart lists (Playing: Hollow Knight, Never Played: 11, empty ones hidden) but the same
    own lists. Every other probe line in `DEVELOPMENT.md` passes too (`gallery.json` with `scene=home`, as on `main`).
  - Unit tests (`collections.rs`): `lists_are_made_renamed_and_deleted_and_survive_a_write`,
    `names_must_be_there_short_enough_and_not_taken`, `a_game_goes_in_once_and_comes_out`,
    `a_broken_file_reads_as_no_lists`. `cargo test --lib --locked`: 132 passed, 14 ignored.
  - On the Avita, a release build with its own data dir, `W:\games-test`, the test pad and one user whose
    `play.json` had Hades playing, Celeste finished, God of War 100% complete, Hollow Knight paused, Red Dead
    Redemption 2 last played 120 days ago and Cyberpunk dropped 150 days ago, plus a `collections.json` with
    "Couch Co-op" (Celeste, Hollow Knight), run in the desktop session through a one-shot scheduled task:
    - Options on Hades → Add to List… listed Couch Co-op and New List…; A ticked it, and `collections.json` became
      `"games": ["celeste", "hollow-knight", "hades"]`.
    - The Lists tab showed "Lists: 7": Playing 1, Never Played 7, Finished 2, On Hold 1, Short Games 1 (Celeste,
      from HowLongToBeat by itself), Not Played in 3 Months 1 (Red Dead, not Cyberpunk), Couch Co-op 3, New List,
      each with its games' art. A on Playing opened "Playing: 1" with Hades; B went back to its tile.
    - A `play.json` written before the library had scanned its games was dropped at the first save (its games
      weren't in the library yet), so the run starts Padwake once to scan, then writes it. That is how `library`
      loads plays today, not this row's.
  - Decisions:
    - Smart lists are worked out in the page (`ui/library/lists.js`) from the `library` event, which already carries
      the current user's time, sessions and journal, so they follow a user switch with no host code. They cover games
      in the library only (not removed ones in the journal). Never Played is no sessions, no time and no last played.
      Paused shows as "On Hold", the journal's own name for that status.
    - `data\collections.json` is `{"lists": [{id, name, games, createdAt}]}`, oldest first, games in the order added.
      A game whose folder is gone stays in its lists (it's back when the folder returns) but isn't shown. Names are
      trimmed, 1–32 characters and unique ignoring case. Every change is written whole and sent as the `lists` event.
      Lists aren't in the GitHub backup: the backup is each user's, lists are the PC's.
    - Tiles are the cover grid's slots (296 px, pitch 320) in the PS5's system-app tile style (§1.4): up to four
      covers, the name and count always shown (a tile has nothing else to tell it by), a spark glyph on smart lists
      in the lock icon's slot, and a centred + on New List. The tab, an opened list and B back all use the measured
      tab switch (cut, 200 ms empty, 315 ms fade); focus and scrolling are the Library's.
    - An open list sorts with the Library's sort button and sort. There's no sort over the tiles, so the button hides
      there. Menu on your list (its tile, or a game in it) offers Rename List, Delete List and, on a game, Remove
      from List; deleting says "Delete for Everyone" and starts on Cancel, because lists are shared.
    - Add to List… sits right after Display for This Game; A ticks a list on or off and the menu stays open.

### Row B4: Monthly and yearly recap (each user's)
- **Outcome:**
  - From B1's log: hours and sessions, top 3 games by time (with art), longest session, busiest weekday and time of
    day, games started for the first time, Padwake trophies earned in the period, and one screenshot from it
    (captures carry their date in the file name).
  - Trophies earned in a period come from replaying the log: a game's totals at a date are today's totals minus
    the sessions logged after it. No trophy dates are stored.
  - Full-screen pages: Left / Right or LB / RB to step through, B to close. Reached from the Journal tab ("Recaps":
    "This month so far", then every past month with a session, then years).
  - On the first Home of a new month, a notice: "Your November recap is ready." The yearly one comes on 1 January.
    Months with no sessions get no notice.
- **Done when:** a UI probe check (`tools/app/checks/recap.json`, a mock log covering two months and two users)
  shows the right numbers on every page, gives the notice once, and shows nothing from before the log began. Unit
  tests for the totals-at-a-date replay. Plus screenshots of each page on the Avita.
- **Owns:** a new `app/ui/journal/recap.js` and its CSS, the Recaps entry in `app/ui/library/journal.js`, the
  notice in `app/ui/control-center/notices.js`, reading the log in `app/src-tauri/src/library/sessions.rs`,
  `tools/app/checks/recap.json`.
- **Done (2026-11-10), measured:**
  - UI probe `recap.json` (`--query "scene=home&users=3&today=2026-11-10T20:00"`, 50 checks) passes. Its mock log
    (in `host.js`, only with `?today=`): Madhav from 3 October (October lines from before B1b, November lines with
    `front`, achievements, media and a screenshot), Asha in November only, Kabir nothing. It checks: the notice
    "Your October recap is ready." once (not again on Home, a user switch or back to Madhav; none for Asha); the
    shelf `2026-11, 2026-10, 2026` with nothing before the log; October 15 h 15 min, 8 sessions on 8 days, top 3 Hades
    11 h 30 min / Elden Ring / Celeste, longest 4 h on Sunday 18 October from 21:30, Sundays (8 h, the 18th split at
    midnight) and nights (9 h 30 min), Elden Ring first played, Celeste finished, trophies Invested and First Steps,
    "Counted from 3 October"; November 8 h 30 min, 93% with the game in front, 5 achievements, 2 h 45 min of media,
    Ghost of Tsushima new, God of War 100% complete (On hold isn't finished), a screenshot; the year's months; an empty
    month as one page, reached through the shelf by a user with no games in his journal yet; a 0 s session; on 2
    January the December and 2026 notices.
  - UI probe `recap-notice.json` (`--query "today=2026-11-10T20:00"`, 4 checks): nothing is told under the start
    screen; the notice comes on the first Home after it. It fails on the first version (see below).
  - Unit tests: `a_replay_puts_each_trophy_on_the_session_that_crossed_it` (time from before the log, media, a game
    no longer in the library, log order, totals smaller than the log), `a_replay_of_ten_sessions_finds_regular_once`,
    `a_recap_replays_the_log_and_keeps_status_changes`. `cargo test --lib --locked`: 135 passed, 14 ignored. Every
    probe line in `DEVELOPMENT.md` passes (`gallery.json` with `scene=home`, as on `main`).
  - On the Avita, a release build with its own data dir, `W:\games-test`, the test pad and one user, run in the desktop
    session through one-shot scheduled tasks. After the first scan, a seeded log (8 October lines without B1b fields,
    7 November lines with them, 4 status events, `play.json` totals with time from before the log, one capture dated
    8 November): Home showed "Recap / Your October recap is ready." with Hades' tile; the Journal's shelf read
    November so far 8 h 30 min · 5 sessions, October 2026 15 h · 8 sessions, 2026 so far 24 h · 13 sessions; every page
    of all three recaps was walked with the pad (8, 10 and 11 pages; Right on the last page stays put; B back to its
    card). The host's replay gave October Invested (Hades) and First Steps (Elden Ring), not Celeste's (earned before
    the log), and November Regular and Invested (Hollow Knight, from 9 h and 9 sessions before), Regular (God of War)
    and First Steps (Ghost of Tsushima). Windows kept the taskbar up in that run (Padwake wasn't given the foreground);
    nothing in this row touches the window.
  - The live run found one bug the mock couldn't: at boot Home is put on before the start screen goes over it, so the
    first check ran under the start screen, marked October told, and the toast played unseen. It now waits for Home
    after the start screen came and went (or a start with none: a restart, a `?scene=` boot).
  - Decisions:
    - The host sends the log, not totals (`library|recap`: sessions with replayed trophies, and status events). The
      page works the recap out in local time (`ui/journal/recaps.js`), which Rust has no zone data for. Logged B1b
      `trophies` are replaced by the replay, so two PCs' merged logs never count one twice.
    - A session counts in the month it started. Weekday and time of day split it by the hour it ran. Morning 5–12,
      afternoon 12–17, evening 17–22, night 22–5.
    - "In front" is a share of the sessions that know it, never guessed for older lines. Media time is its own page
      and adds no playtime. Finished: set to Finished or 100% complete in the period, and not changed after in it.
      New: first played (library or log, whichever is earlier) inside the period and the log's time.
    - The moment is the newest screenshot of the top game, else the newest; only in a period with sessions.
    - Pages: cover, time, top 3, longest, rhythm, month by month (years), firsts and finishes, trophies, moment, media,
      summary; a page with nothing is left out. A, Right or RB on; Left or LB back; A on the last page or B closes.
    - Look (Madhav, 2026-11-10: the first version's per-month colours, glows, count-ups and new icons clashed): the
      journal page's look, near-black with white and its greys, the game's art the only colour; motion only the
      journal page's 12-frame opening and its 340 ms art cross-fade; no new icons (the header and the notice use the
      top game's tile, trophies Padwake's cup). The full PS5 pass is B5's.
    - The shelf sits between the totals and the list (rows moved down one pitch to y 678). It shows with an empty
      journal too (focus goes to it), so a new user still has this month. Down from the tabs comes
      back to the shelf if you left from it; a tab switch starts on the first game. A card is a Lists tile with the
      period's top game's art.
    - The notice remembers the month told per user in the page's storage (`recap.noticed.<user>`, in
      `data\webview`). It checks on the first Home, a user switch, the app coming back over a game, and at the turn of
      the month (one timer).
    - Also touched: `app.js` (a screen whose files are in another folder), `host.js` (`library.recap`, the mock log,
      `?today=`), `library/library.js` and `library.css` (the shelf), `library/mod.rs` (the command).

### Row B5: PS5-feel polish pass
- **Outcome:**
  - First, screenshot every screen at 1080p (Home, a game hub, Library, Journal, Search, Settings, Control Center,
    gallery, launch screen and recap). Compare them with `ch-night/design/ps5/` and pick up to 5 fixes that make it
    feel more like a console. Ideas to weigh, if they aren't already there: Home's tint following the focused game's
    art, more depth when entering a game hub, and a hold-to-confirm ring on Close Game.
  - Motion only on transform and opacity. Our own sounds and icons only.
- **Done when:** before and after screenshots of each fix are in the row, every UI probe check in `DEVELOPMENT.md`
  still passes, and the keypress-to-first-frame median and Home idle CPU/GPU stay within 10 % of
  `docs/performance.md`.
- **Owns:** whatever `app/ui/**` files the chosen fixes touch. Runs last, alone.
- **Done (2026-11-10), widened to a full design pass** (Madhav: "Why is there a random blue? The icons just look weird,
  the blue animations look weird, and purple was there weirdly"):
  - **Audit.** Every screen at 1080p in the UI probe (mock host, headless Edge): Home, the next game, the hub (Play and
    cards), Options, Display for This Game, Control Center, Search, Library (Your Collection, Journal, Lists, Add to
    List), a journal page, the recap shelf and pages, the month notice, toasts (update, session, trophy), gallery and
    viewer, Settings and its dialogs, the controller test, users and avatars, the start and launch screens. Off-look:
    - Colour: games without art got a hue hashed from their id (the purple, blue and green tiles on Home, in the
      Library, Search, Lists, hub cards, journal pages and recaps). The launch screen was navy with a drifting blue glow.
      The spotlight behind Settings, Search, Library and Users was navy on the right and mauve on the left. Settings and
      gallery pills were navy (`#181826`), panels, toasts and cards had a blue cast (`#1c1d22`→`#090d13`, `#14161b`),
      Settings values were lavender (`#c7c7d5`). Journal status dots were blue, green, yellow and red. Preset avatars
      were saturated orange, blue, indigo and purple gradients. 100 % bars were gold; a users error line was salmon.
    - Icons: the smart-list sparkle (a filled AI-style star) and the toast's filled mouse cursor and library glyph, in
      a set that is otherwise 2.6 px round line icons.
    - Motion: the launch screen's blue glow drifting forever and its logo rising in on a springy curve, a light running
      round the users focus ring, the trophy toast's cup overshooting (`cubic-bezier(.34, 1.56, …)`) and a gold flare.
      Everything else already used Home's spring, `--ease-out` fades and transform/opacity.
  - **Fixes** (before → after, mock host, 1920 × 1080):
    1. Placeholders: charcoal, a shade lighter or darker per game (`hsl(0 0% 24–28 %)` → 12 %), in one `tint`
       (`journal/shared.js`; Library and Search dropped their copies). Home: purple Cyberpunk tile and wash → grey.
       Library and Search grids: purple/green covers → charcoal covers with the game's name.
    2. Launch screen: navy radial and blue glow → Home's wash (the tile's colour, else grey), logo fades in like Home's
       hero, no movement.
    3. One neutral palette: every tinted grey (channel spread 6–24, not near-black) became the grey of its mean; the
       spotlight's tone map and lights keep their brightness in grey. Settings sleep dialog: navy "Sleep" pill and blue
       right side → grey pill on a grey spotlight.
    4. Avatars: the six initial presets are greys (Graphite, Silver, Charcoal, Stone, Ash, Ink; ids unchanged, so saved
       users keep theirs), the six glyph presets white on charcoal. Users: orange M, blue moon, indigo bolt → grey.
    5. Journal status dots white when set, faint when not; 100 % bars white; the users error line white.
    6. Icons: smart lists show a line filter glyph; the toast's mouse and library glyphs are line icons like Control
       Center's and Settings'.
    7. Motion: users ring fades in with no running light; trophy cup grows in with `--ease-out`, no overshoot, no gold
       flare (one shine pass stays, as the PS5's tile shine); `trophies.json` now checks there's no flare.
  - **Console feel** (one picked): Home's background follows the focused game's art when it has no background art: a
    dark wash in the tile's average colour (`art-tint.js`, an 8 × 8 canvas read, cached), also on the journal page and
    the launch screen. Probe `art-tint.json`: a rust-coloured tile gives a rust wash at most 25 % bright, a game with no
    art gets grey, placeholders are grey, status dots white. Not done: a hold-to-confirm ring on Close Game (the input
    layer has no button-release event; Close Game already asks a second A), more depth entering the hub (the PS5's hub
    doesn't scale or blur the art, 1-home.md §1.5; Home already does its measured 156 px rise).
  - Kept, on purpose: the trophy tiers' cup colours, the start screen's gold bokeh (measured), media apps' own art.
  - Screenshots: described above, before and after for each fix; the PNGs stay out of git (the repo keeps only the
    README's media) and are shown in the PR's report.
  - Checks: every probe line in `DEVELOPMENT.md` passes (18, with `art-tint.json`; the gallery line now says
    `scene=home`, as it passes on `main`). No Rust changed.
  - Live, on the Avita (release build, its own data dir, `W:\games-test` with its downloaded art, the test pad, run in
    the desktop session through one-shot scheduled tasks, person check first): the same walk on the B3 build and this
    one, Home, the next game, hub, hub cards, Options, Control Center, Search, Settings, Library, Journal, Lists. Real
    art is unchanged; the art-less games' purple and green tiles in Home's row are charcoal; Search's and Settings' navy
    right side is grey; Control Center's blue-grey cards are grey.
  - Speed and idle cost, same conditions for both builds (Home on its first game, 20 jittered presses, 60 s idle):

    | | `docs/performance.md` | B3 build, today | This build |
    | :--- | :--- | :--- | :--- |
    | Key → first moving frame, median | 29.75 ms | 31.95 ms | **30.15 ms** (+1.3 %) |
    | Home idle CPU | 0.0830 % | 0.0830 % | **0.0672 %** |
    | Home idle GPU, average | 0.006 % | 0.004 % | **0.003 %** |

    A first run with Home left on the Game Library tile (its preview showing) read 37.2 ms (B3) and 38.2 ms (this
    build), CPU 0.0696 % and 0.0703 %: that tile's move costs more than a game tile's, on both builds.

### Row C1: PlayStation and Switch controllers
- **Outcome:**
  - Padwake reads DualSense (and Edge), DualShock 4 and Switch Pro controllers over USB and Bluetooth, besides XInput
    pads. They feed the same button model XInput does, so navigation, A/B, shoulders, triggers, Menu and View work
    everywhere, and the PS / Home button is Guide everywhere XInput's Guide is, including over a running game (tap,
    hold, the screenshot chord with Create / Minus).
  - Buttons go by position, as on an Xbox pad: south confirms and east goes back (Cross and Circle; Switch B and A).
  - Hot-plug and several pads at once. A pad also shown through XInput (DS4Windows, Steam Input) counts once.
  - Button hints follow the pad used last: Xbox letters, PlayStation shapes, Switch letters (B confirms, A goes back),
    drawn by us as line icons in the existing style. Settings › Controllers names such a pad "PlayStation controller"
    or "Switch controller" with its connection. No Sony or Nintendo assets, logos, fonts or other names.
  - Later, not in this row: rumble, light bar, gyro, touchpad, battery, Joy-Cons as a pair, remapping.
- **Done when:** unit tests parse spec-built HID reports of each pad (USB and Bluetooth layouts) into the right buttons
  and sticks, and test the XInput dedupe. A UI probe check shows the hints swapping per pad family. Every probe line
  in `DEVELOPMENT.md` passes (`gallery.json` with `scene=home`), `cargo test --lib --locked` passes, and Home idle
  CPU/GPU stays within 10 % of `docs/performance.md`. Live proof with a real pad if the Avita has one (Get-PnpDevice,
  VID 054C / 057E); else say so and rely on the report fixtures.
- **Owns:** `app/src-tauri/src/input/` (a new `hid.rs`, `xinput.rs`, `test_hook.rs`, `mod.rs`), the HID pads' rows
  in `app/src-tauri/src/system/pads.rs`, a new `app/ui/input/glyphs.js` and the hints that use it, a new
  `tools/app/checks/pad-family.json`.
- **Done (2026-11-10), measured:**
  - No PlayStation or Switch pad has ever been on the Avita (`Get-PnpDevice`, present or not: nothing with VID 054C
    or 057E), so no real pad was read. Instead, the test hook's new `report <ds4|ds5|pro> <usb|bt> <hex>` puts raw
    report bytes through `hid.rs`'s parser and pad state, exactly where a reader thread would.
  - Unit tests (`input/hid.rs`): every PlayStation layout (DualShock 4 USB 0x01, Bluetooth basic 0x01 and full 0x11,
    DualSense USB 0x01, Bluetooth simple 0x01 and full 0x31) reads the four shapes by position, the hat every way
    round, L1/R1, Create/Share as View, Options as Menu, L3/R3, PS as Guide, L2/R2 by their analog value and both
    sticks y down. Switch Pro full 0x30 (USB and Bluetooth, and 0x21 replies) and simple 0x3F: B south, A east, Y
    west, X north, L/R, ZL/ZR as triggers, − + Home, the 12-bit and 16-bit sticks. Reports without pad state are
    skipped; the IDs pick the model; a ViGEm DualShock 4 (under a ROOT device) is skipped, real USB and Bluetooth
    pads aren't; several pads get their own slots; gyro bytes are no change. `xinput.rs`: a DS4Windows (045E:028E)
    or Steam (28DE) XInput slot is muted while a HID pad is read, a real Xbox pad isn't, and an echo that arrives
    one poll before the HID pad's own report stays muted. `cargo test --lib --locked`: 144 passed, 15 ignored.
  - UI probes: every line in `DEVELOPMENT.md` passes, plus the new `pad-family.json` (14 checks: Xbox letters, then a
    PlayStation pad's shapes, L1/R2 and the home glyph, then Switch letters by position, names in the readings, a
    state without a family keeping the hints, back to Xbox, an unknown family ignored). `start-cloud.json` failed
    once with no assertion printed, then passed 3 of 3.
  - On the Avita, a release build with its own data dir, a games folder with only Stand-in Long and the test pad, run
    in the desktop session through one-shot scheduled tasks (person check first). DualSense USB reports: Cross
    past the start screen, the hat and Cross to Settings › Controllers ("Controller 1 · Wired (USB) · PlayStation
    controller"), Test Buttons with Cross and Options held (shapes, L1/L2, Create, Options and a home glyph; "Cross +
    Options"), Circle held back to Controllers, PS held to Home, Cross to play Stand-in Long, PS tapped over it
    (`padwake.log`: "guide tap over stand-in-long") and Close Game from Control Center ("ended after 19 s (close)").
    A Switch Pro Bluetooth report with B and Plus held: Switch letters, B lit at the south, "B + Plus". The test pad's
    plain `pad {"a":true}`: Xbox letters again.
  - The live run found one bug the mock couldn't: in the app, the controller test's listener can run before the one
    that sets `<html data-pad>`, so its readings named the previous pad's buttons. They now use the state's family.
  - Home idle cost, this build and `main`'s, alternating, same conditions (fresh data dir, past the start screen,
    20 s settle; release, 8 logical cores, 60 Hz, test pad, no real pad): over 120 s, this build 0.0966, 0.0934,
    0.0741, 0.1015 % (mean **0.0914 %**), `main` 0.0838, 0.1030, 0.0917, 0.0950 % (mean **0.0934 %**); GPU 0.004 %
    average for both (doc 0.006 %). 60 s samples spread more (this build 0.0865–0.1313 %, `main` 0.0706–0.1187 %),
    always in the WebView processes; `padwake.exe` itself was the same. Both builds read about 10 % over the doc's
    0.0830 % that day: the doc's conditions (v0.1.0, its own data) aren't today's, and this row adds nothing measurable.
  - Not measurable without a pad: a connected pad's own reader thread wakes once per report (a DualSense streams
    about 250 a second; parse and compare only, the poller is untouched unless a button or stick step changed). The
    Switch Pro's USB start (handshake, then report mode 0x30, as Linux's hid-nintendo sends it) and real Bluetooth
    layouts are proven only against the fixtures.
  - Decisions:
    - HID through the `windows` crate (CfgMgr32 for arrivals, `HidD_*`/`HidP_GetCaps`, overlapped `ReadFile`), no new
      crate: only the `Win32_Devices_HumanInterfaceDevice` feature is new. A pad is shared-open, so Steam or a game
      can read it too. Pads take slots 4 and up; the last one used picks the hints and its slot goes in the session
      log's pad line ("PlayStation controller", wired or wireless, no battery).
    - USB or Bluetooth from the input report length (64 on USB), and Sony's DualShock 4 USB adapter counts as
      wireless. Sticks are raw, as XInput's (the Switch Pro's without its flash calibration: ±1600 around 2048).
    - Mirrors: an XInput slot whose IDs are 045E:028E (what ViGEm emulates, so also a wired Xbox 360 pad) or Valve's
      28DE is left out while a HID pad is connected, and Settings and Control Center leave it out too. It counts
      again once it moves while every HID pad has been still for 500 ms and none moves in the next 100 ms (so a real
      360 pad's first press is lost). ViGEm's emulated DualShock 4 is a HID device under ViGEmBus, a ROOT device:
      skipped. HidHide setups hide the real pad, so there the mirror is all Padwake sees.
    - Hints: `ui/input/glyphs.js` writes each hint in all three versions and `<html data-pad>` shows one (base.css),
      so nothing re-renders on a switch. The state's `family` sets it; a state without one (keys, the mock) keeps it.
      Words: Xbox A B X Y LB RB LT RT View ☰ Guide; PlayStation our cross, circle, square and triangle line shapes,
      L1 R1 L2 R2 Create Options and "Home" for the PS button; Switch B A Y X (by position) L R ZL ZR − + Home. The
      controller test also redraws its face, shoulder, View/Menu and Guide labels per family (a home glyph, a share
      arrow for Create, − and +). Used in the users A glyph, the on-screen keyboard's corner hints, the journal page,
      the recap's last page, the launch screen, the gallery's empty text, an empty list, Control Center's mouse-mode
      line, and the controller test.
    - Later (unchanged): rumble, light bar, gyro, touchpad (its click isn't mapped), battery, Joy-Cons as a pair, the
      Capture button, remapping. Steam's desktop layout, which types keys for a pad while Steam runs, can still double
      an Xbox or a PlayStation pad's presses.

## Rows D (2026-11-30, Madhav: "Sure, that sounds fine")

A game on the cloud PC opened its launch screen and went straight back to Home (PR #12: Sekiro asked for
administrator, God of War's pick was a "Windows 7 fix" copy of its exe). These rows make a launch that fails say so,
and let the player fix it with the pad. They run in order; D1, D2 and D5 touch `home.js`.

### Row D1: Launch failures say what happened

- A game that ends by itself within 10 s (`QUICK_QUIT`; not Close Game) didn't start: no playtime, last played,
  trophies or session line, and `exited` carries `failed`. The page skips the session recap for it.
- Home comes back on the game with its Options menu (the one "… is running" uses) titled "<game> closed right away",
  "<game> needs administrator rights" (a declined prompt) or "<game> couldn't start" (any other error), with Try Again
  and OK. No new look: the menu, its motion and its place are Home's.
- Done when: `cargo test --lib --locked` passes with `a_game_that_ends_by_itself_within_seconds_didnt_start`;
  `tools/app/checks/launch-failure.json` passes (all three titles, Try Again launches again, OK closes, nothing
  recorded, no trophy toast); launch-screen, session-recap, trophies, play-log and switch-game still pass.
- Done 2026-11-30: as above. The recap had predicted a session for a failed launch and showed "Bronze trophy:
  Regular" (the 10th session) for a game that never started; it doesn't now.

### Row D2: Change Program

The game's Options menu gets "Change Program…": the folder's exes (2 levels down, as `pick_exe` looks), biggest first,
each with its folder and size; A picks one and it's kept (a later scan doesn't pick again). The failed-launch menu
offers it too. Store games start the way their store says, so they don't get it.
- Done 2026-11-30: `library|programs` and `library|set_program` (only a program the folder offers; the game gets
  `exeChosen`, which scans respect). The Options menu has "Change Program…" after Add to List…; the list shows each
  exe as its path in the folder and its size, the current one ticked; A moves the tick and the menu stays, B goes back.
  The failed-launch menu is Try Again, Change Program…, OK. `cargo test --lib --locked` and
  `tools/app/checks/change-program.json` (8 asserts) pass; lists, display-profile and launch-failure still pass.

### Row D3: Release 0.4.2

PR #12, D1 and D2, through `tools/app/release.ps1`, smoke-tested from the downloaded bytes, then updated on the cloud
PC and checked there.

### Row D4: A look pass on the real PC

Every screen at 1080p on the cloud PC (the real WebView2, GPU and art, not the mock in headless Edge), side by side
with `ch-night/design/ps5/` keyframes; fix what differs. No new hues, icons or motion.

### Row D5: "Installing…" tiles

A folder in the games root that isn't quiet yet shows as a grey tile at the row's end, "Copying · <size>", growing as
it's written, until it joins as a game. Nothing to launch on it.
- Done 2026-11-30: each pass sets `library|copying` ([{name, folder, bytes}], the `copying` event on a change) from
  the folders still waiting to be quiet, sized by `scan::folder_bytes`. Home puts them before Game Library as a darker
  placeholder tile with a dimmed name; the hero says "Copying · 18.4 GB" with no Play or •••; A and Options do
  nothing. `cargo test --lib --locked` (149) and `tools/app/checks/copying.json` (8 asserts) pass; art-tint,
  launch-screen and lists still pass.

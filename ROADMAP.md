# Roadmap

Ranked by what will get the most kids playing and coming back.
Update this file at the end of every session: mark items done, add new ideas and known issues.

Last updated: 2027-01-02 (football CrazyGames build)

## Football (Pocket Read), the main game

### Next up, best first
1. **Chromebook performance pass: round 1 done, round 2 next.**
   - Done: drawing calls on Low cut from about 1,640 to 430 per frame, sideline players baked into a few meshes, lighter shadows, and Auto starts from the device's graphics chip.
   - Next: check on a real low-end Chromebook (frame rate on Low, and which level Auto picks).
   - Next: the 22 players are still about 21,000 triangles each. A lighter far-away version of each player (level of detail) would help Low.
   - Next: measure load time and size on slow WiFi, and trim anything that delays the first play.
2. **2-minute drill, made quick and replayable.**
   - The game already has a two-minute drill that needs a touchdown.
   - Check that a full run takes under 5 minutes, restarts in one tap or key, and is easy to start from the menu.
3. **Local high scores.**
   - Best scores are already saved on the device (`pocketread.best.q` and `pocketread.best.d`).
   - Add a clear high-score screen: top few runs, new-record celebration, streaks.
4. **Daily challenge.**
   - A daily seeded drive already exists.
   - Done: the copied result says "Beat my score" with the link.
   - Make sure it's the same for everyone that day, show "played today" and a streak, and add a short share message with the link, like "Beat my score: 42".
5. **Keyboard and trackpad controls check.**
   - Every action works with keys or a single click.
   - Done: arrows plus Enter pick a play, Enter starts from the menu, and P or Esc pauses.
   - No right-click, and Space and the arrow keys never scroll the page.
6. **First 30 seconds for new players:** one tap to start, one hint at a time.

### Known issues
- Fixed: pressing a throw key during the replay after a play raised an error.
- Fixed: a field goal kicked too short could roll forever and freeze the game.
- Fixed: the page description named a real game brand, and a stadium sign used a real college slogan.
- Fixed: coming back to the tab could make Auto graphics drop a level for no reason. A hidden tab now also pauses the play and the sound.
- The root `index.html` is both the football game and the home page. As more games arrive, consider a simple game-picker home page. Ask Lincoln first.

## Golf (Caddie), the side project

### Ideas, best first
1. Chromebook check on a real device (frame rate on Low, and Auto quality picks correctly).
2. Store the golf source parts in the repo, or split `golf/golf.js` into files, so it's easier to change safely.
3. Better walking and celebrations (free motion-capture clips from Mixamo would help).
4. Close-up grass detail and finger details on the golfer's hands.
5. "Ultra" graphics for strong PCs only.

### Known issues
- Fixed: an ad that started late could leave the CrazyGames build stuck on pause.
- Needs landscape and portrait trailers (15 to 20 seconds) before the CrazyGames upload.
- The crowd "ohhh" groan is built from one voice layered many times. It might sound off.
- Frame-rate numbers so far come from the cloud test browser, with no graphics chip. It still needs a check on a real Chromebook.

### Done recently
- Real recorded crowd, rain and birdsong sounds.
- Goals that unlock Locker items, the Hole-in-One Challenge, Beat the Legend, career events with a cut, a laptop layout, pause on tab switch.
- CrazyGames build with their SDK, plus a plain build for other sites, and cover pictures.

## Future games
- Basketball, or another sport, on the same shared engine. Reuse `shared/` for players, camera, menus, sound and scores.
- Add each new game to the home page.

## Game-site requirements (CrazyGames, Poki)

These are from what we know of their rules. The sites change them, so re-check their developer docs before each submission.

### Both sites
- **HTML5, runs in their page:** the game is shown in a frame inside their site. It must work there: keys, touch, sound, saving.
- **Self-contained:** all files uploaded with relative paths. Nothing loaded from other sites, except their own SDK.
- **No outside links:** no links to other sites, app stores or social media, and no "install the app" prompts.
- **No ads of our own:** only their ads, through their SDK.
- **Pause and mute when an ad plays**, and when the tab is hidden.
- **Fast first load:** small initial download. Show something playable within seconds. Load extras later.
- **Keyboard support on desktop.** Touch support for mobile is strongly encouraged.
- **Original content only:** no copyrighted names, logos or characters.
- **Saving:** use their save system when it's available, because browser storage can be wiped inside their frame.

### CrazyGames
- **SDK (v3):**
  - Loading start and stop signals.
  - Gameplay start and stop signals.
  - Breaks between rounds (midgame ads) and optional rewarded ads.
  - Their data module for saves.
- **No full-screen button:** the site provides one.
- **Size:** keep the initial download small. There are limits on total size and file count, so check the current numbers.
- **Cover images:** in the sizes their upload page asks for.
- **Submit:** through their developer portal. They review games before publishing.

### Poki
- **SDK:**
  - A loading-finished signal.
  - Gameplay start and stop signals.
  - Commercial breaks between rounds and rewarded breaks.
- **Very small initial download:** Poki is strict about this. Aim for only a few MB before the first play.
- **Mobile:** works well on phones and tablets.
- **Submit:** Poki is selective and usually takes games that already do well elsewhere. Apply after the game has players.

### Status
- **Golf:**
  - CrazyGames build done (`golf/crazygames/`), with SDK hooks, no outside links, no full-screen button, and pause on tab hide.
  - Tested with a stand-in for their SDK, but not yet on their site.
- **Football:**
  - CrazyGames build done: `tools/build_football.py` (1.2 MB). Ads between drives, one second chance per quick drive for a rewarded ad, their saves and mute.
  - Covers and trailers are in `store/football/`. Steps and text to paste are in `LAUNCH.md`.
  - Tested with a stand-in for their SDK, but not yet on their site.
  - Next: Lincoln submits it. Then improve whatever their test audience numbers say is weak.

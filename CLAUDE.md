# Pocket Read: working rules for Claude

## About the owner
- The owner is Lincoln. He is not a programmer.
- Explain things in plain words. Keep summaries short. Say exactly what to tap or click.
- The games are live on GitHub Pages: https://clutchbuyer0.github.io/pocket-read
  - Football (Pocket Read): https://clutchbuyer0.github.io/pocket-read/
  - Golf (Caddie): https://clutchbuyer0.github.io/pocket-read/golf/
- After a change is merged, Pages updates in a minute or two. Tell him to close the tab and reopen the link.

## Who the games are for
- Mainly kids on school laptops, mostly cheap Chromebooks, during short breaks. Phones come second.
- Football (Pocket Read) is the main game. Golf (Caddie) is a side project. More sports may come later (for example basketball).

## The project
- 3D sports games in the browser that share one engine: Three.js (in `vendor/`) plus shared code in `shared/`.
- Anything reusable goes in `shared/`: players, animation, lighting, camera, menus, sound, scores. Then every game improves together.
  - `shared/athlete.js` is the shared player body. Football and golf both use it, so test both games after changing it.
- The home page (`index.html`) links to every game. Add each new game there.
  - Right now the root `index.html` is also the football game itself, with a link to golf.
- Layout:
  - `index.html`, `js/football3d.js`: football.
  - `golf/`: golf. Edit `golf/golf.js` directly: it is the only copy of the golf code in the repo. It was first made by joining parts that were never committed. Its sounds are in `golf/sfx/` (credits in `golf/sfx/CREDITS.txt`), and its commentary in `golf/voice/`.
  - `golf/crazygames/` and `golf/tools/build_crazygames.py`: the self-contained CrazyGames build. Rebuild it after golf changes. Run with `--plain` for a build for other sites, which goes to `golf/webgame/` and is git-ignored.
  - `shared/`, `vendor/`: shared code and Three.js.
- Saves live in the browser's localStorage, with keys starting `pocketread.` (golf uses `pocketread.golf.`). Never break an existing save. Read old saves and upgrade them.

## Quality bar
- **Smooth comes first.** Hold 60 fps on a low-end Chromebook with built-in graphics.
  - Auto-detect the device and lower or raise quality to match.
  - Realism matters, but never at the cost of smoothness.
- **Load fast**, even on slow school WiFi.
  - Keep files small and show the game within a few seconds.
  - Load big extras (voices, music, recordings) after the game is playable.
- **No sign-in and no downloads.** Open the link and play.
- **Keyboard and trackpad first.**
  - Don't assume a mouse, and don't need a right-click.
  - Touch controls must also work on phones.
  - Space and the arrow keys must not scroll the page during play.
- **Quick sessions.** A full game mode takes under 5 minutes, with instant restart.
- **Reasons to replay and share:**
  - high scores saved on the device;
  - a daily challenge that is the same for everyone that day (seeded by the date);
  - a short share message like "Beat my score: 42" plus the link.
- **Everything is original.** No real league, team, player, course or brand names or logos, including in page text and metadata.
  - Third-party assets (sounds, models, fonts) must have a license that allows use in a game. Record each one in a credits file.
- **Game-site ready.** Long term the games go to CrazyGames, Poki and similar sites. Follow the requirements listed in `ROADMAP.md`:
  - no outside links;
  - pause and mute when the tab is hidden;
  - self-contained files with relative paths.

## How to work
1. **Plan big requests first.** Tell Lincoln the plan in a few lines, then build it.
2. **Test every change in a headless browser:**
   - Chromium and Playwright are preinstalled.
   - Test at laptop size (1366x768) first, then phone size (430x932).
   - Check the console for errors.
   - Take screenshots and look at them before calling anything done.
   - Check the frame rate with quality set to Low, the way a Chromebook would run it.
   - Note: the cloud test browser has no graphics chip (software rendering), so its frame rate is much lower than a real device. Compare before and after instead of trusting the raw number. Say that a real-device check is still needed.
3. **Play through the game flow you touched**, start to finish, to catch broken gameplay.
4. **Keep commits small and clear.**
   - Work on a `claude/...` branch and open a PR when done.
   - Don't put model names in commits or code.
5. **When you finish, tell Lincoln:**
   - what changed;
   - what it looks like now;
   - what's still rough;
   - the best next improvement.
6. **Ask before** deleting a game, doing a full rewrite, or changing how a game plays at its core.
7. **Update `ROADMAP.md`** at the end of every session: mark what's done, and add new ideas and known issues.

## Privacy
- Lincoln's screen recordings can show phone notifications and other personal things.
- Never describe, repeat or save them. Only talk about the game.

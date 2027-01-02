# Launch guide: getting paid

The order that gets to money soonest. Steps marked **you** need your name, email or bank details.

## 1. CrazyGames (start here)

1. **You:** sign up at https://developer.crazygames.com. If you're under 18, read their terms with a parent or guardian first, because a contract and payments are involved.
2. **You:** choose to submit a new game, type HTML5, and upload `football-crazygames.zip`.
3. Upload the three covers and two trailers from `store/football/`.
4. Paste the text below.
5. **You:** play it once in their preview tool. Check that the sound, keys and ads buttons work, then submit.

What happens next, from their docs (checked through web search on 2027-01-02, so confirm on their site):
- **Basic Launch:** a small test audience. It lasts at least 7 days and 500 plays, up to about 21 days. **No ads and no pay in this stage.**
- **Full Launch:** if the numbers are good, they pick the game for everyone. Ads turn on and you get a share.
- **Payout:** once you've earned 100 euros, through Tipalti (bank or PayPal). Their terms allow up to 60 days.
- They judge play time, how many visitors start playing, and how many come back.

### Football: text to paste
- **Title:** Pocket Read
- **Category:** Sports. **Tags:** football, american football, 3D, first person, quarterback
- **Short description:** You're the quarterback. Read the defense, beat the rush and win the game in two minutes.
- **Description:** Step inside the helmet in this 3D first-person football game. Two minutes left, and you're behind. Pick a play, spot the open receiver and fire before the pocket collapses. Then take over the runner: cut, juke and break tackles all the way to the end zone. Hand it off, scramble, or line up the winning field goal. There's a new drive every day, and a fresh random drive any time.
- **Controls:**
  - Arrow keys + Enter: pick a play
  - Space: snap, juke, kick
  - A / D or left / right arrows: look around, steer the runner
  - 1 to 5: throw to a receiver (hold for a lob)
  - R: scramble. X: slide. P or Esc: pause
  - Phone: tap a receiver to throw (hold for a lob), drag to steer

### Golf
Upload the contents of `golf/crazygames/` as a second game, titled Caddie Golf. Send football first, then golf once you've seen their feedback. Golf still needs its trailers.

## 2. Other sites
- Use `football-web.zip`: no CrazyGames code and no ads inside.
- **itch.io:** quick to put up, and people can pay what they want. Good for feedback, rarely much money.
- **GameDistribution, GameMonetize, Playgama:** they pay a share of ads, but each needs its own ad code added first. Ask Claude to do one at a time.
- **Before signing anything,** look for the word "exclusive". An exclusive deal stops you using the other sites.
- **Poki:** selective. Apply once the game has good numbers somewhere else.

## Rebuilding the upload files
`python3 tools/build_football.py` makes `dist/football-crazygames.zip`. Add `--plain` for `dist/football-web.zip`.

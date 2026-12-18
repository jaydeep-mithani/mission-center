# Game design

Most game trackers feel like admin: a spreadsheet you mean to update. Mission Complete makes updating the list part of the game. You play, come back, file a debrief in a few taps, and get rewarded. The reward always points to what's next, which sends you back to play.

The rules live in [`packages/core`](../packages/core/src). The API uses them to decide what to pay. The web app runs the same code to preview a reward before you file it.

## The loop

1. **Acquire** a game you own, or mark one you want as a target.
2. **Play** it.
3. **Debrief:** update status, progress, hours, rating, or a favourite star.
4. **Rewards:** XP, then sometimes a level-up, a promotion or an achievement.
5. **Next:** every reward ends with the next achievement to aim for. HQ also recommends a game to play next.

## Missions

Every tracked game is a mission, on one platform. You can track the same game on several platforms.

| Status       | Means                  |
| ------------ | ---------------------- |
| Target       | On your wishlist       |
| Briefed      | Owned, not started yet |
| Active       | Playing it now         |
| Accomplished | Finished               |
| Platinum     | 100% complete          |
| Shelved      | Started, then put down |

Briefed and Shelved are both owned games you aren't playing. The difference is whether you've started: Briefed is the pile you haven't touched, Shelved is the games you tried and stopped. A game you don't own yet is a Target.

Progress is a percentage from 0 to 100. A few rules keep the status and the progress consistent:

- Platinum is always 100%, and reaching 100% makes a game Platinum.
- An Accomplished game shows at least its finish threshold: how much of a 100% run the main story takes. It comes from IGDB's play times: Elden Ring's story takes about 25% of the hours of a 100% run, so a finished Elden Ring starts at 25%. It's kept between 10% and 90%, because crowd-sourced play times can be wild, and it's 30% for games without play times.
- Any progress on a Briefed game makes it Active.
- Targets have no progress.
- An owned game can't go back to being a target.

### Endless games

Some games never end: online shooters like Valorant, battle royales like Fortnite, MMOs and MOBAs. They have no story to finish and nothing to take to 100%, so they're tracked as endless:

- They have no progress, and can't be Accomplished or Platinum. Active means they're in your rotation.
- Hours are what count. Each milestone of hours pays a [service ribbon](#xp), once.
- The catalog guesses which games are endless from IGDB's game modes, genres and keywords, in this order:
  1. MMOs, battle royales and MOBAs are endless.
  2. A game with a single-player mode isn't, because that mode is almost always a campaign. That holds even when the multiplayer is tagged as competitive: Assassin's Creed IV Black Flag is tagged "matchmaking" and Call of Duty 4 "e-sports". A game without multiplayer isn't either.
  3. A multiplayer-only game with a co-op campaign, or tagged as having a story ("campaign", "story mode", "story rich" and the like), isn't, even if it's also tagged as competitive.
  4. A multiplayer-only game tagged as competitive ("esports", "ranked match", "matchmaking", "battle pass", "live service" and the like) is.
  5. Otherwise, a multiplayer-only game is endless, unless it has split-screen co-op, like It Takes Two.
- IGDB gets some games wrong, and step 2 misses competitive games whose single player is bot matches. A short list of corrections in the IGDB client covers the well-known ones both ways: Counter-Strike 2, which IGDB lists with single player and a co-op campaign, and Rocket League are endless, and Forza Horizon 4, whose battle royale was a side mode, isn't.
- Players can switch it either way on any game they own. The switch sits beside the status choices, small, because the guess is usually right. A mission that was never switched follows the catalog, so a corrected guess reaches it.

### Games that have shut down

A skull on a game's cover means nobody can play it any more: it needs its servers, and they've shut down, like Concord's. It can still be added and debriefed as usual, so players keep a record of the time they put in. A game that shuts down after it's added gets the skull too, because the hangar refreshes its copy of each game once a week.

IGDB marks a game Offline when its online services end. Sometimes it dates an Offline release on each platform instead, as it does for Highguard, and then the skull waits until the game has closed wherever it came out. Platforms it was cancelled on don't count, so The Day Before, which only came out on PC, gets one. Regions do: BanG Dream! Girls Band Party! closed in Korea but still runs in Japan, so it doesn't.

IGDB also marks a game Offline when only its multiplayer has gone, like Uncharted 2's, so a single-player mode gets a closer look:

- MMOs and battle royales get the skull whatever their modes. So do free-to-play and always-online games, and games only on phones or the web: they run on their servers even when played alone.
- A game with local multiplayer or a story keeps playing, and doesn't get it. Nor does one from before 2013, when almost every game with online play and a single-player mode had a campaign.
- A newer game with online play and nothing else to go on gets it, because many online games call solo play on their servers a single-player mode, like Babylon's Fall.
- A short list of corrections covers well-known games IGDB gets wrong, both ways. Battleborn's story missions needed its servers, and Friday the 13th: The Game still plays, peer to peer.

A game that's only delisted doesn't get the skull: Forza Horizon 4 can't be bought any more, but it still plays.

### Games that aren't out yet

A game that isn't out yet can only be a Target, or Briefed as a pre-order. The API refuses any other status until the release date, and refreshes its copy of an unreleased game from the catalog every day, so a moved date takes effect. Dates IGDB knows only to the year or quarter count from the end of that year or quarter.

## XP

| Award            | XP                                 | When                                                        |
| ---------------- | ---------------------------------- | ----------------------------------------------------------- |
| Mission acquired | 10                                 | You add a game you own                                      |
| Target marked    | 5                                  | You add a game to your wishlist                             |
| Target acquired  | 15                                 | A wishlist game becomes one you own                         |
| Service history  | 25                                 | You add a game you've already finished                      |
| Mission started  | 20                                 | You start a game for the first time                         |
| Progress         | 1 per percentage point             | Your progress goes above the highest you've reported        |
| Debrief          | 5                                  | You report a change, once per game per day                  |
| Mission complete | 100                                | You finish a game                                           |
| Long haul        | 5 per hour of play time, up to 150 | You finish a game. Play time comes from IGDB's time-to-beat |
| Cold case        | 75                                 | You finish a game you got at least a year earlier           |
| Platinum         | 150                                | You take a game to 100%                                     |
| Tactical retreat | 5                                  | You shelve a game                                           |
| Service ribbon   | 20 to 150                          | An endless game reaches a milestone of hours                |
| Achievements     | 25 to 300                          | See [achievements](#achievements)                           |

Taking a 55-hour game you bought two years ago from 40% to 100% in one debrief pays:

- 60 for the progress
- 100 for finishing
- 150 for the long haul (capped)
- 75 for the cold case
- 150 for platinum
- 5 for the debrief

That's 540 XP, plus any achievements it unlocks.

Service ribbons pay for endless games instead, so a game with no ending can still earn as much as one with an ending:

| Hours | 10  | 25  | 50  | 100 | 250 | 500 | 1,000 |
| ----- | --- | --- | --- | --- | --- | --- | ----- |
| XP    | 20  | 30  | 50  | 75  | 100 | 125 | 150   |

All seven pay 550 XP, about what a campaign game pays from start to platinum.

## Fair play

There are no leaderboards, so nobody else is affected if a player lies about their progress. The rules guard against farming instead: repeating the same edit, by accident or on purpose, never pays twice.

- **Milestones pay once per game.** These are acquiring a target, starting, finishing, long haul, cold case, platinum and shelving.
- **Ribbons pay once each.** They count from the most hours ever logged, so lowering the hours and raising them again pays nothing.
- **Progress XP only pays for new ground.** Lowering progress and raising it again pays nothing.
- **The debrief reward pays once per game per day,** counted in the player's own time zone. It also needs a real change: status, progress, or more hours.
- **Starring or rating a game isn't a debrief.** It saves at once and pays no XP, so tapping a star on and off can't be farmed for the debrief achievements.
- **Games added as already finished** pay 25 for service history instead of the 100 finish reward. The finish, long-haul and cold-case rewards stay closed for that game.
- **Platinum achievements only count games taken to 100% while tracked.** Adding a game as Platinum pays for service history instead.
- **Removing a game takes back the XP it paid.** Achievements already earned stay.

## Levels and ranks

You need `50 × n × (n − 1)` XP in total to reach level n:

- Level 2 at 100 XP
- Level 3 at 300 XP
- Level 5 at 1,000 XP
- Level 10 at 4,500 XP

Each level takes 100 XP more than the last.

| Rank       | From level | Total XP |
| ---------- | ---------- | -------- |
| Recruit    | 1          | 0        |
| Cadet      | 3          | 300      |
| Specialist | 5          | 1,000    |
| Lieutenant | 8          | 2,800    |
| Captain    | 12         | 6,600    |
| Major      | 16         | 12,000   |
| Colonel    | 20         | 19,000   |
| Commander  | 25         | 30,000   |
| Legend     | 30         | 43,500   |

## Achievements

There are 56 achievements in 9 categories. Each one has a difficulty from 1, a minute in the app, to 5, years of play. The difficulty sets its tier and its XP, and orders each category from easiest to hardest.

| Difficulty | Tier   | XP  |
| ---------- | ------ | --- |
| 1          | Bronze | 25  |
| 2          | Bronze | 50  |
| 3          | Silver | 100 |
| 4          | Gold   | 150 |
| 5          | Gold   | 300 |

Genre achievements group IGDB's 23 genres into 15. For example, real-time strategy, turn-based strategy, tactics and MOBAs all count as strategy, and visual novels count as adventure. For the genre-count achievements, each finished game counts for one of its genres, so one game can't cover three genres alone.

### Collection

Build your library.

| Achievement     | Difficulty | XP  | How to earn it                   |
| --------------- | ---------- | --- | -------------------------------- |
| First Contact   | 1          | 25  | Add your first game              |
| On the Radar    | 1          | 25  | Mark a game you want as a target |
| Target Acquired | 2          | 50  | Get a game from your targets     |
| Quartermaster   | 2          | 50  | Own 10 games                     |
| Armory          | 3          | 100 | Own 25 games                     |
| Arsenal         | 4          | 150 | Own 50 games                     |
| Stockpile       | 5          | 300 | Own 100 games                    |

### Campaigns

Start games and see them through.

| Achievement          | Difficulty | XP  | How to earn it                                              |
| -------------------- | ---------- | --- | ----------------------------------------------------------- |
| Boots on the Ground  | 1          | 25  | Start playing a game                                        |
| Tactical Retreat     | 1          | 25  | Shelve a game. Knowing when to stop counts too              |
| Mission Accomplished | 2          | 50  | Finish a game                                               |
| Veteran              | 3          | 100 | Finish 5 games                                              |
| Cold Case            | 3          | 100 | Finish a game that waited a year or more in your collection |
| Ace                  | 4          | 150 | Finish 10 games                                             |
| War Hero             | 5          | 300 | Finish 25 games                                             |
| Iron Will            | 5          | 300 | Finish 50 games                                             |

### Playtime

Put in the hours.

| Achievement  | Difficulty | XP  | How to earn it                            |
| ------------ | ---------- | --- | ----------------------------------------- |
| Warm-Up      | 2          | 50  | Log 10 hours of play                      |
| Tour of Duty | 3          | 100 | Log 50 hours of play                      |
| Marathon     | 3          | 100 | Finish a game that takes 40 hours or more |
| Centurion    | 3          | 100 | Log 100 hours of play                     |
| Epic         | 4          | 150 | Finish a game that takes 80 hours or more |
| Long Service | 4          | 150 | Log 250 hours of play                     |
| Lifer        | 5          | 300 | Log 500 hours of play                     |

### Genres

Finish games across genres.

| Achievement    | Difficulty | XP  | How to earn it                           |
| -------------- | ---------- | --- | ---------------------------------------- |
| Leap of Faith  | 2          | 50  | Finish a platformer                      |
| Codebreaker    | 2          | 50  | Finish a puzzle game                     |
| Marksman       | 2          | 50  | Finish a shooter                         |
| Close Quarters | 2          | 50  | Finish a fighting or hack-and-slash game |
| Full Throttle  | 2          | 50  | Finish a racing or sports game           |
| Indie Spirit   | 2          | 50  | Finish an indie game                     |
| War Room       | 2          | 50  | Finish a strategy or tactics game        |
| Party Leader   | 2          | 50  | Finish a role-playing game               |
| Versatile      | 3          | 100 | Finish games in 3 different genres       |
| All-Rounder    | 4          | 150 | Finish games in 5 different genres       |
| Special Forces | 5          | 300 | Finish games in 8 different genres       |

### Debriefs

Keep your log up to date.

| Achievement    | Difficulty | XP  | How to earn it                                      |
| -------------- | ---------- | --- | --------------------------------------------------- |
| First Report   | 1          | 25  | File your first debrief                             |
| On a Roll      | 2          | 50  | File debriefs 3 days in a row                       |
| Weekend Ops    | 2          | 50  | File debriefs on a Saturday and the Sunday after it |
| Field Reporter | 3          | 100 | File 25 debriefs                                    |
| Week-Long Op   | 3          | 100 | File debriefs 7 days in a row                       |
| Intel Officer  | 4          | 150 | File 100 debriefs                                   |
| Unbroken       | 5          | 300 | File debriefs 30 days in a row                      |

### Hall of Fame

Rate games and star favourites.

| Achievement  | Difficulty | XP  | How to earn it                    |
| ------------ | ---------- | --- | --------------------------------- |
| First Star   | 1          | 25  | Add a game to your Hall of Fame   |
| Critic       | 2          | 50  | Rate 10 games                     |
| Hall of Fame | 2          | 50  | Add 5 games to your Hall of Fame  |
| Curator      | 3          | 100 | Rate 25 games                     |
| Pantheon     | 3          | 100 | Add 15 games to your Hall of Fame |

### Platinum

Take games to 100%.

| Achievement     | Difficulty | XP  | How to earn it                   |
| --------------- | ---------- | --- | -------------------------------- |
| Perfectionist   | 4          | 150 | Platinum a game: take it to 100% |
| Completionist   | 5          | 300 | Platinum 5 games                 |
| Flawless Record | 5          | 300 | Platinum 10 games                |

### Platforms

Play across platforms.

| Achievement     | Difficulty | XP  | How to earn it                                          |
| --------------- | ---------- | --- | ------------------------------------------------------- |
| Second Front    | 3          | 100 | Own games on 2 kinds of platform, like PC and a console |
| Platform Hopper | 4          | 150 | Own games on 3 kinds of platform                        |
| All Terrain     | 5          | 300 | Own games on 5 kinds of platform                        |

### Endless

Log hours in games that never end. These are only suggested to players with an endless game.

| Achievement | Difficulty | XP  | How to earn it                                |
| ----------- | ---------- | --- | --------------------------------------------- |
| Drop Zone   | 1          | 25  | Start an endless game, like an online shooter |
| Regular     | 2          | 50  | Log 25 hours in one endless game              |
| Main Game   | 3          | 100 | Log 100 hours in one endless game             |
| Hardened    | 4          | 150 | Log 500 hours in one endless game             |
| Old Guard   | 5          | 300 | Log 1,000 hours in one endless game           |

## What's next

After every reward, and on HQ, the app shows the next three achievements to aim for, each from a different category. Each category puts forward one: a genre achievement for a game you're playing first, then the one you're furthest along, then the easiest. The easiest of those come first, so a big ask like owning games on three kinds of platform waits until the quick wins are done. Tactical Retreat is never suggested, and endless achievements only to players with an endless game. There's always a next thing to aim for.

HQ also recommends one Briefed game to start, from those that are out and have an ending:

1. A cold case first, since it pays 75 more when you finish it.
2. Otherwise, the shortest game by time-to-beat.
3. Otherwise, the game that has waited longest.

## Records

The service record opens with a dashboard, worked out in the app from your missions:

- **Lifetime playtime** adds up the hours you logged. For a game without hours, it estimates them from your progress and IGDB's 100% play time, or for a finished game, from its time to beat. Estimates are marked with ≈. A game on two platforms counts once.
- **Collection** shows how many games have each status, against the whole collection.
- **Finish rate** is finished games out of the owned games that can be finished: endless games and pre-orders don't count. A game you finished once still counts during a replay.
- **Backlog to clear** is roughly how long the Briefed games that are out would take to finish.
- **The last 12 weeks** of XP, a column a week, with the debriefs filed in each.
- **Platforms and genres** of the games you own.

The record has three tabs below the rank: Stats (this dashboard), Achievements and the XP log, so none of them is a long scroll away. The tabs stay at the top of the screen while you scroll, and the tab is in the address, so HQ links straight to the achievements. Achievement categories fold down to a line with how many you've earned: folded on phones, open on wide screens.

Each chart is drawn in one colour, has a tooltip on every bar, and has a table view. The collection is a set of bars rather than a pie: bars are easier to compare, they keep each status's name and count beside it, and six statuses would need six colours that stay apart for colour-blind players.

## Intel

IGDB knows more about a game than its cover. Each game's sheet shows its intel: critic and player scores, a summary, facts like the awards it won at The Game Awards, its working title, its nickname, its age and whether you can pet the dog, then who made it, its engine and series, and games like it. HQ drops one fact a day about a game in your hangar.

## Feedback

- **Every form previews its reward,** using the same rules as the server.
- **Small rewards get a toast** with the XP bar.
- **Big moments get the full reveal:**
  - what triggers it: finishing a game, platinum, a cold case, a wishlist game acquired, a level-up, or an achievement;
  - what it shows: award lines one by one, the XP counting up, and the bar filling and topping out for each level gained;
  - then any promotion and achievements, and finally the next achievement.
- **Sound effects are synthesized** with Web Audio, so there are no audio files. They can be muted from the header.
- **Phones vibrate briefly** on big moments.
- **Reduced motion is respected:** with it on, everything appears at once.

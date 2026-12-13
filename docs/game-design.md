# Game design

Most game trackers feel like admin: a spreadsheet you mean to update. Mission Complete makes updating the list part of the game. You play, come back, file a debrief in a few taps, and get rewarded. The reward always points to what's next, which sends you back to play.

The rules live in [`packages/core`](../packages/core/src). The API uses them to decide what to pay. The web app runs the same code to preview a reward before you file it.

## The loop

1. **Acquire** a game you own, or mark one you want as a target.
2. **Play** it.
3. **Debrief:** update status, progress, hours, rating, or a favourite star.
4. **Rewards:** XP, then sometimes a level-up, a promotion or a medal.
5. **Next:** every reward ends with the medal you're closest to. HQ also recommends a game to play next.

## Missions

Every tracked game is a mission, on one platform. You can track the same game on several platforms.

| Status       | Means                  |
| ------------ | ---------------------- |
| Target       | On your wishlist       |
| Briefed      | Owned, not started yet |
| Active       | Playing it now         |
| Accomplished | Finished               |
| Shelved      | Set aside for now      |

Progress is a percentage from 0 to 100. A few rules keep the status and the progress consistent:

- Reaching 100% marks a game Accomplished.
- Any progress on a Briefed game makes it Active.
- Targets have no progress.
- An owned game can't go back to being a target.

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
| Mastered         | 150                                | You take a game to 100%                                     |
| Tactical retreat | 5                                  | You shelve a game                                           |
| Medals           | 15 to 150                          | See [medals](#medals)                                       |

Taking a 55-hour game you bought two years ago from 40% to 100% in one debrief pays:

- 60 for the progress
- 100 for finishing
- 150 for the long haul (capped)
- 75 for the cold case
- 150 for mastering it
- 5 for the debrief

That's 540 XP, plus any medals it unlocks.

## Fair play

There are no leaderboards, so nobody else is affected if a player lies about their progress. The rules guard against farming instead: repeating the same edit, by accident or on purpose, never pays twice.

- **Milestones pay once per game.** These are acquiring a target, starting, finishing, long haul, cold case, mastering and shelving.
- **Progress XP only pays for new ground.** Lowering progress and raising it again pays nothing.
- **The debrief reward pays once per game per day,** counted in the player's own time zone. It also needs a real change: status, progress, or more hours.
- **Games added as already finished** pay 25 for service history instead of the 100 finish reward. The finish, long-haul and cold-case rewards stay closed for that game.
- **Perfectionist only counts games taken to 100% while tracked.**
- **Removing a game takes back the XP it paid.** Medals already earned stay.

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

## Medals

| Medal                | Tier   | XP  | How to earn it                                      |
| -------------------- | ------ | --- | --------------------------------------------------- |
| First Contact        | Bronze | 25  | Add your first game                                 |
| Boots on the Ground  | Bronze | 25  | Start playing a game from your collection           |
| Mission Accomplished | Silver | 50  | Finish a game                                       |
| Ace                  | Gold   | 150 | Finish 10 games                                     |
| Perfectionist        | Gold   | 150 | Take a game to 100%                                 |
| Cold Case            | Silver | 75  | Finish a game that waited a year or more            |
| Armory               | Silver | 50  | Own 25 games                                        |
| Platform Hopper      | Silver | 50  | Own games on 3 kinds of platform                    |
| Hall of Fame         | Bronze | 25  | Mark 5 favourites                                   |
| Target Acquired      | Bronze | 25  | Buy a game from your wishlist                       |
| Weekend Ops          | Silver | 50  | File debriefs on a Saturday and the Sunday after it |
| Tactical Retreat     | Bronze | 15  | Shelve a game. Knowing when to stop counts too      |
| Field Reporter       | Silver | 50  | File 25 debriefs                                    |

## What's next

After every reward, and on HQ, the app shows up to three unearned medals you're closest to: furthest along first, then the fewest steps left. There's always a next thing to aim for.

HQ also recommends one Briefed game to start:

1. A cold case first, since it pays 75 more when you finish it.
2. Otherwise, the shortest game by time-to-beat.
3. Otherwise, the game that has waited longest.

## Feedback

- **Every form previews its reward,** using the same rules as the server.
- **Small rewards get a toast** with the XP bar.
- **Big moments get the full reveal:**
  - what triggers it: finishing a game, 100%, a cold case, a wishlist game acquired, a level-up, or a medal;
  - what it shows: award lines one by one, the XP counting up, and the bar filling and topping out for each level gained;
  - then any promotion and medals, and finally the next objective.
- **Sound effects are synthesized** with Web Audio, so there are no audio files. They can be muted from the header.
- **Phones vibrate briefly** on big moments.
- **Reduced motion is respected:** with it on, everything appears at once.

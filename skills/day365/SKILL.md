---
name: day365
description: Fast-forward a Node app through a simulated year to find what breaks later, such as expired keys, daylight saving, month-end billing, timer overflow, missed cron jobs and memory growth. Use before calling an app done when it has schedules, subscriptions, trials, tokens, retention or reminders, or when a bug only shows up after days or weeks.
---

# Day365

Tests prove that an app works now. Day365 runs it for a simulated year in seconds to minutes and reports the day something breaks.

## Steps

1. Find how the app starts and which port it uses. It must run with plain `node`.
2. Look for everything that depends on time: `setTimeout`, `setInterval`, cron, `expires`, `Date`, trials, renewals, retention, streaks, reminders.
3. Run `npx github:laaielichter/day365 init` and fill in `day365.scenario.mjs`:
   - `setup`: create an account and log in.
   - `day`: what users do on a normal day.
   - `promises`: one rule per thing you found in step 2. Return `true` or a sentence saying what went wrong.
4. Run it with a time zone that has daylight saving:

   ```
   npx github:laaielichter/day365 --tz Europe/Amsterdam --json -- node server.js
   ```

5. For every `break`, read the code and find the cause before you change anything. Fix it and run again. The finding must be gone and nothing new may appear.
6. Tell the user the day, the cause and the fix in plain words. Also report `databaseClockFiles` and `blockedHosts`: those parts were not simulated.

## Good promises

- Compare with what the business expects, not with what the code does: "every customer has exactly one invoice per calendar month".
- Check state, not logs.
- Log in again inside `day`. A real session expires during a year, and that is not a bug.

## Limits

- Node apps only. SQL such as `CURRENT_TIMESTAMP` gets the real date.
- The app runs in a copy of the folder and cannot reach the internet. A database on this machine is still the real one: point the app at a test database first.
- Never use `--in-place` or `--allow-net` unless the user asks for it.
- Levels: `break` is wrong, `warn` deserves a look, `info` is a question for the user.

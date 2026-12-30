---
name: day365
description: Fast-forward a Node or Python app through a simulated year to find what breaks later, such as expired keys, daylight saving, month-end billing, timer overflow, missed cron jobs and memory growth. Use before calling an app done when it has schedules, subscriptions, trials, tokens, retention or reminders, or when a bug only shows up after days or weeks.
---

# Day365

Tests prove that an app works now. Day365 runs it for a simulated year in seconds to minutes and reports the day something breaks.

## Steps

1. Find how the app starts and which port it uses. It must run with plain `node` or with Python 3.9 or newer. Turn off reloaders and debug mode.
2. Look for everything that depends on time: `setTimeout`, `setInterval`, `sleep`, cron, APScheduler, Celery beat, `expires`, `Date`, trials, renewals, retention, streaks, reminders.
3. Run `npx day365 init` and fill in `day365.scenario.mjs`:
   - `setup`: create an account and log in.
   - `day`: what users do on a normal day.
   - `promises`: one rule per thing you found in step 2. Return `true` or a sentence saying what went wrong.
4. Run it with a time zone that has daylight saving:

   ```
   npx day365 --tz Europe/Amsterdam --json -- node server.js
   npx day365 --tz Europe/Amsterdam --json -- python app.py
   ```

   FastAPI: `--port 8000 -- uvicorn main:app --port 8000`.

   Does the app use PostgreSQL, MySQL or MariaDB, and is Docker there? Add `--postgres` or `--mysql` (or `--mysql=mariadb:11`). The app gets an empty database on simulated time, in `DATABASE_URL`, `DB_*` and `PG*` or `MYSQL_*`. Create the tables first: `-- sh -c "npm run migrate && node server.js"`. For another form of address: `--env "DB=postgresql+asyncpg://{postgres}"`.

5. For every `break`, read the code and find the cause before you change anything. Fix it and run again. The finding must be gone and nothing new may appear.
6. Tell the user the day, the cause and the fix in plain words. Also report `databaseClockFiles` and `blockedHosts`: those parts were not simulated.

## Good promises

- Compare with what the business expects, not with what the code does: "every customer has exactly one invoice per calendar month".
- Check state, not logs.
- Log in again inside `day`. A real session expires during a year, and that is not a bug.

## Limits

- Node and Python apps only. SQLite sees the simulated date. PostgreSQL and MySQL do so only with `--postgres` or `--mysql`; otherwise they answer with the real one.
- Python: gevent, eventlet and Celery worker countdowns do not follow the simulated clock. Celery beat does.
- The app runs in a copy of the folder and cannot reach the internet. A database on this machine is still the real one: use `--postgres` or `--mysql`, or point the app at a test database first.
- Never use `--in-place` or `--allow-net` unless the user asks for it.
- Levels: `break` is wrong, `warn` deserves a look, `info` is a question for the user.

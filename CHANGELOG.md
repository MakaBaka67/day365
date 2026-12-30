# Changelog

## 0.3.0

- **PostgreSQL, MySQL and MariaDB on simulated time.** `--postgres` and `--mysql` give the app an empty database in Docker that follows the simulated year: `NOW()`, `CURRENT_TIMESTAMP`, default values, all of it. It is gone afterwards and your own database is not touched. Works for Node and Python.
- Node: a connection that is still opening now holds the clock. Before, a short timeout around a query could fire too early.
- Node: `randomUUID()`, `scryptSync()` and other crypto calls without a callback no longer slow a run down.

## 0.2.2

- Python with asyncio: a connection that is still opening now holds the clock. Before, a timeout around it could fire too early, mostly on a Mac.

## 0.2.1

- Python on Windows: apps that use asyncio could stall for minutes or jump ahead of a reply. Day365 took the pair of sockets that wakes the event loop for a question without an answer.

## 0.2.0

- **Python.** `npx day365 -- python app.py` runs a Python 3.9+ app through a year. Threads, asyncio, Flask, FastAPI and Gunicorn keep their timing, and real work still holds the clock. A background thread that dies is a finding.
- **Daily jobs in Python.** Missed and double runs are found for APScheduler, `schedule` and Celery beat.
- **SQLite sees the simulated date**, in Python, `node:sqlite` and `better-sqlite3`. That covers `CURRENT_TIMESTAMP`, `datetime('now')` and the other date functions.
- A program that the app starts now begins at the simulated date. It used to begin on day 0.
- An app that Day365 cannot give a clock is refused. It used to be reported as healthy.
- Python environments are linked instead of copied.
- New versions publish themselves to npm and GitHub.

## 0.1.0

First version. Runs a Node app through a simulated year, with scenarios, promises, a control run, a demo and an agent skill.

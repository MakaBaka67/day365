# Contributing

Thanks for helping. Comment on an issue to claim it, and it is yours.

```
git clone https://github.com/laaielichter/day365 && cd day365
npm install
pip install apscheduler schedule   # for the Python tests
npm test
```

The tests take about a minute: they simulate several years. Changed something for databases? With Docker running: `pip install "psycopg[binary]" asyncpg pymysql cryptography` and `npm run test:database`.

- **Found a false alarm?** That is the most useful report there is. Tell us the app, the command and the finding.
- **Found a real bug with Day365?** Add a scenario to `examples/`.
- **New detector?** Add one test where it finds the bug and one where a healthy app stays clean.

Everyone who contributes is credited in the changelog.

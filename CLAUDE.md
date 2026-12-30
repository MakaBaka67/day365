# Working on Day365

- `src/preload.cjs` runs inside the user's app and replaces its clocks. No dependencies, and never touch the real folder, the OS clock or the network.
- `src/runner.mjs` starts the app and moves time. `src/detect.mjs` turns recordings into findings.
- Run `npm test` before every commit. A new detector needs a test that it finds the bug and a test that a healthy app stays clean. A false alarm is worse than a miss.
- No runtime dependencies.

## Repository rules

- No personal data: no real names, email addresses, local paths or machine details.
- Commit as `laaielichter <laaielichter@users.noreply.github.com>`. No session links or generated-by lines in commits, pull requests or files.
- Contributors keep credit on their own commits. Thank them by @name in `CHANGELOG.md`.
- Do not work on an issue that a contributor claimed or has a pull request for.
- Ask before you delete, reset or force-push.

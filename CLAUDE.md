# Working on Day365

- `src/preload.cjs` runs inside the user's app and replaces its clocks. No dependencies, and never touch the real folder, the OS clock or the network.
- `src/python/sitecustomize.py` does the same for Python. Standard library only, Python 3.9 or newer. Time may only jump when `busy()` finds every thread waiting: anything new that can wait needs a `Wait`.
- `src/database/` starts a database in Docker. `clock.c` is loaded into it and moves its clock. Every jump of the app's clock is told to it first, and the app goes on only after the answer.
- `src/tools.mjs` holds the tools for agents once; `src/mcp.mjs` offers them over MCP and `src/live.mjs` from a shell. `src/scan.mjs` reads source code and runs nothing.
- `src/runner.mjs` starts the app and moves time. `src/detect.mjs` turns recordings into findings.
- Run `npm test` before every commit. A new detector needs a test that it finds the bug and a test that a healthy app stays clean. A false alarm is worse than a miss.
- No runtime dependencies.
- Release: raise the version in `package.json`, `.claude-plugin/plugin.json` and `server.json` (twice), add a `## <version>` part to `CHANGELOG.md`, merge to `main`. `release.yml` publishes to npm and the MCP Registry, and makes the tag and the GitHub release.

## Repository rules

- No personal data: no real names, email addresses, local paths or machine details.
- Commit as `laaielichter <laaielichter@users.noreply.github.com>`. No session links or generated-by lines in commits, pull requests or files.
- Contributors keep credit on their own commits. Thank them by @name in `CHANGELOG.md`.
- Do not work on an issue that a contributor claimed or has a pull request for.
- Ask before you delete, reset or force-push.

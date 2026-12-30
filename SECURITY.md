# Security

## Report a problem

Use **[Report a vulnerability](https://github.com/laaielichter/day365/security/advisories/new)**. That report is private. Please do not open a public issue for it.

Include the version, your operating system and the steps to reproduce it. Remove passwords, keys and private code first. Fixes go into the latest version.

## What Day365 protects

- **Your files.** The app runs in a temporary copy of its folder, which is deleted afterwards. `--in-place` turns this off.
- **The outside world.** Connections from Node and Python code to other machines are refused, so a simulated year sends no real email and no payments. `--allow-net` makes an exception for one host.
- **Your clock.** The system time is never changed.

## What it does not protect

Day365 is not a sandbox for untrusted code. The app runs with your own permissions. Native add-ons and programs that the app starts can still reach the network and write outside the copy. A database on your own machine is the real one, so use a test database, or `--postgres` or `--mysql`. Those start an empty one in Docker, with a fixed password, that only your own machine can reach. Only run apps that you trust.

## The project

No runtime dependencies. Workflow actions are pinned to exact commits and get read-only access unless a job needs more. CodeQL and Dependabot check the repository.

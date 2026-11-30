# Contributing

Keep contributions reusable across invitations. Use fictional content, the
public demo key, and placeholder Tally details when reproducing a problem. Keep
real invitation content, guest links, credentials, encrypted output, and
personal media out of issues, pull requests, and commits.

Run the checks with Docker Compose before submitting a pull request:

```sh
docker compose --profile test run --rm --build test
docker compose --profile test run --rm test npm run typecheck
docker compose --profile test run --rm test npm run lint
docker compose --profile test run --rm test npm run demo:build
```

Describe what changed and how you verified it. For visible changes, include a
screenshot from the generic demo when useful. Only contribute material you have
the right to share under the project's license.

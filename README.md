# ChessAssist Free Backend

A small, account-free API starter. It does not implement subscriptions, memberships,
payments, login, or user tracking. Feature availability is public and always free.

## Included endpoints

- `GET /health` — health check.
- `GET /v1/features` — public free-feature declaration.
- `POST /v1/analyze` — Stockfish position analysis.

Example request:

```json
{
  "fen": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  "depth": 12,
  "multiPv": 2
}
```

## Run locally with Docker

```bash
docker build -t chessassist-api .
docker run --rm -p 3000:3000 chessassist-api
```

Then visit `http://localhost:3000/health`.

## Cloud deployment

This repository is Docker-ready for a cloud host that supports Docker containers
(for example, Render, Railway, Fly.io, or a VPS). Create a web service from this
folder, choose the Dockerfile deployment method, and set:

- `ALLOWED_ORIGINS`: the exact Chrome extension origin(s), once the extension ID is known.
- `RATE_LIMIT_PER_MINUTE`: request limit (default 30).
- `MAX_CONCURRENT_ANALYSIS`: engine concurrency (default 2).

The host must allow outbound/in-container process execution for Stockfish. The
included Dockerfile installs the Stockfish engine in the container.

## Extension integration

The existing uploaded archive is a Manifest V3 extension with bundled scripts.
The backend cannot be considered integrated until the extension's own source is
available in an editable, maintainable form and the request/response flow is
mapped. The archive's `manifest.json` points to `assets/tne.js` and
`assets/rgn.js`; `tne.js` is a very large bundled/obfuscated script. Its archive
also contains a copyright notice naming ENDGAME SOFTWARE, LLC. This starter
therefore does not copy or rewrite that code.

For an authorized extension source tree, call:

```js
const response = await fetch(`${API_BASE}/v1/features`);
const access = await response.json();
// Render feature controls from access.features; do not gate them on a paid flag.
```

For position analysis:

```js
const response = await fetch(`${API_BASE}/v1/analyze`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ fen, depth: 12, multiPv: 2 })
});
const analysis = await response.json();
```

## Important scope

This is a backend foundation, not a claim that every ChessAssist feature is
already reimplemented. Game review, move explanations, puzzles, and lessons need
their own feature logic and product specifications. The feature endpoint declares
the intended free availability; it does not magically implement those systems.

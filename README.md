# RayTV

RayTV is a retro-inspired, multi-channel TV site built with React, TypeScript,
and Vite. Its public viewer uses a shared programme; programme editing is
restricted to an administrator and checked by the server.

## Run locally

Requires Node.js 22.9 or newer.

```sh
npm ci
cp .env.example .env
```

Open `.env` in the project root and set:

```dotenv
RAYTV_ADMIN_PASSWORD=choose-a-strong-unique-password
RAYTV_SESSION_SECRET=paste-a-random-secret-here
YOUTUBE_API_KEY=
TMDB_API_KEY=
```

Generate a session secret with `openssl rand -base64 48`. YouTube and TMDB keys
are optional. For local development, start Vite with `npm run dev`. Run
`npm test` for tests, or `npm run build` followed by `npm start` to run the
production server locally.

## API-key privacy

Enter API keys only as `YOUTUBE_API_KEY` or `TMDB_API_KEY` in the root `.env`
file, or as server-side environment secrets in your hosting provider's
dashboard. Never add keys to source files, browser settings, client-side
environment variables, or any variable beginning with `VITE_`. Vite embeds
`VITE_` variables in the public JavaScript bundle. RayTV's server proxies
key-backed requests; the YouTube API proxy requires administrator sign-in.

Keep `.env` private and untracked. `.env.example` contains variable names only,
not real credentials. See [DEPLOYMENT.md](DEPLOYMENT.md) for Vercel setup,
HTTPS, and persistent storage requirements.

## Open-source scope

RayTV's original source code is licensed under the MIT License. This does not
grant rights to third-party video, artwork, trademarks, metadata, or services
referenced by the app; check their terms before redistributing or deploying
those materials.

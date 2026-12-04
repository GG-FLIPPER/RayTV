# Public RayTV deployment

RayTV needs server-side functions, persistent storage, and private API
credentials. It cannot be deployed as a static-only site if you want
administrator-only programme edits or server-side API keys.

For local development, copy `.env.example` to `.env` in the project root and
put your values there. `.env` is ignored by Git. Never paste keys into the
website or prefix them with `VITE_`.

## Vercel

Connect the repository to Vercel and create a **private** Blob store connected
to the project. RayTV's `/api` functions use that store for shared programme
and discovery data. The store's `BLOB_READ_WRITE_TOKEN` is added to the project
environment automatically.

Set these variables in Vercel Project Settings → Environment Variables for
Production (and Preview if you use preview deployments):

- `RAYTV_ADMIN_PASSWORD`: a unique password used only for the owner sign-in.
- `RAYTV_SESSION_SECRET`: a long random value used to sign administrator
  sessions. Generate one with `openssl rand -base64 48`.
- `YOUTUBE_API_KEY`: optional YouTube Data API v3 key.
- `TMDB_API_KEY`: optional TMDB v3 key or v4 read token.

Mark credentials as sensitive. Never use a `VITE_` prefix. Redeploy after
changing environment variables. Until the administrator password and session
secret are set, the public viewer works but administrator sign-in is disabled.

## Other Node.js hosts

1. Use Node.js 22.9 or newer and install dependencies with `npm ci`.
2. Set these environment variables in the host's secret/environment settings:
   - `RAYTV_ADMIN_PASSWORD`: a unique, strong password used only for the owner
     sign-in screen.
   - `RAYTV_SESSION_SECRET`: a long random value used to sign administrator
     sessions. Generate one with `openssl rand -base64 48`.
   - `YOUTUBE_API_KEY`: optional YouTube Data API v3 key.
   - `TMDB_API_KEY`: optional TMDB v3 key or v4 read token.
   - `RAYTV_DATA_DIR`: optional path on a persistent disk for shared programme
     and discovery data. If omitted, RayTV uses `./data`.
3. Build and start with `npm run build` and `npm start`, and enable HTTPS on the
   host. Attach persistent storage to `RAYTV_DATA_DIR`; otherwise programme
   changes may be lost when the host restarts or redeploys.

Never use a `VITE_` prefix for secrets: Vite embeds those variables in the
public browser bundle. Do not commit `.env` or the `data/` directory. The
programme editor requires the server-side administrator password, and save
requests are independently authorized by the server.

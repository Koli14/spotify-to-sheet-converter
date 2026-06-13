# Spotify → Sheet converter

Paste a Spotify playlist URL or one or more track URLs, copy the result, and
paste straight into Google Sheets or Excel. Each song lands on its own row:

| Column 1 | Column 2 |
| --- | --- |
| `Artists - Title` | `m:ss` |

Built with Next.js (App Router) + TypeScript. Two input modes:

- **Playlist URL** — requires Spotify login (OAuth Authorization Code). Reads
  any playlist visible to your account.
- **Track URLs** — no login. Works against the public catalog via Client
  Credentials.

## Setup

1. Create a Spotify app at <https://developer.spotify.com/dashboard>. Copy the
   **Client ID** and **Client secret**.
2. In the app's **Redirect URIs**, add (exact match):

   ```
   http://127.0.0.1:3000/api/auth/spotify/callback
   ```

   Spotify requires `127.0.0.1` (not `localhost`) for non-HTTPS callbacks.
   When you deploy, also add `https://<your-vercel-domain>/api/auth/spotify/callback`.
3. Make sure **Web API** is checked under "Which API/SDKs are you planning to
   use?".
4. Create `.env.local` in the project root:

   ```
   SPOTIFY_CLIENT_ID=your-client-id
   SPOTIFY_CLIENT_SECRET=your-client-secret
   # Optional override; otherwise derived from the request URL
   # SPOTIFY_REDIRECT_URI=http://127.0.0.1:3000/api/auth/spotify/callback
   ```

5. Install and run:

   ```
   npm install
   npm run dev
   ```

   Open <http://127.0.0.1:3000> (use 127.0.0.1, not localhost — otherwise the
   OAuth callback won't match what's registered with Spotify).

## Usage

- **Playlist:** click **Log in with Spotify** once, then paste a playlist URL
  and click **Convert**.
- **Tracks:** paste one or more track URLs separated by spaces, commas, or
  newlines. No login needed.
- Click **Copy to clipboard**, paste into Google Sheets or Excel.

`spotify:` URIs and bare 22-character IDs (treated as tracks) also work.

### Why playlists need login

Spotify silently blocks the playlist endpoints (`/v1/playlists/{id}/tracks` →
403; `/v1/playlists/{id}` returns metadata with `tracks` field stripped) for
new apps using the Client Credentials flow. With a user OAuth token both
endpoints work normally. Track endpoints (`/v1/tracks/{id}`) are still fine
under Client Credentials, which is why tracks-only mode works without login.

Spotify-owned **editorial/algorithmic playlists** (IDs starting `37i9dQ` —
Today's Top Hits, Discover Weekly, Daily Mix, etc.) require Extended Quota
access; they will fail even when logged in.

## Deploy to Vercel

1. Push this repo to GitHub.
2. Import it on <https://vercel.com>.
3. Add `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` as environment variables.
4. Deploy, note the production URL.
5. Add `https://<your-vercel-domain>/api/auth/spotify/callback` to the Spotify
   app's Redirect URIs.

## Scripts

- `npm run dev` — start dev server
- `npm run build` — production build
- `npm run start` — run production build
- `npm run typecheck` — TypeScript check
- `npm run lint` — Next.js lint

## Project layout

```
app/
  api/
    auth/spotify/login/route.ts      Redirect to Spotify authorize
    auth/spotify/callback/route.ts   Exchange code, set token cookies
    auth/spotify/logout/route.ts     Clear token cookies
    me/route.ts                      Current login state
    convert/route.ts                 POST { input } → { count, rows, tsv }
  page.tsx                           Client UI
  layout.tsx
  globals.css
lib/
  auth.ts                            OAuth helpers, token refresh
  spotify.ts                         Client Credentials, URL parsing, fetch
  format.ts                          Artist/title + duration + TSV
```

# Spotify → Sheet converter

Paste a Spotify playlist URL or one or more track URLs, copy the result, and
paste straight into Google Sheets or Excel. Each song lands on its own row:

| Column 1 | Column 2 |
| --- | --- |
| `Artists - Title` | `m:ss` |

Built with Next.js (App Router) + TypeScript. No user login needed — uses the
Spotify Client Credentials flow against the public catalog.

## Setup

1. Create a Spotify app at <https://developer.spotify.com/dashboard> and copy
   the Client ID and Client secret. No redirect URI is required.
2. Create `.env.local` in the project root:

   ```
   SPOTIFY_CLIENT_ID=your-client-id
   SPOTIFY_CLIENT_SECRET=your-client-secret
   ```

3. Install and run:

   ```
   npm install
   npm run dev
   ```

   Open <http://localhost:3000>.

## Usage

- **Playlist:** paste a single playlist URL, e.g.
  `https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M`
- **Tracks:** paste one or more track URLs separated by spaces, commas, or
  newlines.
- Click **Convert**, then **Copy to clipboard**, and paste into the sheet.

`spotify:` URIs and bare 22-character IDs (treated as tracks) also work.

## Deploy to Vercel

1. Push this repo to GitHub.
2. Import it on <https://vercel.com>.
3. Add `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` as environment variables.
4. Deploy.

## Scripts

- `npm run dev` — start dev server
- `npm run build` — production build
- `npm run start` — run production build
- `npm run typecheck` — TypeScript check
- `npm run lint` — Next.js lint

## Project layout

```
app/
  api/convert/route.ts   POST { input } → { count, rows, tsv }
  page.tsx               Client UI
  layout.tsx
  globals.css
lib/
  spotify.ts             Token, URL parsing, playlist + tracks fetch
  format.ts              Artist/title + duration + TSV
```

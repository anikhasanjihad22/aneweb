<p align="center"><img src="assets/logo.png" width="96" alt="Rash Plugin" /></p>

# Rash Plugin

Provider extensions for **CineHub**. A plugin ("provider") is a few small JavaScript files that tell CineHub where
to find posters, details and video links. CineHub loads them from a link, so you can add or update sources without
touching the app. The layout follows the open `vega-org/plugins` template (ISC licence, see `NOTICE.md`).

```
plugins/
├─ manifest.json        list of providers (name, value, version, disabled)
├─ rash.config.json     your domain goes here
├─ providers/<name>/    source (TypeScript): catalog, posts, meta, stream, episodes, settings
├─ dist/                built files (npm run build)
├─ assets/logo.png      the Rash Plugin logo
└─ sync.js              copies manifest + dist + assets to ../public/plugins (served by the website)
```

## Where to put your domain

1. Open `plugins/rash.config.json` and set `"domain": "https://yourdomain.com"` (no trailing slash).
2. Run `npm run publish:web` inside `plugins/`, then commit and push. Vercel serves everything at
   `https://yourdomain.com/plugins/`.

Leave `domain` empty and the icons use the public GitHub CDN instead.

## Add it to CineHub

Settings → **Admin Panel** → Servers → add a server:

| Field | Value |
|---|---|
| Name | `Rash Plugin` (or one name per provider, e.g. `NASA`) |
| Source link | `https://yourdomain.com/plugins` |
| Provider value | optional, e.g. `nasa`. One provider per server gives it your name. |
| Logo link | `https://yourdomain.com/plugins/assets/logo.png` |

The Android app takes the same source link.

## Included providers

| value | what it is |
|---|---|
| `nasa` | NASA video archive |
| `archive` | Internet Archive public-domain films |
| `jellyfin`, `plex`, `webdav` | your own media server (needs its address in the settings) |
| `example` | tiny demo (3 open Blender films), **disabled**; copy it to start your own |

## Make your own provider

1. Copy `providers/example` to `providers/myprovider` and edit the files.
2. Add it to `manifest.json`: `{"display_name": "My Provider", "value": "myprovider", "version": "1.0", "icon": "__ICON__", "type": "global", "disabled": false}`.
   Raise `version` whenever you change the code, so CineHub refreshes its cache.
3. `npm install` (once), then `npm run publish:web`, commit and push.

What each file returns:

| file | export | returns |
|---|---|---|
| `catalog.ts` | `catalog` | rows for Home: `{title, filter}` |
| `posts.ts` | `getPosts({filter, page})`, `getSearchPosts({searchQuery, page})` | `{title, link, image}[]` |
| `meta.ts` | `getMeta({link})` | `{title, synopsis, image, type, tags, linkList}` |
| `episodes.ts` | `getEpisodes({url})` | `{title, link}[]` (series only) |
| `stream.ts` | `getStream({link, type})` | `{server, link, type, quality}[]` |

Only add sources you have the right to stream.

## Commands

```
npm run build        bundle providers/ into dist/
npm run sync         copy to ../public/plugins
npm run publish:web  build + sync
npm run dev          local dev server for testing
```

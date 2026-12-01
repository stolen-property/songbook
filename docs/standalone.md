# The standalone site

The standalone build is the songbook with no server. It is a folder of static files; each person's songs are
kept on their own device, in the browser's database. It is what friends and family use. The guide written for
them is [family.md](family.md).

## How it differs from the other two

| | Claude-hosted page | Unraid server | Standalone site |
|---|---|---|---|
| Where songs live | The page's database on claude.ai | Notes in the Obsidian vault | On each person's device |
| Who it is for | You | Your household, on your network | Anyone with the link |
| Works offline | No | Reads, once opened over HTTPS | Fully, once opened |
| Backups | Save to vault | The vault's own backups | Back up and Restore buttons |

All three are the same page, `src/songbook.html`. The page is told where it is running by one line the build
puts in front of it: `window.SONGBOOK_API` for the server, `window.SONGBOOK_STANDALONE` for the static site.

## Build and try it

```
node tools/build-site.js          # writes dist/
node test/visual/site.js          # browser run of the built site (needs Playwright)
```

`dist/` can be served by anything that serves files over HTTPS. Every address in it is relative, so it works
from a sub-folder.

## Publish on GitHub Pages

One-time setup, in the repository on GitHub:

1. **Settings > General > Change repository visibility > Public.** Pages on a free account needs a public
   repository. The repository holds no secrets or addresses.
2. **Settings > Pages > Build and deployment > Source: GitHub Actions.**

After that every push to `main` runs the tests, builds the site and publishes it. The workflow is
`.github/workflows/pages.yml`, and it can also be run by hand from the **Actions** tab.

A run from before step 2 was done fails with `Get Pages site failed ... Not Found`. That only means Pages was
not turned on yet. Do the two steps, then **Actions > Test and publish > Run workflow**.

The site appears at `https://<owner>.github.io/<repository>/`.

## Where things are kept on a device

- Songs, with each person's key, capo, notes and favorites: the browser database `songbook`, store `songs`.
- The page itself, the chord library and the zip library: the service worker's cache, so it opens offline.
- When the last backup was made: the browser's local storage.

The page asks the browser to keep its storage (`navigator.storage.persist()`) after the first save. Browsers
decide for themselves; Safari grants it more readily to a site on the Home Screen. Backups are the real safety.

## The backup file

A zip with one note per song and one settings file:

```
Guitar Chords/<Artist>/<Title> - <Artist>.md     the same note the Unraid server writes into the vault
songbook-settings.json                           per note: key, capo, notes, favorite, and when each changed
```

Example songs are left out. Restore reads a backup zip or loose `.md` and `.txt` notes. It adds songs that are
not on the device, updates a song when the backup's copy is newer, and never deletes. A loose note has no dates,
so it replaces a song of the same title and artist; that song's play settings are kept.

## Next: OneDrive sync

Planned, not built. The device stays the primary copy and OneDrive becomes a place it syncs to, so the songbook
keeps working offline and a second device can pick the songs up.

It needs an app registration in a Microsoft Entra tenant, done once by whoever publishes the site:

1. [Entra admin center](https://entra.microsoft.com) > **App registrations** > **New registration**.
2. Name: `Songbook`. People see this name when they sign in, and their files go in `Apps/Songbook` in their OneDrive.
3. Supported account types: **Any Entra ID Tenant + Personal Microsoft accounts**.
4. After it is created: **Authentication** > **Add a platform** > **Single-page application**, with the redirect
   URI set to the site's exact address, for example `https://<owner>.github.io/<repository>/`.
5. **API permissions** > **Add a permission** > Microsoft Graph > Delegated: `Files.ReadWrite.AppFolder` and
   `offline_access`. Leave `User.Read`.
6. Copy the **Application (client) ID** from the Overview page. It is not a secret; it goes into the build.

No client secret is created. The songbook signs people in from the browser with the authorization code flow
and PKCE, and it can only reach its own folder in their OneDrive.

People with personal Microsoft accounts can sign in as soon as that is done. People signing in with a work
account from another organization may be blocked until an admin there approves the app, because the publisher
is not verified.

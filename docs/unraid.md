# Running the songbook on Unraid

The container serves the songbook page and keeps every song as a note in the `Guitar Chords` folder of the
Obsidian vault. There is no second copy: a song saved in the app is a note in Obsidian, and a note added in
Obsidian shows up in the app within half a minute.

| Item | Value |
|---|---|
| Image | `songbook:latest`, built on the server from this repository |
| Web page | `http://SERVER:8085` |
| Songs | `/mnt/user/appdata/obsidian/Obsidian Vault/Guitar Chords` mapped to `/songs` |
| Settings | `/mnt/user/appdata/songbook` mapped to `/config` |
| Runs as | `99:100` (nobody:users), the same owner the Obsidian container needs |

## Install

In the Unraid terminal:

```
mkdir -p /mnt/user/appdata/songbook && cd /mnt/user/appdata/songbook
git clone https://github.com/stolen-property/songbook.git source
bash source/unraid/install.sh
```

The script checks first and changes nothing if the songs folder is missing or port 8085 is taken. Then it builds
the image, starts the container as `nobody:users`, saves the template so the Docker tab can edit it, and ends
with a `RESULT:` line. It never changes anything inside the vault. Run it with `PORT=8090` in front to use
another port, or with `SONGS_DIR=...` if the vault is somewhere else.

By hand, the script comes down to this:

```
chown 99:100 /mnt/user/appdata/songbook
docker build -t songbook:latest source
docker run -d --name songbook --restart unless-stopped --user 99:100 -p 8085:8080 \
  -v "/mnt/user/appdata/obsidian/Obsidian Vault/Guitar Chords:/songs" \
  -v /mnt/user/appdata/songbook:/config songbook:latest
```

`git` and `docker` are part of stock Unraid.

### If the repository is private: a deploy key instead of a token

A public repository clones with the command above and nothing else. For a private one, a deploy key is an SSH key
that can read this one repository and nothing else, so no token is typed or stored. A server set up this way keeps
working if the repository is made public later.
Make the key on the server (it lands on the flash drive, because `/root/.ssh` points to `/boot/config/ssh/root`):

```
mkdir -p /root/.ssh /mnt/user/appdata/songbook
ssh-keygen -q -t ed25519 -N '' -C songbook-deploy@$(hostname) -f /root/.ssh/songbook_deploy
cat /root/.ssh/songbook_deploy.pub
```

Add the printed line under the repository's Settings > Deploy keys, with write access left off. Then:

```
cd /mnt/user/appdata/songbook
GIT_SSH_COMMAND='ssh -i /root/.ssh/songbook_deploy -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new' \
  git clone git@github.com:stolen-property/songbook.git source
git -C source config core.sshCommand 'ssh -i /root/.ssh/songbook_deploy -o IdentitiesOnly=yes'
bash source/unraid/install.sh 2>&1 | tee install.log
```

The second-to-last line makes later `git pull`s in that folder use the same key. To take the access away, delete
the deploy key on GitHub.

Without a key, for a private repository: download it as a ZIP from GitHub in a browser, unpack it to
`/mnt/user/appdata/songbook/source`, and run the install script from there.

### In the Docker tab

The container shows as `songbook`, healthy, with its update status as "not available": the image is built on the
server, so there is nothing for Unraid to check or pull. Do not use **force update** on it; update with the
command under Update below.

Turn **Autostart** on for it. Autostart is the list Unraid starts after a reboot; Unraid stops containers
itself at shutdown, so Docker's restart policy (`unless-stopped`, kept here for crashes) would leave it stopped.
The switch is kept by container name, so it stays on through updates.

## Check it worked

- The Docker tab shows the container as **healthy** within a minute.
- `http://SERVER:8085` lists the songs already in `Guitar Chords`.
- Add a song in the app, then look in Obsidian: the note is under `Guitar Chords/<Artist>/`.

## If something is wrong

The page shows a line under the title when the server cannot do its job, and the container log
(Docker tab > songbook > Logs) has a `SETUP PROBLEM` line that names the folder. The container also turns
**unhealthy** after a few minutes.

| What you see | Cause | Fix |
|---|---|---|
| No songs listed, and "not allowed to change" the songs folder | The songs folder path in the template does not match the vault. Docker then makes an empty folder at the mistyped path, owned by root. | Correct the path in the template, and delete the empty folder Docker made. |
| Songs listed, but they cannot be added or edited | The `Guitar Chords` folder is not owned by `nobody:users`. | `chown -R 99:100 "/mnt/user/appdata/obsidian/Obsidian Vault/Guitar Chords"` |
| Key, capo, notes and favorites are not kept | `/mnt/user/appdata/songbook` is not owned by `nobody:users`. | `chown 99:100 /mnt/user/appdata/songbook` |

## Update

```
cd /mnt/user/appdata/songbook/source && git pull && bash unraid/install.sh
```

That rebuilds the image and replaces the container with one made from it. A plain restart from the Docker tab
keeps running the old image. Songs and play settings are outside the container and are not touched.

## What lives where

- Each song: `Guitar Chords/<Artist>/<Title> - <Artist>.md`. The top of the note holds title, artist, key, capo,
  tuning and tempo; the sheet is in a `chords` code block.
- Tabs and PDFs: beside the song's note, under the same name. Saved chord shapes: `Guitar Chords/_My Chords.md`.
- Your key, capo, tuning, chord style, playing notes, scroll speed and favorites: `/config/state.json`,
  keyed by note path. Renaming a note in Obsidian resets these for that song; renaming it in the app keeps them.
- Deleting a song in the app moves its note, and any tab or PDF with it, to `/config/deleted/`, named with the date and time. Nothing is
  erased; to bring a song back, move its note back into `Guitar Chords/<Artist>/` and remove the date from the name.
- A note is written beside its final place and renamed in, so Obsidian never sees half a note.

## Offline and home-screen install

Over plain `http://` the songbook works, with four things switched off by the browser: the offline copy,
"Add to Home Screen" as an app, keeping the screen awake while a song scrolls, and the tuner's listening (it still plays each string's note). All four need HTTPS.
Put the songbook behind Nginx Proxy Manager: a proxy host to `SERVER:8085` with a Let's Encrypt certificate,
Force SSL, and an access list that allows only your own networks. The songbook has no sign-in, so the access
list is what keeps it private. Afterwards check from outside your network that the name is refused (403).

Opened over HTTPS once, the page keeps a copy of itself and the last song list, and opens without a connection.
Changes still need the server.

## No sign-in

Like the Obsidian web session, the page has no login. Keep it on the home network and WireGuard.

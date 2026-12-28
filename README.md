# <img src="assets/icon.png" width="48" height="48" alt="" align="absmiddle"> Sawnic

Sawnic is a desktop music player for [Navidrome](https://www.navidrome.org/) built with Electron and React. Connect your server to browse your library, discover tracks you haven’t played and listen at your own pace.

## Getting started

You’ll need Node.js 22.12 or later, npm and a Navidrome account.

```sh
git clone https://github.com/shkregal/sawnic.git
cd sawnic
npm ci
npm test
npm start
```

On Linux, you can use [Sawnic.sh](./Sawnic.sh) after the first build. Run `npm start` again to rebuild after changing the source.

Enter your server URL, username and password on the sign-in screen. Remote servers require HTTPS. If your system provides secure storage, Sawnic can remember your login on this device. You can turn this off in **Settings → General**. Signing out removes the saved credentials.

## Listening

- **Home** shows personalized mixes, favorites, albums, artists, recently played tracks, new additions and your most played music. Sawnic builds mixes locally from your favorites, genres, artists and available listening history.
- **Library** supports album search and nine browsing modes. Press **Ctrl+K** to search. Select the heart on a track to update your favorites on the server.
- **Playback** supports seeking, shuffle, repeat and a queue. Select the microphone to open lyrics from Navidrome. With [synced lyrics](https://opensubsonic.github.io/docs/endpoints/getlyricsbysongid/), select a line to jump to it.
- **Track speed** is optional. Enable **Settings → General → Show speed controls in the player**, then select the speedometer. Choose a speed between 0.5× and 2×, or use the semitone buttons. Turn on **Preserve pitch** to change tempo alone. Double-click the slider to reset the speed. Sawnic remembers these choices per track on this device. Hiding the controls temporarily returns all tracks to 1×.
- **Playlists** from Navidrome are available for playback. New playlists and the queue last for the current session. Sawnic does not submit play counts to the server.

Sawnic loads your catalog through [OpenSubsonic](https://opensubsonic.github.io/docs/endpoints/search3/) in batches of up to 500 tracks. It checks for changes every minute and when the window regains focus, with a full refresh every 15 minutes. This leaves the server’s scan schedule unchanged. If the player cannot open the original stream, it can request an MP3 stream from servers that support transcoding.

## Settings

| Section | Options |
| --- | --- |
| General | Language, startup, minimize to tray, saved login, track speed controls and update checks |
| Appearance | Light or dark theme, six accent colors and compact layout |
| Sidebar | Choose which library sections to show. The Sawnic logo always takes you home. |
| Integrations | Share your current track through Discord Rich Presence |

By default, closing the window keeps music playing in the system tray when available. Choose **Quit** from the tray menu or press **Ctrl+Q** to exit.

### Discord Rich Presence

Start the Discord desktop app, allow activity sharing in Discord and enable **Settings → Integrations → Discord Rich Presence** in Sawnic. The public Sawnic application ID is built in. While you listen, Sawnic sends the title, artist and playback timing to the local Discord client. Pausing clears the activity. Library URLs and Navidrome credentials stay out of the activity. See [Discord RPC](https://docs.discord.com/developers/topics/rpc).

### Updates

Sawnic checks [GitHub Releases](https://github.com/shkregal/sawnic/releases) shortly after launch and every 12 hours. A new stable version triggers an in-app notification. Dismiss it once to hide that version or open the release page to review the changes. You can disable automatic checks or select **Check for updates** in **Settings → General**.

Installation is manual. For a source checkout, pull the changes, run `npm ci` and restart with `npm start`. To announce a version, publish a stable GitHub release with a tag matching the version in `package.json`, such as `v0.4.0`. Drafts, pre-releases and ordinary commits do not trigger notifications.

## Localization

English is the default. You can also choose Russian at sign-in or in **Settings → General**. Track titles and artist names appear as supplied by the server.

To add a language, use [en.js](src/locales/en.js) as a template, register the new dictionary in [i18n.js](src/i18n.js) and run `npm test` to check translations, placeholders and plural forms.

## Credits

The [Sawnic icon](assets/disc.svg) draws on the chainsaw design at sawn.space. Font and dependency license notices are in [assets](assets/).

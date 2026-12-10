# Spotify Link Cleaner

A lightweight [Spicetify](https://spicetify.app) extension that automatically cleans Spotify share links when copied. It removes tracking parameters (such as `si` and `utm_*`) and unnecessary locale prefixes such as `/intl-fr`.

No menu, no settings, and no extra steps. It runs quietly in the background. When a copied link is cleaned, the native Spotify copy notification stays in place and its text is changed to confirm the cleanup.

![Spotify Link Cleaner preview](preview.gif)

## Example

**Before**

```text
open.spotify.com/intl-fr/track/…?si=…&utm_source=share
```

**After**

```text
open.spotify.com/track/…
```

## Installation

1. Install [Spicetify](https://spicetify.app) first.
2. Copy `clean-share.js` into your Spicetify Extensions folder. Find the folder with `spicetify path userdata`.
3. Enable the extension and apply the configuration:

```bash
spicetify config extensions clean-share.js
spicetify apply
```

## Updates

The extension checks for a newer published build when Spotify starts. When an update is available, a required update dialog lets you download it immediately or choose a reminder for the next launch, tomorrow, or in three days.

For a manual installation, the **Update** button downloads `clean-share.js` directly. Replace the existing file in your Spicetify Extensions folder, run `spicetify apply`, and restart Spotify. Spicetify extensions cannot replace files in the local Extensions folder or run system commands by themselves.

If installed through Spicetify Marketplace, use the Marketplace **Installed** tab to apply Marketplace-managed updates.

## Remove

```bash
spicetify config extensions clean-share.js-
spicetify apply
```

## Version

`1.0.0`

## License

See [LICENSE](LICENSE).

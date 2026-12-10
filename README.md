# Spotify Link Cleaner

A lightweight [Spicetify](https://spicetify.app) extension that automatically cleans Spotify share links when copied. It removes tracking parameters (such as `si` and `utm_*`) and unnecessary locale prefixes such as `/intl-fr`.

No menu, no settings, and no extra steps. It runs quietly in the background. When a copied link is cleaned, the native Spotify copy notification is kept and its text is updated so users can see that the extension worked.

![Spotify Link Cleaner preview](preview.gif)

## Example

**Before**

```text
https://open.spotify.com/intl-fr/track/4uLU6hMCjMI75M1A2tKUQC?si=8f3a12b4&utm_source=share
```

**After**

```text
https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC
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

The extension checks for a newer published build when Spotify starts. If one is available, it offers to open the project page or remind you later. Updates are installed manually; the extension never replaces its own files.

## Remove

```bash
spicetify config extensions clean-share.js-
spicetify apply
```

## Version

`1.0.0`

## License

See [LICENSE](LICENSE).

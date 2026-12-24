# Publishing Pulse TV on GitHub

[Downloads](../README.md) · [Build and verify](BUILD.md) · [GitHub release documentation](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)

## What goes public

A public repository and its release files can be downloaded by anyone. This edition starts with the generic profile **Pulse Viewer**. The package ID is `my.pulse.live`, which matches versions 1.1 and 2.0. Android 1.0 and the web edition have separate settings and favourites.

The source includes the built-in catalogue and media addresses, but does not contain accounts, private playlists, viewing history or a signing key. Check any edits before publishing. Do not publish private links, credentials, local app data or keys. This project does not grant a licence to redistribute third-party media.

## Verify a build before publishing

The README links point to files on the main branch. GitHub Releases are optional. For a versioned release, keep the APK, browser file, static web ZIP and checksums together so readers can verify the exact build they downloaded.

1. Use a clean checkout of the commit you intend to publish. Follow [the build guide](BUILD.md) to verify the APK, the three SHA-256 hashes and the offline tests.
2. Review the built-in URLs, default profile, screenshots and release notes for personal data. Distribute only files intended for the public.
3. Confirm the Android package name, signing identity and version. Record the device tests you actually ran. If tests are pending, say so in the release notes.

## Create a versioned release

In the repository, choose **Releases → Draft a new release**. Select the tested commit, then create a new tag such as `v3.0.0`. Copy the notes from [RELEASE.md](../RELEASE.md) and attach all four files in [downloads](../downloads). Review the target and attachments before publishing.

With [GitHub CLI](https://cli.github.com/), a maintainer can also create a draft from a clean checkout. Run the following commands in PowerShell for version 3.0. Check for an existing draft or tag before creating one.

```powershell
git remote -v
git status --short
$revision = git rev-parse HEAD
gh release create v3.0.0 downloads/PulseTV.apk downloads/PulseTV.html downloads/PulseTV-web.zip downloads/SHA256SUMS.txt --target $revision --draft --title "Pulse TV 3.0.0" --notes-file RELEASE.md
gh release view v3.0.0 --json url,assets,isDraft
```

After publishing, test the public downloads in a signed-out browser and compare them with the SHA-256 list. If publishing stops partway through, resume the draft and add any missing assets.

## Later versions

Build and test with a stable signing key you control. Replace the copies in `downloads` and regenerate the SHA-256 list before committing. Update the Android version, release notes and README. Use a new tag so older assets remain available. The initial test build used a one-time key. See [Signing and updates](BUILD.md#signing-and-updates).

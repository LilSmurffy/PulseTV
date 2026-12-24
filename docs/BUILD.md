# Build PulseTV

You need Node 20 or newer. Run everything from the repository root.

```sh
npm ci
npm run build        # build/PulseTV.html and build/web/
npm test             # parsers, playback, scoring, upgrade, privacy
```

Open `build/PulseTV.html` in a browser to run the app.

Browser tests also need FFmpeg and Chromium:

```sh
npx playwright install chromium
sh tests/fixtures/make.sh build/fixtures
npm run test:e2e
```

## Android

**With Android Studio or Gradle** (JDK 17, Android SDK 34, Gradle 8.11):

```sh
npm run build
cd shells/android
gradle assembleDebug            # app/build/outputs/apk/debug
```

For signed release files, set `PULSE_KEYSTORE`, `PULSE_KEYSTORE_PASSWORD` and `PULSE_KEY_ALIAS`, then run `gradle assembleRelease bundleRelease`.

**Without the Android SDK.** `downloads/PulseTV.apk` is made this way. It uses the same Java files and manifest:

```sh
python3 scripts/android/package.py --android-jar android.jar --dx dx-classes --key PulseTV-signing-key.pem --out PulseTV.apk
```

- `android.jar` is the API 34 platform file from the Android SDK.
- `dx-classes` is AOSP's `platform_dalvik/dx/src` compiled with `javac`.

### Signing

Android installs an update only when it is signed with the same key. Version 3.0.1 started the current key and the ID `my.pulse.tv`. Keep `PulseTV-signing-key.pem` private and backed up, and never commit it. To use the same key with Gradle, convert it to a keystore:

```sh
openssl req -x509 -new -key PulseTV-signing-key.pem -subj "/CN=Pulse TV Community Build" -days 10950 -out cert.pem
openssl pkcs12 -export -inkey PulseTV-signing-key.pem -in cert.pem -name pulsetv -out pulsetv.p12
```

That creates a **different certificate** for the same key, so Android treats it as a different signer. Use `package.py` for updates to installed copies, or extract the certificate from an existing APK and use it as `cert.pem`.

Raise `versionCode` and `versionName` in `shells/android/app/build.gradle` for each release.

## iPhone and iPad

You need a Mac with Xcode 16 or newer.

```sh
npm run build
open shells/ios/PulseTV.xcodeproj
```

Choose a simulator and press Run. For a real device, select the PulseTV target, open **Signing & Capabilities**, choose your team and change the bundle identifier if Xcode asks. A free Apple account can sign for your own device for seven days at a time. App Store or TestFlight distribution needs a paid membership.

## Windows

You need the .NET 8 SDK. Windows 11 includes the WebView2 runtime.

```powershell
npm run build
dotnet publish shells/windows/PulseTV.csproj -c Release --self-contained true -o build/windows/PulseTV
build\windows\PulseTV\PulseTV.exe
```

The program is not code-signed, so SmartScreen may show a warning.

## Host the web edition

Upload `build/web/` to any HTTPS host. Browsers block many live streams there because broadcasters omit CORS headers. The native apps avoid that limit.

## Update the bundled lists

- **Films:** run `npm run films`, or start the **Film catalogue** workflow in GitHub Actions. It commits the new list.
- **Channels:** people can update inside the app. The snapshot is `app/data/channels.json`.

## Continuous integration

`.github/workflows/build.yml` runs the tests, builds Android and Windows, installs the APK over 3.0.1 on Android emulators and starts the Windows program. `ios.yml` builds the iOS app and runs it in a simulator. Builds are attached to each run under **Artifacts**.

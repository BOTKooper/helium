# Testing the PiP hover button

The fork bundles the button as a component extension. To try it in an existing
Helium installation, open `helium://extensions`, enable developer mode, choose
**Load unpacked**, and select `chromium/chrome/browser/resources/helium_pip`
from this checkout. Reload the player tab. Remove the extension from the same
page when finished.

Hover over a playing video. Clicking the button on its right edge requests
the browser's standard video Picture-in-Picture window. The script runs in
HTTP and HTTPS documents and matching embedded frames. It has no background
worker, storage, or network requests. When a player sets the
`disablepictureinpicture` attribute, a click temporarily removes it. The script
restores the attribute on PiP exit or a rejected request. Browser permissions,
closed shadow roots, and previews smaller than 160 by 90 visible CSS pixels
can still prevent the button from appearing.

## Automated browser check

From the repository root, with Node and Playwright installed, run
`node devutils/pip/hover.test.cjs`. Set `HELIUM_BINARY` to the executable
path to use a local Helium build. Otherwise the test uses Playwright Chromium.
The test uses a temporary browser profile and a loopback server with a canvas
video stream. It requires a graphical display.

## Native window placement

Remembering position and size requires a rebuilt browser. The video overlay
saves its screen bounds on hide or close to the local profile preference
`helium.video_pip_bounds`. Private windows skip reads and writes. The next
video uses the saved rectangle within the current display and size constraints,
adjusting for the video aspect ratio. Document PiP windows are unaffected.

With Chromium's unit_tests binary built, run the focused integration tests
from the Chromium source tree.

```sh
out/Default/unit_tests --gtest_filter='VideoOverlayWindowViewsTest.*'
```

For a manual check, move and resize the pop-out, close it, then use a different
tab with a same-aspect video. Repeat after a browser restart. Try a portrait
video and disconnect the original display to check that the window stays
visible. Changing the placement in a private window should leave the regular
profile's rectangle unchanged.

## Apple Silicon build

With Xcode and Metal selected, Homebrew, uv, and zstd available, run this
from the repository root. The script uses committed sources, the pinned
Helium macOS packaging tools, and twelve local jobs by default. Change
`HELIUM_JOBS` to adjust the job count. The first build can take hours.

```sh
devutils/pip/build-mac.sh
```

The build directory defaults to `~/.cache/helium-pip-mac`. Set
`HELIUM_MAC_WORK` to an empty directory for a different source revision.
After an interrupted compile, rerun the same command to reuse completed
objects. The script ad hoc signs the app and leaves it in the build tree.

To test the bundled component and saved bounds with Playwright, then
open the app with its own local profile, run the following commands.

```sh
work="${HELIUM_MAC_WORK:-$HOME/.cache/helium-pip-mac}"
binary="$work/build/src/out/Default/Helium.app/Contents/MacOS/Helium"
HELIUM_BINARY="$binary" HELIUM_BUNDLED=1 node devutils/pip/hover.test.cjs
"$binary" --user-data-dir="$work/test-profile" --use-mock-keychain
```

Keep using the separate profile when launching the development build.
Opening the app directly can select the same profile as the installed browser.

For regular use, double-click `Helium PiP.command` in this directory.
It runs the local build with its own profile in
`~/Library/Application Support/Helium PiP` and uses the normal macOS keychain.

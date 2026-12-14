# Testing the PiP hover button

The fork bundles the button as a component extension. To try it in an existing
Helium installation, open `helium://extensions`, enable developer mode, choose
**Load unpacked**, and select `chromium/chrome/browser/resources/helium_pip`
from this checkout. Reload the player tab. Remove the extension from the same
page when finished.

Hover over a video with a loaded frame. Clicking the top-right button requests
the browser's standard video Picture-in-Picture window. The script runs in
HTTP and HTTPS documents and matching embedded frames. It has no background
worker, storage, or network requests. Players that disable PiP, browser policy
restrictions, closed shadow roots, and previews smaller than 160 by 90 visible
CSS pixels can prevent the button from appearing.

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

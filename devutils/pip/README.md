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

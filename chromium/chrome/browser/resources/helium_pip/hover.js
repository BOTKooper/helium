// Copyright 2026 The Helium Authors
// You can use, redistribute, and/or modify this source code under
// the terms of the GPL-3.0 license that can be found in the LICENSE file.

// One control per frame, including players embedded on a different origin.
(() => {
  if (!document.pictureInPictureEnabled) return;

  const host = document.createElement('div');
  host.popover = 'manual';
  host.style.cssText = 'all: initial !important; position: fixed !important;' +
      'inset: auto !important; margin: 0 !important; padding: 0 !important;';
  const root = host.attachShadow({mode: 'closed'});
  const button = document.createElement('button');
  button.type = 'button';
  button.title = 'Picture in Picture';
  button.setAttribute('aria-label', button.title);
  const style = document.createElement('style');
  style.textContent = `
    button {
      display: grid; place-items: center; width: 40px; height: 34px;
      border: 1px solid #ffffff50; border-radius: 9px; background: #101014cc;
      color: white; cursor: pointer; box-shadow: 0 1px 5px #0004;
    }
    button:hover, button:focus-visible { background: #252530; }
    button::before {
      content: ""; width: 19px; height: 13px; border: 2px solid;
      border-radius: 3px;
      background: linear-gradient(white,white) right 2px bottom 2px / 10px 7px no-repeat;
    }`;
  root.append(style, button);

  const videos = document.getElementsByTagName('video');
  let video;
  let timeout;
  let frame;
  let pointer;
  function hide() {
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    video = null;
    host.remove();
  }

  function eligible(candidate) {
    return candidate instanceof HTMLVideoElement && candidate.isConnected &&
        candidate.videoWidth &&
        !document.pictureInPictureElement &&
        candidate.checkVisibility({opacityProperty: true, visibilityProperty: true});
  }

  function findVideo(x, y, scope = document) {
    // Look through transparent player controls, including open shadow trees.
    for (const element of scope.elementsFromPoint(x, y)) {
      if (eligible(element)) return element;
      if (element.shadowRoot && element.shadowRoot !== scope &&
          element.getRootNode() === scope) {
        const nested = findVideo(x, y, element.shadowRoot);
        if (nested) return nested;
      }
    }
    // A player may disable pointer events on the video itself. Restrict
    // this fallback to the container under the cursor, even on long feeds.
    let parent = scope.elementFromPoint(x, y)?.parentElement;
    while (parent && parent !== document.body && parent !== document.documentElement) {
      const candidates = parent.getElementsByTagName('video');
      if (candidates.length > 1) break;
      if (candidates.length) {
        const candidate = candidates[0];
        if (!eligible(candidate)) break;
        const rect = candidate.getBoundingClientRect();
        if (x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom &&
            getComputedStyle(candidate).pointerEvents === 'none') return candidate;
        break;
      }
      parent = parent.parentElement;
    }
    return null;
  }

  function update(x, y) {
    const target = findVideo(x, y);
    if (!target) return hide();
    const rect = target.getBoundingClientRect();
    const right = Math.min(innerWidth, rect.right);
    const top = Math.max(0, rect.top);
    if (right - Math.max(0, rect.left) < 160 ||
        Math.min(innerHeight, rect.bottom) - top < 90) return hide();

    video = target;
    host.style.setProperty('left', (right - 52) + 'px', 'important');
    const height = Math.min(innerHeight, rect.bottom) - top;
    host.style.setProperty('top', (top + Math.min(height / 4, 90)) + 'px', 'important');
    if (!host.isConnected) document.documentElement.append(host);
    if (!host.matches(':popover-open')) host.showPopover();
    clearTimeout(timeout);
    timeout = setTimeout(hide, 2500);
  }

  function refresh() {
    if (!pointer) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => update(pointer.x, pointer.y));
  }

  function track(event) {
    if (!event.isTrusted || event.pointerType === 'touch') return;
    cancelAnimationFrame(frame);
    if (event.target === host) {
      pointer = null;
      clearTimeout(timeout);
      return;
    }
    pointer = {x: event.clientX, y: event.clientY};
    if (!videos.length &&
        !event.composedPath().some(node => node instanceof ShadowRoot)) {
      if (video) hide();
      return;
    }
    refresh();
  }

  function reset() {
    pointer = null;
    hide();
  }

  // Scroll and lazy loading can put a different video under a stationary mouse.
  window.addEventListener('pointermove', track, true);
  window.addEventListener('enterpictureinpicture', reset, true);
  for (const event of ['loadeddata', 'playing', 'resize']) {
    window.addEventListener(event, e => {
      if (e.target instanceof HTMLVideoElement) refresh();
    }, true);
  }
  document.addEventListener('pointerleave', reset);
  document.addEventListener('scroll', () => pointer ? refresh() : hide(), true);
  document.addEventListener('fullscreenchange', reset);
  document.addEventListener('visibilitychange', reset);
  window.addEventListener('resize', reset);

  button.addEventListener('click', event => {
    event.stopPropagation();
    const target = video;
    reset();
    if (!event.isTrusted || !eligible(target)) return;

    // X and some other players suppress the native control. Only remove
    // this hint on an explicit click. Restoring it during PiP exits PiP.
    const disabled = target.getAttribute('disablepictureinpicture');
    function restore() {
      target.removeEventListener('leavepictureinpicture', restore);
      if (disabled !== null && !target.disablePictureInPicture) {
        target.setAttribute('disablepictureinpicture', disabled);
      }
    }
    if (disabled !== null) {
      target.disablePictureInPicture = false;
      target.addEventListener('leavepictureinpicture', restore, {once: true});
    }
    target.requestPictureInPicture().catch(restore);
  });
})();

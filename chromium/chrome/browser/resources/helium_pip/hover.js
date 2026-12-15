// Copyright 2026 The Helium Authors
// You can use, redistribute, and/or modify this source code under
// the terms of the GPL-3.0 license that can be found in the LICENSE file.

(() => {
  if (!document.pictureInPictureEnabled) return;

  const host = document.createElement('div');
  host.popover = 'manual';
  host.style.cssText = 'all: initial !important; position: fixed !important';
  const button = document.createElement('button');
  button.title = chrome.runtime.getManifest().name;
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
  host.attachShadow({mode: 'closed'}).append(style, button);

  function eligible(video) {
    return video instanceof HTMLVideoElement && video.isConnected && video.videoWidth &&
        video.checkVisibility({opacityProperty: true, visibilityProperty: true});
  }

  function videoAt(x, y, scope = document) {
    const stack = scope.elementsFromPoint(x, y);
    const dialog = stack[0]?.closest('dialog, [role="dialog"], [aria-modal="true"]');
    for (const element of stack) {
      if (dialog && !dialog.contains(element)) break;
      if (eligible(element)) return element;
      if (element.shadowRoot && element.getRootNode() === scope) {
        const video = videoAt(x, y, element.shadowRoot);
        if (video !== undefined) return video;
      }
    }

    // Hit testing skips videos with pointer-events: none. Search only the nearest player.
    for (let el = stack[0]; el && el !== document.body; el = el.parentElement) {
      if (el === document.documentElement || (dialog && !dialog.contains(el))) break;
      const videos = el.getElementsByTagName('video');
      if (!videos.length) continue;
      const video = videos[0];
      if (videos.length > 1 || !eligible(video) ||
          getComputedStyle(video).pointerEvents !== 'none') break;
      const {left, right, top, bottom} = video.getBoundingClientRect();
      if (x >= left && x < right && y >= top && y < bottom) return video;
      break;
    }
    // A dialog also blocks videos behind its shadow host.
    if (dialog) return null;
  }

  let pointer, frame, timeout, video;
  const sizeObserver = new ResizeObserver(() => {
    if (video && (!video.isConnected || !video.getClientRects().length)) hide();
  });
  function hide() {
    sizeObserver.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    video = null;
    host.remove();
  }

  function reset() {
    pointer = null;
    hide();
  }

  function update() {
    const target = videoAt(pointer.x, pointer.y);
    if (target !== video) {
      sizeObserver.disconnect();
      if (target) sizeObserver.observe(target);
      video = target;
    }
    if (!video || document.pictureInPictureElement) return hide();
    const rect = video.getBoundingClientRect();
    const right = Math.min(innerWidth, rect.right);
    const top = Math.max(0, rect.top);
    const height = Math.min(innerHeight, rect.bottom) - top;
    if (right - Math.max(0, rect.left) < 160 || height < 90) return hide();

    host.style.setProperty('left', (right - 52) + 'px', 'important');
    host.style.setProperty('top', (top + Math.min(height / 4, 90)) + 'px', 'important');
    if (!host.isConnected) document.documentElement.append(host);
    host.showPopover();
    clearTimeout(timeout);
    if (!button.matches(':focus')) timeout = setTimeout(hide, 2500);
  }

  function refresh() {
    cancelAnimationFrame(frame);
    if (pointer) frame = requestAnimationFrame(update);
  }

  const videos = document.getElementsByTagName('video');
  document.addEventListener('pointermove', event => {
    if (!event.isTrusted || event.pointerType === 'touch') return;
    if (event.target === host) {
      clearTimeout(timeout);
      pointer = null;
    } else {
      pointer = {x: event.clientX, y: event.clientY};
      if (!videos.length && !event.composedPath().some(node => node instanceof ShadowRoot)) {
        return hide();
      }
    }
    refresh();
  }, true);

  for (const type of ['loadeddata', 'playing', 'resize']) {
    document.addEventListener(type, refresh, true);
  }
  for (const type of ['enterpictureinpicture', 'fullscreenchange', 'visibilitychange']) {
    document.addEventListener(type, reset, true);
  }
  document.addEventListener('scroll', () => pointer ? refresh() : hide(), true);
  document.addEventListener('pointerleave', reset);
  window.addEventListener('resize', reset);

  button.onfocus = () => clearTimeout(timeout);
  button.onblur = () => { if (video) hide(); };
  button.onclick = event => {
    event.stopPropagation();
    const target = video;
    reset();
    if (!event.isTrusted || !eligible(target) || document.pictureInPictureElement) return;

    // Restoring the opt-out while PiP is open would close it.
    const disabled = target.getAttribute('disablepictureinpicture');
    function restore() {
      target.removeEventListener('leavepictureinpicture', restore);
      if (disabled !== null && !target.disablePictureInPicture) {
        target.setAttribute('disablepictureinpicture', disabled);
      }
    }
    if (disabled !== null) {
      target.disablePictureInPicture = false;
      target.addEventListener('leavepictureinpicture', restore);
    }
    target.requestPictureInPicture().catch(restore);
  };
})();

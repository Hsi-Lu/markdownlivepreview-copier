// ==UserScript==
// @name         Markdown Live Preview Copier
// @namespace    https://markdownlivepreview.com/
// @version      1.0.0
// @description  Copy the rendered preview as if you had selected all of it and copied.
// @match        https://markdownlivepreview.com/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  const BUTTON_ID = 'copy-preview-button';
  const LABEL = 'Copy preview';
  const COPIED_LABEL = 'Copied!';
  const FAILED_LABEL = 'Copy failed';

  function mount() {
    if (document.getElementById(BUTTON_ID)) return true;

    const copyButton = document.getElementById('copy-button');
    if (!copyButton || !copyButton.parentNode) return false;

    ensureStyle();
    copyButton.insertAdjacentElement('afterend', createButton());
    return true;
  }

  function ensureStyle() {
    if (document.getElementById(`${BUTTON_ID}-style`)) return;
    const style = document.createElement('style');
    style.id = `${BUTTON_ID}-style`;
    style.textContent = `#${BUTTON_ID} { margin-left: 16px; }`;
    (document.head || document.documentElement).appendChild(style);
  }

  function createButton() {
    const wrapper = document.createElement('div');
    wrapper.id = BUTTON_ID;

    const link = document.createElement('a');
    link.href = '#';
    link.textContent = LABEL;
    link.title = 'Copy the rendered preview, including formatting';
    wrapper.appendChild(link);

    let resetTimer = 0;
    const showStatus = (text) => {
      link.textContent = text;
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        link.textContent = LABEL;
      }, 1000);
    };

    wrapper.addEventListener('click', (event) => {
      event.preventDefault();
      const output = document.getElementById('output');
      if (!output) {
        showStatus(FAILED_LABEL);
        return;
      }

      // Keep focus off the editor so the copy uses the preview selection.
      const active = document.activeElement;
      if (active && active !== link && typeof active.blur === 'function') {
        const tag = active.tagName;
        if (tag === 'TEXTAREA' || tag === 'INPUT' || active.isContentEditable) {
          active.blur();
        }
      }

      copyRenderedPreview(output).then(
        (ok) => showStatus(ok ? COPIED_LABEL : FAILED_LABEL),
        () => showStatus(FAILED_LABEL)
      );
    });

    return wrapper;
  }

  // Select the preview and copy it, so the clipboard matches a manual selection:
  // formatted HTML for rich editors, and plain text for plain editors.
  function copyRenderedPreview(output) {
    const scroll = captureScroll();
    const selection = window.getSelection();
    if (!selection) {
      restoreScroll(scroll);
      return Promise.resolve(false);
    }

    let plain = '';
    let copied = false;
    try {
      selection.removeAllRanges();
      const range = document.createRange();
      range.selectNodeContents(output);
      selection.addRange(range);
      plain = selection.toString();
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    } finally {
      selection.removeAllRanges();
      restoreScroll(scroll);
    }

    if (copied) return Promise.resolve(true);
    return writeClipboard(output, plain);
  }

  function writeClipboard(output, plain) {
    if (!navigator.clipboard || typeof navigator.clipboard.write !== 'function' || typeof ClipboardItem !== 'function') {
      return Promise.resolve(false);
    }

    const html = `<html><body><!--StartFragment-->${absolutizeHtml(output)}<!--EndFragment--></body></html>`;
    let item;
    try {
      item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      });
    } catch (error) {
      return Promise.resolve(false);
    }

    return navigator.clipboard.write([item]).then(() => true, () => false);
  }

  function absolutizeHtml(output) {
    const clone = output.cloneNode(true);
    rewriteUrls(clone);
    return clone.innerHTML;
  }

  function rewriteUrls(root) {
    root.querySelectorAll('[href], [src]').forEach((node) => {
      ['href', 'src'].forEach((attribute) => {
        if (!node.hasAttribute(attribute)) return;
        const resolved = resolveUrl(node.getAttribute(attribute));
        if (resolved) node.setAttribute(attribute, resolved);
      });
    });

    root.querySelectorAll('[srcset]').forEach((node) => {
      const resolved = resolveSrcset(node.getAttribute('srcset'));
      if (resolved) node.setAttribute('srcset', resolved);
    });
  }

  function resolveSrcset(value) {
    if (!value) return null;
    return value.split(',').map((part) => {
      const trimmed = part.trim();
      const match = /^(\S+)(.*)$/.exec(trimmed);
      if (!match) return part;
      const resolved = resolveUrl(match[1]);
      if (!resolved) return part;
      return resolved + match[2];
    }).join(', ');
  }

  function resolveUrl(value) {
    if (!value || /^\s*javascript:/i.test(value)) return null;
    try {
      return new URL(value, document.baseURI).href;
    } catch (error) {
      return null;
    }
  }

  function captureScroll() {
    return ['preview', 'preview-wrapper'].map((id) => {
      const node = document.getElementById(id);
      return node ? { node, top: node.scrollTop, left: node.scrollLeft } : null;
    }).filter(Boolean).concat([{
      node: document.scrollingElement || document.documentElement,
      top: window.scrollY,
      left: window.scrollX,
    }]);
  }

  function restoreScroll(entries) {
    entries.forEach((entry) => {
      if (entry.node === document.scrollingElement || entry.node === document.documentElement) {
        window.scrollTo(entry.left, entry.top);
        return;
      }
      entry.node.scrollTop = entry.top;
      entry.node.scrollLeft = entry.left;
    });
  }

  if (!mount()) {
    const observer = new MutationObserver(() => {
      if (mount()) observer.disconnect();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    window.setTimeout(() => observer.disconnect(), 10000);
  }
})();

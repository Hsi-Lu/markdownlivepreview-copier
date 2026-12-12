// ==UserScript==
// @name         Markdown Live Preview Copier
// @namespace    https://markdownlivepreview.com/
// @version      1.1.0
// @description  Copy the rendered preview as if you had selected all of it and copied.
// @match        https://markdownlivepreview.com/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

// ============================================
// CONFIGURATION
// ============================================
const CONFIG = {
  fabPosition: 'bottom-right', // 'top-left', 'top-right', 'bottom-left', 'bottom-right'
  showNotification: true,
};

// ============================================
// PREVIEW LOOKUP
// ============================================
function findPreviewElement() {
  const outputDiv = document.getElementById('output');
  if (outputDiv) return outputDiv;

  const previewWrapper = document.getElementById('preview-wrapper');
  if (previewWrapper) {
    const nestedOutput = previewWrapper.querySelector('#output, .markdown-preview, .preview-content, [class*="preview"]');
    if (nestedOutput) return nestedOutput;
  }

  return document.querySelector('.markdown-preview, .preview-content, [class*="preview"]');
}

// ============================================
// TOAST
// ============================================
function showToast(message, type = 'success', duration = 2000) {
  if (!CONFIG.showNotification) return;

  const existing = document.getElementById('mlp-copy-toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = 'mlp-copy-toast';
  toast.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 12px 24px;
    border-radius: 8px;
    color: white;
    font-size: 14px;
    font-weight: 500;
    z-index: 99999;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    transform: translateX(120%);
    transition: transform 0.3s ease-out, opacity 0.3s ease-out;
    display: flex;
    align-items: center;
    gap: 8px;
    pointer-events: none;
    font-family: system-ui, sans-serif;
  `;

  if (type === 'success') {
    toast.style.backgroundColor = '#4CAF50';
    toast.textContent = '✅ ' + message;
  } else {
    toast.style.backgroundColor = '#f44336';
    toast.textContent = '❌ ' + message;
  }

  document.body.appendChild(toast);

  setTimeout(() => {
    toast.style.transform = 'translateX(0)';
  }, 50);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(120%)';
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 300);
  }, duration);
}

// ============================================
// COPY
// ============================================
function copyRenderedPreview(output) {
  const scroll = captureScroll();
  const selection = window.getSelection();
  if (!selection) {
    restoreScroll(scroll);
    return Promise.resolve(false);
  }

  const active = document.activeElement;
  if (active && typeof active.blur === 'function') {
    const tag = active.tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT' || active.isContentEditable) {
      active.blur();
    }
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

// ============================================
// FLOATING BUTTON
// ============================================
(function () {
  'use strict';

  function executeAndCopy() {
    try {
      const previewElement = findPreviewElement();
      if (!previewElement) {
        throw new Error('No preview element found');
      }

      copyRenderedPreview(previewElement).then((ok) => {
        if (ok) {
          showToast('Formatted text copied to clipboard!', 'success', 2000);
        } else {
          showToast('Copy failed', 'error', 3000);
        }
      }, (error) => {
        showToast('Error: ' + error.message, 'error', 3000);
      });
    } catch (error) {
      showToast('Error: ' + error.message, 'error', 3000);
    }
  }

  function createFAB() {
    if (document.getElementById('mlp-copy-fab')) return;

    const fab = document.createElement('button');
    fab.id = 'mlp-copy-fab';
    fab.type = 'button';
    fab.textContent = '📋';
    fab.title = 'Copy formatted preview';
    fab.setAttribute('aria-label', 'Copy formatted preview');

    const positionStyles = {
      'top-left': { top: '20px', left: '20px' },
      'top-right': { top: '20px', right: '20px' },
      'bottom-left': { bottom: '20px', left: '20px' },
      'bottom-right': { bottom: '20px', right: '20px' },
    };

    const pos = positionStyles[CONFIG.fabPosition] || positionStyles['bottom-right'];

    Object.assign(fab.style, {
      position: 'fixed',
      ...pos,
      width: '56px',
      height: '56px',
      borderRadius: '50%',
      backgroundColor: '#2196F3',
      color: 'white',
      border: 'none',
      boxShadow: '0 2px 10px rgba(0,0,0,0.3)',
      fontSize: '24px',
      lineHeight: '56px',
      textAlign: 'center',
      padding: '0',
      cursor: 'pointer',
      zIndex: '9999',
      transition: 'transform 0.2s, background-color 0.2s',
      outline: 'none',
    });

    fab.addEventListener('mouseenter', () => {
      fab.style.transform = 'scale(1.1)';
      fab.style.backgroundColor = '#1976D2';
    });

    fab.addEventListener('mouseleave', () => {
      fab.style.transform = 'scale(1)';
      fab.style.backgroundColor = '#2196F3';
    });

    fab.addEventListener('click', executeAndCopy);

    document.body.appendChild(fab);
  }

  if (document.body) {
    createFAB();
  } else {
    window.addEventListener('DOMContentLoaded', createFAB, { once: true });
  }
})();

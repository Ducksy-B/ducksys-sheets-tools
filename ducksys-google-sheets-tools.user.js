// ==UserScript==
// @name         Ducksy's Google Sheets Tools
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  Ducksy's Tools for Enzar's Team.
// @match        https://docs.google.com/spreadsheets/d/*
// @match        https://docs.google.com/spreadsheets/u/*/d/*
// @author       Ducksy (AS)
// @updateURL    https://github.com/Ducksy-B/ducksys-sheets-tools/raw/refs/heads/main/ducksys-google-sheets-tools.user.js
// @downloadURL  https://github.com/Ducksy-B/ducksys-sheets-tools/raw/refs/heads/main/ducksys-google-sheets-tools.user.js
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_KEY = 'gs-lookup-widget-pos';

  function activateTab(tab) {
    tab.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    ['mousedown', 'mouseup', 'click'].forEach(type => {
      tab.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    });
  }

  function getVisibleTabs() {
    return Array.from(document.querySelectorAll('.docs-sheet-tab'))
      .filter(tab => tab.offsetParent !== null);
  }

  function clampPosition(left, top, el) {
    const maxLeft = Math.max(0, window.innerWidth - el.offsetWidth - 8);
    const maxTop = Math.max(0, window.innerHeight - el.offsetHeight - 8);
    return {
      left: Math.min(Math.max(8, left), maxLeft),
      top: Math.min(Math.max(8, top), maxTop),
    };
  }

  function showPopup(message, anchorEl) {
    const existing = document.getElementById('gs-lookup-popup');
    if (existing) existing.remove();

    const popup = document.createElement('div');
    popup.id = 'gs-lookup-popup';
    popup.textContent = message;
    Object.assign(popup.style, {
      position: 'fixed',
      zIndex: '100000',
      background: '#d93025',
      color: '#ffffff',
      padding: '8px 12px',
      borderRadius: '6px',
      fontSize: '12px',
      fontFamily: 'Roboto, Arial, sans-serif',
      boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
      pointerEvents: 'none',
      whiteSpace: 'nowrap',
    });

    document.body.appendChild(popup);

    // Position the popup above or below the widget depending on screen space
    const rect = anchorEl.getBoundingClientRect();
    const top = rect.top > 50 ? rect.top - popup.offsetHeight - 8 : rect.bottom + 8;
    const left = Math.min(
      Math.max(8, rect.left),
      Math.max(8, window.innerWidth - popup.offsetWidth - 8)
    );
    popup.style.top = `${top}px`;
    popup.style.left = `${left}px`;

    setTimeout(() => popup.remove(), 3000);
  }

  function lookupSheet(rawInput, container) {
    const query = rawInput.trim();
    if (!query) {
      showPopup('Please enter a sheet number.', container);
      return;
    }

    // Strip leading zeros from input (keeping a single "0" if the query is all zeros)
    const normalized = query.replace(/^0+(?=\d)/, '');
    const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // Allows any number of leading zeros before the target number, while blocking extra digits
    // e.g. "114" matches "114", "0114", "Plan 00114", but NOT "1114", "10114", or "1140"
    const exactNumberRegex = new RegExp(`(?:^|\\D)0*${escaped}(?:\\D|$)`);

    const tabs = getVisibleTabs();
    const match = tabs.find(tab => {
      const nameEl = tab.querySelector('.docs-sheet-tab-name');
      const name = (nameEl ? nameEl.textContent : tab.textContent).trim();
      return exactNumberRegex.test(name);
    });

    if (match) {
      activateTab(match);
    } else {
      showPopup(`Sheet #${query} does not exist.`, container);
    }
  }

  function makeDraggable(container, handle) {
    let isDragging = false;
    let offsetX = 0;
    let offsetY = 0;

    function onMouseMove(e) {
      if (!isDragging) return;
      const pos = clampPosition(e.clientX - offsetX, e.clientY - offsetY, container);
      container.style.left = `${pos.left}px`;
      container.style.top = `${pos.top}px`;
    }

    function onMouseUp() {
      if (!isDragging) return;
      isDragging = false;
      handle.style.cursor = 'grab';
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);

      const rect = container.getBoundingClientRect();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ left: rect.left, top: rect.top }));
      } catch (_) {}
    }

    handle.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const rect = container.getBoundingClientRect();
      // Switch from bottom/right anchoring to left/top on first drag
      container.style.bottom = 'auto';
      container.style.right = 'auto';
      container.style.left = `${rect.left}px`;
      container.style.top = `${rect.top}px`;

      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      isDragging = true;
      handle.style.cursor = 'grabbing';

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });
  }

  function injectLookupUI() {
    if (document.getElementById('gs-lookup-widget')) return;

    const container = document.createElement('div');
    container.id = 'gs-lookup-widget';
    Object.assign(container.style, {
      position: 'fixed',
      bottom: '42px',
      right: '16px',
      zIndex: '99999',
      display: 'flex',
      alignItems: 'center',
      gap: '4px',
      background: '#ffffff',
      border: '1px solid #dadce0',
      borderRadius: '6px',
      padding: '4px 6px',
      boxShadow: '0 2px 6px rgba(0,0,0,0.18)',
      fontFamily: 'Roboto, Arial, sans-serif',
      userSelect: 'none',
    });

    const dragHandle = document.createElement('span');
    dragHandle.textContent = '⋮⋮';
    dragHandle.title = 'Drag to move';
    Object.assign(dragHandle.style, {
      cursor: 'grab',
      color: '#5f6368',
      fontSize: '13px',
      padding: '0 3px',
      lineHeight: '1',
      letterSpacing: '-2px',
    });

    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Sheet #';
    Object.assign(input.style, {
      width: '68px',
      padding: '3px 6px',
      fontSize: '12px',
      border: '1px solid #dadce0',
      borderRadius: '4px',
      outline: 'none',
      userSelect: 'text',
    });

    const button = document.createElement('button');
    button.textContent = 'Lookup Sheet';
    Object.assign(button.style, {
      padding: '4px 8px',
      fontSize: '12px',
      background: '#1a73e8',
      color: '#ffffff',
      border: 'none',
      borderRadius: '4px',
      cursor: 'pointer',
      whiteSpace: 'nowrap',
    });

    ['keydown', 'keyup', 'keypress', 'mousedown', 'click'].forEach(evt => {
      input.addEventListener(evt, e => e.stopPropagation());
    });

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        lookupSheet(input.value, container);
      }
    });

    button.addEventListener('mousedown', e => e.stopPropagation());
    button.addEventListener('click', e => {
      e.stopPropagation();
      lookupSheet(input.value, container);
    });

    container.appendChild(dragHandle);
    container.appendChild(input);
    container.appendChild(button);
    document.body.appendChild(container);

    // Restore saved position if available
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && typeof saved.left === 'number' && typeof saved.top === 'number') {
        const pos = clampPosition(saved.left, saved.top, container);
        container.style.bottom = 'auto';
        container.style.right = 'auto';
        container.style.left = `${pos.left}px`;
        container.style.top = `${pos.top}px`;
      }
    } catch (_) {}

    makeDraggable(container, dragHandle);

    // Keep widget on-screen if the browser window is resized
    window.addEventListener('resize', () => {
      if (container.style.left && container.style.top) {
        const rect = container.getBoundingClientRect();
        const pos = clampPosition(rect.left, rect.top, container);
        container.style.left = `${pos.left}px`;
        container.style.top = `${pos.top}px`;
      }
    });
  }

  const timer = setInterval(() => {
    const tabs = getVisibleTabs();
    if (tabs.length > 0) {
      clearInterval(timer);

      const lastTab = tabs[tabs.length - 1];
      if (tabs.length > 1 && !lastTab.classList.contains('docs-sheet-active-tab')) {
        activateTab(lastTab);
      }

      injectLookupUI();
    }
  }, 500);

  setTimeout(() => clearInterval(timer), 15000);
})();

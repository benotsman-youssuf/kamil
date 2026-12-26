(function () {
  'use strict';

  const QURAN_URL = chrome.runtime.getURL('quran.json');
  let verses = null;
  let loading = false;

  // ── Load quran data ──
  async function loadQuran() {
    if (verses) return verses;
    if (loading) return null;
    loading = true;
    try {
      const res = await fetch(QURAN_URL);
      verses = await res.json();
    } catch (e) {
      console.warn('[Kamil] Failed to load quran.json', e);
      verses = [];
    }
    loading = false;
    return verses;
  }

  // ── Fuzzy search (simple) ──
  function normalize(s) {
    return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }
  function search(q, limit) {
    if (!verses || !q) return [];
    const nq = normalize(q);
    const out = [];
    for (const v of verses) {
      const text = normalize(v.textNoTashkeel);
      const surah = normalize(v.surah);
      if (text.includes(nq) || surah.includes(nq) || String(v.aya) === nq) {
        out.push(v);
        if (out.length >= limit) break;
      }
    }
    return out;
  }

  // ── Styles ──
  const STYLE = `
    .kamil-dropdown {
      position: absolute;
      z-index: 2147483647;
      background: #fff;
      border: 1px solid #e2e2e2;
      border-radius: 8px;
      box-shadow: 0 4px 16px rgba(0,0,0,.12);
      max-height: 320px;
      overflow-y: auto;
      width: 320px;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 14px;
      direction: rtl;
    }
    .kamil-item {
      padding: 8px 12px;
      cursor: pointer;
      border-bottom: 1px solid #f0f0f0;
    }
    .kamil-item:hover, .kamil-item.active {
      background: #f5f5f5;
    }
    .kamil-item .surah {
      font-size: 12px;
      color: #666;
    }
    .kamil-item .text {
      margin-top: 2px;
      line-height: 1.6;
    }
    .kamil-empty {
      padding: 12px;
      color: #999;
      text-align: center;
    }
  `;
  let styleInjected = false;
  function injectStyle() {
    if (styleInjected) return;
    const s = document.createElement('style');
    s.textContent = STYLE;
    document.head.appendChild(s);
    styleInjected = true;
  }

  // ── Enabled toggle ──
  let kamilEnabled = true;
  try {
    chrome.storage.sync.get({ kamilEnabled: true }, (p) => { kamilEnabled = p.kamilEnabled !== false; });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && changes.kamilEnabled) {
        kamilEnabled = changes.kamilEnabled.newValue !== false;
        if (!kamilEnabled) closeDropdown();
      }
    });
  } catch (e) { kamilEnabled = true; }

  // ── State ──
  let activeInput = null;
  let dropdown = null;
  let results = [];
  let activeIdx = 0;
  let query = '';
  let triggerStart = -1;

  function closeDropdown() {
    if (dropdown) { dropdown.remove(); dropdown = null; }
    results = [];
    activeIdx = 0;
    query = '';
    triggerStart = -1;
  }

  function positionDropdown(input) {
    const rect = input.getBoundingClientRect();
    const dd = dropdown;
    dd.style.left = (rect.left + window.scrollX) + 'px';
    dd.style.top = (rect.bottom + window.scrollY + 4) + 'px';
  }

  function renderDropdown(input) {
    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.className = 'kamil-dropdown';
      document.body.appendChild(dropdown);
      injectStyle();
    }
    if (results.length === 0) {
      dropdown.innerHTML = '<div class="kamil-empty">لا توجد نتائج</div>';
    } else {
      dropdown.innerHTML = results.map((v, i) => `
        <div class="kamil-item ${i === activeIdx ? 'active' : ''}" data-idx="${i}">
          <div class="surah">${v.surah} — ${v.aya}</div>
          <div class="text">${v.textNoTashkeel}</div>
        </div>
      `).join('');
      dropdown.querySelectorAll('.kamil-item').forEach(el => {
        el.addEventListener('mousedown', (e) => {
          e.preventDefault();
          selectResult(parseInt(el.dataset.idx));
        });
      });
    }
    positionDropdown(input);
  }

  function selectResult(idx) {
    const v = results[idx];
    if (!v || !activeInput) return;
    const text = `${v.textTashkeel || v.textNoTashkeel} ﴿${v.surah}:${v.aya}﴾`;
    // Replace from triggerStart to cursor
    const el = activeInput;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      const val = el.value;
      const before = val.slice(0, triggerStart);
      const after = val.slice(el.selectionStart);
      el.value = before + text + ' ' + after;
      el.selectionStart = el.selectionEnd = before.length + text.length + 1;
    } else {
      // contenteditable
      const sel = window.getSelection();
      if (sel && sel.rangeCount) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(document.createTextNode(text + ' '));
      }
    }
    closeDropdown();
    el.focus();
  }

  function handleInput(e) {
    if (!kamilEnabled) return;
    const el = e.target;
    if (!el) return;
    const isField = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable;
    if (!isField) return;

    let val, cursor;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      val = el.value;
      cursor = el.selectionStart;
    } else {
      // contenteditable: get text
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      const range = sel.getRangeAt(0);
      // simple: use full text content
      val = el.textContent;
      cursor = range.startOffset;
    }
    // Find last '/' before cursor
    const slashIdx = val.lastIndexOf('/', cursor);
    if (slashIdx === -1 || cursor - slashIdx < 1) {
      closeDropdown();
      return;
    }
    // query is text after slash up to cursor
    const q = val.slice(slashIdx + 1, cursor);
    if (q.length === 0) { closeDropdown(); return; }
    // If there's a space in query, stop
    if (/\s/.test(q)) { closeDropdown(); return; }

    activeInput = el;
    triggerStart = slashIdx;
    query = q;
    loadQuran().then(() => {
      results = search(query, 8);
      activeIdx = 0;
      renderDropdown(el);
    });
  }

  function handleKeydown(e) {
    if (!dropdown) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = Math.min(activeIdx + 1, results.length - 1);
      renderDropdown(activeInput);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = Math.max(activeIdx - 1, 0);
      renderDropdown(activeInput);
    } else if (e.key === 'Enter') {
      if (results.length > 0) {
        e.preventDefault();
        selectResult(activeIdx);
      }
    } else if (e.key === 'Escape') {
      closeDropdown();
    }
  }

  function handleBlur() {
    setTimeout(closeDropdown, 150);
  }

  function handleDocClick(e) {
    if (dropdown && !dropdown.contains(e.target)) closeDropdown();
  }

  // ── Init ──
  function attach(el) {
    if (el._kamil) return;
    el._kamil = true;
    el.addEventListener('input', handleInput);
    el.addEventListener('keydown', handleKeydown);
    el.addEventListener('blur', handleBlur);
  }

  function scan() {
    document.querySelectorAll('input, textarea, [contenteditable="true"]').forEach(attach);
  }

  // Mutation observer for dynamic fields
  const mo = new MutationObserver(() => scan());
  if (document.body) {
    mo.observe(document.body, { childList: true, subtree: true });
  }
  scan();
  document.addEventListener('click', handleDocClick, true);

  // Preload data
  loadQuran();

  console.log('[Kamil] Quran autocomplete active ✓');
})();
(function () {
  'use strict';

  const QURAN_URL = chrome.runtime.getURL('quran.json');
  let verses = null;

  async function loadQuran() {
    if (verses) return verses;
    try {
      const res = await fetch(QURAN_URL);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      verses = await res.json();
    } catch (e) {
      console.warn('[Kamil] Failed to load quran.json', e);
      verses = [];
    }
    return verses;
  }

  function normalize(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }
  function search(q, limit) {
    if (!verses || !q) return [];
    const nq = normalize(q);
    const out = [];
    for (const v of verses) {
      const text = normalize(v.textNoTashkeel);
      const surah = normalize(v.surah);
      if (text.includes(nq) || surah.includes(nq) || String(v.aya) === nq || String(v.id) === nq) {
        out.push(v);
        if (out.length >= limit) break;
      }
    }
    return out;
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

  // ── Styles ──
  const STYLE = `
    .kamil-dropdown { position: absolute; z-index: 2147483647; background: #fff; border: 1px solid #e2e2e2; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,.12); max-height: 320px; overflow-y: auto; width: 320px; font-family: system-ui, -apple-system, sans-serif; font-size: 14px; direction: rtl; }
    .kamil-item { padding: 8px 12px; cursor: pointer; border-bottom: 1px solid #f0f0f0; }
    .kamil-item:hover, .kamil-item.active { background: #f5f5f5; }
    .kamil-item .surah { font-size: 12px; color: #666; }
    .kamil-item .text { margin-top: 2px; line-height: 1.6; }
    .kamil-empty { padding: 12px; color: #999; text-align: center; }
  `;
  let styleInjected = false;
  function injectStyle() {
    if (styleInjected) return;
    const s = document.createElement('style');
    s.textContent = STYLE;
    (document.head || document.documentElement).appendChild(s);
    styleInjected = true;
  }

  // ── State ──
  let activeEl = null;
  let query = '';
  let dropdown = null;
  let results = [];
  let activeIdx = 0;
  let triggerStart = -1;

  function closeDropdown() {
    if (dropdown) { dropdown.remove(); dropdown = null; }
    results = [];
    activeIdx = 0;
    triggerStart = -1;
  }

  function positionDropdown(el) {
    const rect = el.getBoundingClientRect();
    dropdown.style.left = (rect.left + window.scrollX) + 'px';
    dropdown.style.top = (rect.bottom + window.scrollY + 4) + 'px';
  }

  function renderDropdown(el) {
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
      dropdown.querySelectorAll('.kamil-item').forEach(el2 => {
        el2.addEventListener('mousedown', (e) => { e.preventDefault(); selectResult(parseInt(el2.dataset.idx)); });
      });
    }
    positionDropdown(el);
  }

  // ── Get text + cursor for an element ──
  function getTextAndCursor(el) {
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      return { text: el.value, cursor: el.selectionStart ?? el.value.length };
    }
    // contenteditable
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return { text: el.textContent || '', cursor: (el.textContent || '').length };
    const range = sel.getRangeAt(0);
    // Compute offset within the element's text content
    const preRange = document.createRange();
    preRange.selectNodeContents(el);
    preRange.setEnd(range.startContainer, range.startOffset);
    const cursor = preRange.toString().length;
    return { text: el.textContent || '', cursor };
  }


  function selectResult(idx) {
    const v = results[idx];
    if (!v || !activeEl) return;
    const verseText = (v.textTashkeel || v.textNoTashkeel) + ' \uFD3F' + v.surah + ':' + v.aya + '\uFD3E';
    const el = activeEl;
    const isInput = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA';

    if (isInput) {
      const { text, cursor } = getTextAndCursor(el);
      const before = text.slice(0, triggerStart);
      const after = text.slice(cursor);
      el.value = before + verseText + ' ' + after;
      el.selectionStart = el.selectionEnd = before.length + verseText.length + 1;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      // contenteditable (Tiptap, Lexical, Slate, Quill, ProseMirror, etc.)
      // Use execCommand which routes through the editor's input pipeline.
      try {
        const sel = window.getSelection();
        if (sel && sel.rangeCount) {
          const range = sel.getRangeAt(0);
          const preRange = document.createRange();
          preRange.selectNodeContents(el);
          preRange.setEnd(range.startContainer, range.startOffset);
          const curOffset = preRange.toString().length;
          // select trigger text
          function nodeAtOffset(root, off) {
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
            let cur = 0, node = null, noff = 0;
            while (walker.nextNode()) {
              const n = walker.currentNode;
              if (cur + n.length >= off) { node = n; noff = off - cur; break; }
              cur += n.length;
            }
            return { node, offset: noff };
          }
          const s = nodeAtOffset(el, triggerStart);
          const e = nodeAtOffset(el, curOffset);
          if (s.node && e.node) {
            const r = document.createRange();
            r.setStart(s.node, s.offset);
            r.setEnd(e.node, e.offset);
            sel.removeAllRanges();
            sel.addRange(r);
            document.execCommand('delete', false, null);
          }
        }
        document.execCommand('insertText', false, verseText + ' ');
      } catch (err) {
        console.warn('[Kamil] insert failed', err);
        // fallback
        el.textContent = (el.textContent || '').slice(0, triggerStart) + verseText + ' ' + (el.textContent || '').slice(triggerStart + (query || '').length + 1);
      }
    }
    closeDropdown();
    activeEl.focus();
  }

  function handleInput(e) {
    if (!kamilEnabled) return;
    const el = e.target;
    if (!el) return;
    const isField = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable;
    if (!isField) return;
    // (debug removed)

    const { text, cursor } = getTextAndCursor(el);
    // debug removed
    const slashIdx = text.lastIndexOf('/', cursor);
    if (slashIdx === -1 || cursor - slashIdx < 1) { closeDropdown(); return; }
    const q = text.slice(slashIdx + 1, cursor);
    if (q.length === 0) { closeDropdown(); return; }
    if (/\s/.test(q)) { closeDropdown(); return; }

    activeEl = el;
    triggerStart = slashIdx;
    query = q;
    (async () => {
      try {
        await loadQuran();
        results = search(query, 8);
        activeIdx = 0;
        renderDropdown(el);
      } catch (err) {
        console.warn('[Kamil]', err);
      }
    })();
  }

  function handleKeydown(e) {
    if (!dropdown) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = Math.min(activeIdx + 1, results.length - 1);
      renderDropdown(activeEl);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = Math.max(activeIdx - 1, 0);
      renderDropdown(activeEl);
    } else if (e.key === 'Enter') {
      if (results.length > 0) {
        e.preventDefault();
        selectResult(activeIdx);
      }
    } else if (e.key === 'Escape') {
      closeDropdown();
    }
  }

  function handleBlur() { setTimeout(closeDropdown, 200); }
  function handleDocClick(e) { if (dropdown && !dropdown.contains(e.target)) closeDropdown(); }

  // ── Scan including shadow roots ──
  function collectFields(root) {
    const fields = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null);
    let node;
    while ((node = walker.nextNode())) {
      if (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA' || node.isContentEditable || node.getAttribute?.('contenteditable') === 'true') {
        fields.push(node);
      }
      if (node.shadowRoot) {
        fields.push(...collectFields(node.shadowRoot));
      }
    }
    return fields;
  }

  function attach(el) {
    if (el._kamil) return;
    el._kamil = true;
    el.addEventListener('input', handleInput);
    el.addEventListener('keydown', handleKeydown);
    el.addEventListener('blur', handleBlur);
  }

  function scan(root) {
    collectFields(root || document).forEach(attach);
  }

  // Mutation observer for dynamic fields (including shadow roots via composed events)
  const mo = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType === 1) scan(node);
      }
    }
  });
  if (document.body) mo.observe(document.body, { childList: true, subtree: true });
  // Also observe shadow roots when they appear
  scan(document);
  document.addEventListener('click', handleDocClick, true);

  // Preload data
  loadQuran();

  console.log('[Kamil] Quran autocomplete active ✓');
})();
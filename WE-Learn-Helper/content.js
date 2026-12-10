// Runs in the course frame's MAIN world. Only aggregate counts leave this frame.
(() => {
  'use strict';
  const parentOrigin = 'https://welearn.sflep.com';
  if (window === top || parent !== top || location.ancestorOrigins[0] !== parentOrigin) return;
  const channel = 'wl-helper-v1';
  const mark = 'data-wlh-correct';
  let enabled = false, connected = false, timer = 0, previous = '';
  const letters = i => i < 26 ? String.fromCharCode(65 + i) : String(i + 1);

  // The course prints question numbers with CSS counter b. A section can reset it.
  function numbers() {
    const result = new Map();
    let count = 0;
    for (const node of document.querySelectorAll('et-item,et-sub-item,h3,h4,h5,et-choice')) {
      if (node.closest('et-script') || node.closest('et-choice') !== null && !node.matches('et-choice')) continue;
      if (node.matches('et-item')) count = 0;
      const style = getComputedStyle(node);
      const reset = style.counterReset.match(/(?:^|\s)b(?:\s+(-?\d+))?(?=\s|$)/);
      if (reset) count = Number(reset[1] || 0);
      if (!node.matches('et-choice')) continue;
      const step = style.counterIncrement.match(/(?:^|\s)b(?:\s+(-?\d+))?(?=\s|$)/);
      count += Number(step?.[1] ?? 1);
      const index = node.getAttribute('et-index');
      result.set(node, step ? count : (/^\d+$/.test(index) ? index : count));
    }
    return result;
  }

  function scan() {
    timer = 0;
    if (!connected) return;
    const questions = numbers(), desired = new Map();
    const stats = { total: questions.size, matched: 0, missing: 0, invalid: 0, multiple: 0, ambiguous: 0 };
    for (const [node, number] of questions) {
      try {
        const c = window.angular?.element(node).data('$etChoiceController');
        if (!c || c.hasKey !== true) { stats.missing++; continue; }
        const lists = node.querySelectorAll(':scope > .wrapper > ol');
        const options = lists.length === 1 ? [...lists[0].children] : [];
        const keys = c.key;
        if (!options.length || options.some(o => o.localName !== 'li') ||
            c.optionLength !== options.length || !Array.isArray(keys) || !keys.length ||
            new Set(keys).size !== keys.length ||
            !Array.from(keys).every(i => Number.isInteger(i) && i >= 0 && i < options.length) ||
            (keys.length > 1 && !c.multiple)) {
          stats.invalid++; continue;
        }
        const flexible = c.multiple && ['any','include','each'].includes(c.multipleScoreMode);
        if (c.multiple && c.multipleScoreMode && !flexible && c.multipleScoreMode !== 'exact') {
          stats.invalid++; continue;
        }
        stats.matched++;
        if (c.multiple) stats.multiple++;
        if (flexible) stats.ambiguous++;
        if (!enabled) continue;
        const label = [...keys].sort((a,b) => a-b).map(letters).join('、');
        for (const i of keys) {
          desired.set(options[i], flexible ? '✓ 第' + number + '题 · 可选 ' + letters(i) + '（按题目要求选择）'
            : '✓ 第' + number + '题 · ' + label);
        }
      } catch { stats.invalid++; }
    }
    for (const old of document.querySelectorAll('[' + mark + ']')) {
      if (!desired.has(old)) old.removeAttribute(mark);
    }
    for (const [li, label] of desired) {
      if (li.getAttribute(mark) !== label) li.setAttribute(mark, label);
    }
    const signature = JSON.stringify(stats);
    if (signature !== previous) {
      parent.postMessage({ channel, type: 'counts', stats }, parentOrigin);
      previous = signature;
    }
  }
  function queue() {
    if (connected && !timer) timer = setTimeout(scan, 90);
  }
  addEventListener('message', event => {
    const msg = event.data;
    if (event.source !== parent || event.origin !== parentOrigin || msg?.channel !== channel ||
        msg.type !== 'display' || typeof msg.enabled !== 'boolean') return;
    connected = true;
    enabled = msg.enabled;
    previous = '';
    clearTimeout(timer);
    scan();
  });
  new MutationObserver(queue).observe(document.documentElement, {
    subtree: true, childList: true, attributes: true, attributeFilter: ['et-index','id','multiple']
  });
  // Angular may populate or replace the controller without changing the DOM.
  setInterval(() => { if (!document.hidden) queue(); }, 1500);
  addEventListener('pageshow', queue);
  parent.postMessage({ channel, type: 'ready' }, parentOrigin);
})();

(() => {
  'use strict';
  const origin = 'https://centercourseware.sflep.com', channel = 'wl-helper-v1';
  const fields = ['total','matched','missing','invalid','multiple','ambiguous'];
  let frame, stats, enabled = true, scheduled = false;
  const host = document.createElement('div');
  const root = host.attachShadow({mode:'closed'});
  root.innerHTML = `
    <style>
      :host { all:initial; position:fixed; z-index:10000; display:block; }
      :host([hidden]) { display:none }
      section { color:#153833; background:#f5faf8; font:14px/1.45 system-ui,sans-serif;
        border-bottom:1px solid #bad8cd; padding:5px 9px; box-sizing:border-box }
      header { display:flex; flex-wrap:wrap; justify-content:flex-end; align-items:center; gap:5px 14px }
      label,button,input { cursor:pointer }
      input { accent-color:#08774d; vertical-align:middle }
      button { color:#124c40; background:white; border:1px solid #a5c8bd; border-radius:6px; padding:4px 9px }
      small { display:block; padding:5px 0; text-align:right; font-size:13px }
      small[hidden] { display:none }
    </style>
    <section aria-label="WE Learn 听力助手">
      <header><strong>听力助手</strong><span role="status"></span>
      <label><input type="checkbox" role="switch">显示答案</label>
      <button type="button" aria-expanded="false">调试</button></header>
      <small hidden></small>
    </section>`;
  const toggle = root.querySelector('input'), detail = root.querySelector('small');
  const button = root.querySelector('button');
  const reserve = document.createElement('style');
  document.documentElement.append(reserve, host);
  function status() {
    if (!frame) return '等待课件框架';
    if (!stats) return '等待课件数据';
    const s = stats;
    const state = !s.total ? '未识别到支持的题型' : s.matched === s.total ? '读取完成' : '部分数据不可用';
    return state + ' · 识别 ' + s.total + ' 题 · 匹配 ' + s.matched + ' 题';
  }
  function send() {
    frame?.contentWindow?.postMessage({channel,type:'display',enabled}, origin);
  }
  function layout() {
    scheduled = false;
    if (!frame || !frame.isConnected) { host.hidden = true; reserve.textContent = ''; return; }
    const r = frame.getBoundingClientRect();
    host.hidden = r.width < 160 || r.height < 150 || r.bottom <= 0 || r.top >= innerHeight;
    if (host.hidden) { reserve.textContent = ''; return; }
    host.style.left = r.left + 'px';
    host.style.top = r.top + 'px';
    host.style.width = r.width + 'px';
    const h = Math.ceil(host.getBoundingClientRect().height);
    // Reserve a strip inside the iframe's original rectangle. Its viewport shrinks
    // by the strip height, leaving the site's own resizing and side controls intact.
    const rule = 'iframe#contentFrame{box-sizing:border-box!important;border-top:' + h + 'px solid transparent!important}';
    if (reserve.textContent !== rule) reserve.textContent = rule;
    // If the site rejects the layout rule, keep the popup usable without covering the course.
    host.style.visibility = parseFloat(getComputedStyle(frame).borderTopWidth) >= h ? 'visible' : 'hidden';
  }
  function schedule() {
    if (!scheduled) { scheduled = true; requestAnimationFrame(layout); }
  }
  function render() {
    toggle.checked = enabled;
    root.querySelector('[role=status]').textContent = status();
    detail.textContent = stats ?
      '控制器或答案缺失 ' + stats.missing + ' · 结构异常 ' + stats.invalid +
      ' · 多选 ' + stats.multiple + ' · 非固定组合 ' + stats.ambiguous +
      ' · ' + (enabled ? '正在显示' : '已隐藏') :
      '仅支持指定课件域中的 et-choice。若刚安装扩展，请重新打开课程页。';
    schedule();
  }
  toggle.onchange = () => chrome.storage.local.set({enabled:toggle.checked});
  button.onclick = () => {
    detail.hidden = !detail.hidden;
    button.setAttribute('aria-expanded', String(!detail.hidden));
    schedule();
  };
  const size = new ResizeObserver(schedule);
  size.observe(host);
  function loaded() { stats = null; render(); send(); }
  function locate() {
    const next = document.querySelector('iframe#contentFrame');
    if (next === frame) return;
    if (frame) { frame.removeEventListener('load', loaded); size.unobserve(frame); }
    frame = next;
    if (frame) { frame.addEventListener('load', loaded); size.observe(frame); }
    loaded();
  }
  addEventListener('message', event => {
    const msg = event.data;
    if (!frame || event.source !== frame.contentWindow || event.origin !== origin || msg?.channel !== channel) return;
    if (msg.type === 'ready') { send(); return; }
    if (msg.type !== 'counts' || !fields.every(k => Number.isSafeInteger(msg.stats?.[k]) && msg.stats[k] >= 0)) return;
    stats = Object.fromEntries(fields.map(k => [k,msg.stats[k]]));
    render();
  });
  function setEnabled(value) { enabled = value !== false; render(); send(); }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.enabled) setEnabled(changes.enabled.newValue);
  });
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (msg?.type === 'status') reply({status:status()});
  });
  addEventListener('resize', schedule);
  addEventListener('scroll', schedule, true);
  addEventListener('pageshow', loaded);
  chrome.storage.local.get({enabled:true}).then(pref => {
    enabled = pref.enabled !== false;
    new MutationObserver(locate).observe(document.documentElement, {childList:true,subtree:true,attributes:true,attributeFilter:['id']});
    locate();
    render();
  });
})();

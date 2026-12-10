const toggle = document.querySelector('input');
const statusLine = document.querySelector('[role=status]');
chrome.storage.local.get({enabled:true}).then(({enabled}) => {
  toggle.checked = enabled !== false;
  toggle.disabled = false;
});
toggle.onchange = () => chrome.storage.local.set({enabled:toggle.checked});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.enabled) toggle.checked = changes.enabled.newValue !== false;
});
async function refresh() {
  try {
    const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
    const result = await chrome.tabs.sendMessage(tab.id, {type:'status'}, {frameId:0});
    statusLine.textContent = result.status;
  } catch {
    statusLine.textContent = '请打开 WE Learn 课程页。若刚安装，请在保存学习进度后重新打开题页。';
  }
}
refresh();
setInterval(refresh, 1200);

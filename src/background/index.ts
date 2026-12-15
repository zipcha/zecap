// service worker: 아이콘을 누르면 결산 화면을 새 탭으로 연다.
chrome.action.onClicked.addListener(() => {
  void chrome.tabs.create({ url: chrome.runtime.getURL('recap.html') });
});

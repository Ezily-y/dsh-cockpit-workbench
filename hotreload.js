// 开发模式热加载。
//
// 宿主端点 /cockpit-workbench/bundle 返回当前打包的版本号与整份 iframe 文档；
// 版本号一变，就用 document.write 把新文档写进来，等于给这一个面板做了一次刷新，
// 不用刷新整个浏览器页面。工作台数据在 localStorage，重写文档不会丢。
//
// 只在宿主目录里存在 dev-hotreload 标记文件时生效（该标记不进版本控制）。
(function hotReload() {
  let known = null;
  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const response = await fetch('/cockpit-workbench/bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Cockpit-Bundle': '1' },
        body: '{}',
      });
      if (!response.ok) return;
      const value = await response.json();
      if (!value.dev || !value.version) return;
      if (known === null) { known = value.version; return; }
      if (value.version !== known && value.html) {
        known = value.version;
        document.open();
        document.write(value.html);
        document.close();
      }
    } catch {
      // 宿主没起或端点没注册：静默跳过，不影响正常使用
    } finally {
      busy = false;
    }
  }
  setInterval(tick, 2500);
})();

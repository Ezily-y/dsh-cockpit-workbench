window.__ModuleLoader__.load({
  id: 'dsh-cockpit-workbench',
  factory(require) {
    const React = require('react');
    const documentHtml = /* DOCUMENT */ null;
    const id = 'dsh-cockpit-workbench';
    const title = () => '座舱工作台';
    function WorkbenchPane() {
      const frame = React.useRef(null);
      const syncTheme = React.useCallback(() => {
        const element = frame.current;
        const root = element?.contentDocument?.documentElement;
        if (!root) return;
        const host = getComputedStyle(element);
        for (const name of ['bg-layer-1', 'label-primary', 'label-secondary',
          'border-l3', 'interactive-bg-hover', 'label-primary-inverted', 'state-business-primary']) {
          const key = '--dsw-alias-' + name;
          root.style.setProperty(key, host.getPropertyValue(key));
        }
        root.style.setProperty('--wb-font', host.fontFamily);
        root.style.colorScheme = host.colorScheme;
      }, []);
      React.useEffect(() => {
        const observer = new MutationObserver(syncTheme);
        for (let element = frame.current?.parentElement; element; element = element.parentElement) {
          observer.observe(element, { attributes: true });
        }
        const scheme = matchMedia('(prefers-color-scheme: dark)');
        scheme.addEventListener('change', syncTheme);
        syncTheme();
        return () => { observer.disconnect(); scheme.removeEventListener('change', syncTheme); };
      }, [syncTheme]);
      return React.createElement('iframe', {
        ref: frame, onLoad: syncTheme,
        title: title(), srcDoc: documentHtml,
        style: { display: 'block', width: '100%', height: '100%', flex: '1 1 auto', minHeight: 0, border: 0 }
      });
    }
    return { inject: ['slots', 'sidebarRightTabs'], apply(ctx) {
      ctx.effect(() => ctx.sidebarRightTabs.register({
        id, kind: 'cockpit-workbench', title, keepMounted: true,
        guide: [{ id: 'workbench', order: 11, title, description: () => '查看项目节点、任务和来源记录' }]
      }));
      for (const [name, component] of [
        ['sidebar.right.pane.tab', WorkbenchPane],
        ['sidebar.right.pane.tab.title', title]
      ]) {
        ctx.effect(() => ctx.slots.inject(name, () => ctx.slots.register({ name, key: id }, component)));
      }
    }};
  }
});

import { readFileSync, writeFileSync } from 'node:fs';
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const html = read('workbench.html')
  .replace('/* STYLE */', () => read('style.css'))
  .replace('/* DATA */', () => read('mock-data.js'))
  .replace('/* APP */', () => read('evidence.js') + '\n' + read('operations.js') + '\n' + read('owners.js') + '\n' + read('roster.js') + '\n' + read('adapters.js') + '\n' + read('ui.js') + '\n' + read('workspace.js') + '\n' + read('app.js'));
writeFileSync(new URL('client.js', import.meta.url), read('client.template.js').replace('/* DOCUMENT */ null', () => JSON.stringify(html)));

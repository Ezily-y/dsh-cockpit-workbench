// 真实来源同步：把工作电脑连接器产出的规范记录，映射成工作台的事项与来源。
//
// 三步：pullSources() 取数 → planSync() 纯函数算差异（可单测）→ applySync() 落库。
// 幂等键：来源系统 + 上游稳定 ID（record.extId）。重复同步只更新原记录，保留既有引用。

const SYNC_ENDPOINT = '/cockpit-workbench/sources';
const SYNC_LABELS = { 原始要求: '原始要求', 受理回邮: '受理回邮', 交付回邮: '交付说明', 派工: 'TB 指派', 确认: '确认信息' };

function syncThreadKey(subject) {
  return String(subject || '').replace(/^\s*(回复|答复|转发|RE|Re|FW|Fw)\s*[:：]\s*/, '').trim();
}

function syncDomain(title) {
  const text = String(title || '');
  const rules = [
    ['语音交互', /语音|唤醒|可见即可说|快捷指令/],
    ['导航', /导航|SR|地图/],
    ['多媒体', /多媒体|音乐|视频|蓝牙/],
    ['车控', /车控|空调|灯光|灯语|车设/],
    ['场景引擎', /场景|智慧场景/],
    ['车云', /车云|后台|云端|MQTT|TSP/i],
  ];
  const hit = rules.find(([, pattern]) => pattern.test(text));
  return hit ? hit[0] : '';
}

function syncCarOf(record, fallback) {
  return record.car || fallback || '未识别';
}

function sourceFromRecord(record) {
  return {
    extId: record.extId,
    channel: record.channel,
    title: record.title,
    body: record.body || '',
    date: record.date || isoDate(),
    url: record.url || '',
    urlAlt: record.url_plain || '',
    author: record.author || '',
  };
}

// 明显的行政/系统通知不是需求，进候选由人判断，不自动建事项
const NOTICE_PATTERN = /(工会|会费|问卷|调研|慰问|篮球|消防|钓鱼|验证码|每周快报|Access to the|权限开通|培训通知|午餐|轮换|报销|预提)/;

function isNotice(record) {
  return NOTICE_PATTERN.test(`${record.title || ''} ${record.body || ''}`);
}

// 纯函数：给定当前事项和上游记录，算出要新建/更新什么。
// 不触碰 DOM、不写 storage，便于用虚构样例单测。
function planSync(items, payload) {
  const records = Array.isArray(payload?.records) ? payload.records : [];
  const plan = { create: [], attach: [], candidates: [], unchanged: 0, problems: payload?.problems || [] };
  const byExt = new Map();
  for (const item of items) {
    for (const source of item.sources || []) {
      if (source.extId) byExt.set(source.extId, item);
    }
  }

  const threads = new Map();
  const mailRecords = records.filter((r) => r.channel === '邮件');
  for (const record of mailRecords) {
    const key = syncThreadKey(record.title);
    if (!threads.has(key)) threads.set(key, []);
    threads.get(key).push(record);
  }

  // 邮件按线程归并，TB 一条任务一条事项：同名任务不能合并，各有各的上游 ID
  const createFor = (seed, mergeByTitle) => {
    const existing = mergeByTitle
      ? items.find((x) => x.title === seed.title && x.type === seed.type && x.car === seed.car)
      : null;
    if (existing) return existing;
    const item = { id: crypto.randomUUID(), ...seed, sources: [], files: [], related: [] };
    plan.create.push(item);
    items.push(item);
    return item;
  };

  const attachTo = (item, record, label) => {
    const existing = (item.sources || []).find((s) => s.extId === record.extId);
    if (existing) {
      existing.title = record.title;
      existing.body = record.body || existing.body;
      existing.date = record.date || existing.date;
      existing.url = record.url || existing.url;
      existing.urlAlt = record.url_plain || existing.urlAlt || '';
      // 上游后来能识别出车型了：把之前记成「未识别」的事项一起纠正，避免重复建事项
      if (item.car === '未识别' && record.car) {
        item.car = record.car;
        plan.corrected = (plan.corrected || 0) + 1;
      }
      if (!item.domain && record.car) item.domain = syncDomain(record.title);
      plan.unchanged += 1;
      return false;
    }
    item.sources = item.sources || [];
    item.sources.push({ ...sourceFromRecord(record), label });
    plan.attach.push({ item: item.id, extId: record.extId });
    return true;
  };

  for (const record of records) {
    if (byExt.has(record.extId)) {
      const item = byExt.get(record.extId);
      attachTo(item, record, '');
      continue;
    }
    if (record.channel === 'TB') {
      const owner = items.find((x) => (x.sources || []).some((s) => s.extId === record.extId));
      if (owner) { attachTo(owner, record, SYNC_LABELS[record.stage] || ''); continue; }
      const item = createFor({
        type: 'test',
        title: record.title,
        description: record.body || '由 TB 指派同步',
        status: '待我派工',
        car: syncCarOf(record),
        domain: syncDomain(record.title),
        follow: record.due || '',
        mine: true,
      }, false);
      attachTo(item, record, SYNC_LABELS[record.stage] || 'TB 指派');
    } else if (record.channel === '邮件') {
      // 识别不出车型、或属于行政/系统通知的邮件，先当候选，不建事项
      if (!record.car || isNotice(record)) { plan.candidates.push(record); continue; }
      const thread = threads.get(syncThreadKey(record.title));
      const stages = thread.map((r) => r.stage);
      // 同一线程里各封邮件的分类可能不一致，按线程统一：出现过场景引擎就归场景引擎
      const kind = thread.some((r) => r.kind === '场景引擎') ? 'scene' : 'cloud';
      const threadTitle = syncThreadKey(record.title);
      const item = items.find((x) => (x.type === 'scene' || x.type === 'cloud')
        && x.title === threadTitle && x.car === syncCarOf(record, x.car));
      const target = item || createFor({
        type: kind,
        title: threadTitle,
        description: record.body || '',
        status: stages.includes('交付回邮') ? '待确认关闭' : '待回邮',
        car: syncCarOf(record),
        domain: syncDomain(threadTitle),
      }, true);
      attachTo(target, record, SYNC_LABELS[record.stage] || '邮件');
    } else if (record.channel === '钉钉') {
      const sameCar = items.filter((x) => x.car === syncCarOf(record, '') && x.type !== 'test');
      const sameDomain = sameCar.filter((x) => x.domain && x.domain === syncDomain(record.title + record.body));
      const target = sameDomain.length === 1 ? sameDomain[0] : sameCar.length === 1 ? sameCar[0] : null;
      if (target) attachTo(target, record, SYNC_LABELS[record.stage] || '确认信息');
      else plan.candidates.push(record);
    }
  }
  return plan;
}

async function pullSources() {
  const response = await fetch(SYNC_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Cockpit-Sources': '1' },
    body: JSON.stringify({ op: 'load' }),
  });
  if (!(response.headers.get('content-type') || '').includes('application/json')) {
    throw new Error('DSH 来源服务未加载，请重启桌面客户端。');
  }
  const value = await response.json();
  if (!response.ok || value.error) throw new Error(value.error || '来源服务不可用');
  return value;
}

function applySync(plan, payload) {
  state.lastSync = { at: new Date().toISOString(), generatedAt: payload.generatedAt || '', counts: payload.counts || {} };
  state.syncCandidates = plan.candidates.slice(0, 50);
  if (!state.syncSeen) state.syncSeen = {};
  for (const record of payload.records || []) state.syncSeen[record.extId] = record.date || '';
  save();
}

async function syncSources() {
  const payload = await pullSources();
  const plan = planSync(state.items, payload);
  applySync(plan, payload);
  const parts = [`新增 ${plan.create.length}`, `更新 ${plan.attach.length}`, `未变 ${plan.unchanged}`];
  if (plan.candidates.length) parts.push(`待核对 ${plan.candidates.length}`);
  notify(`来源同步：${parts.join(' · ')}`);
  if (plan.candidates.length) showSyncCandidates(plan.candidates);
  render();
}

// 清空同步来的事项：只删带 extId 的来源所属事项，手工新建的保留
function clearSynced() {
  const kept = state.items.filter((item) => !(item.sources || []).some((source) => source.extId));
  const removed = state.items.length - kept.length;
  state.items = kept;
  state.lastSync = null;
  state.syncCandidates = [];
  state.syncSeen = {};
  save();
  return removed;
}

function showSyncCandidates(candidates) {
  const dialog = $('editor');
  form('待核对的来源', [], () => {});
  $('fields').innerHTML = '<p>这些记录无法可靠对应到已有事项，先保留候选，不自动建事项。关闭后可在设置页再次同步。</p>' +
    candidates.map((c) => `<p>${esc(c.channel)} · ${esc(c.date)} · ${esc(c.title)}<br>${esc(String(c.body || '').slice(0, 160))}</p>`).join('');
  // 只留「关闭」：这个对话框只是查看，不该有保存动作，也不能没有出口
  const save = dialog.querySelector('[value=ok]');
  if (save) save.hidden = true;
  const cancel = dialog.querySelector('[value=cancel]');
  if (cancel) cancel.textContent = '关闭';
  dialog.querySelector('footer').hidden = false;
}

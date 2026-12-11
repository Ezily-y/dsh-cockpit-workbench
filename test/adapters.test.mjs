// 用虚构样例验证来源同步的纯逻辑：不联网、不碰浏览器、不读真实数据。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const code = readFileSync(new URL('../adapters.js', import.meta.url), 'utf8');
const load = () => new Function('isoDate', 'crypto', `${code}\nreturn {planSync, syncThreadKey, syncDomain};`)(
  (offset = 0) => {
    const date = new Date(Date.UTC(2026, 0, 5));
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  },
  { randomUUID: () => 'id-' + Math.random().toString(16).slice(2) },
);
const fixture = JSON.parse(readFileSync(new URL('./fixtures/sources.example.json', import.meta.url), 'utf8'));

test('邮件线程合并成一条事项，交付回邮后进入待确认关闭', () => {
  const { planSync } = load();
  const items = [];
  const plan = planSync(items, fixture);
  const scene = items.find((x) => x.type === 'scene');
  assert.ok(scene, '应生成场景引擎事项');
  assert.equal(scene.status, '待确认关闭');
  assert.equal(scene.sources.length, 4, '同一线程的三封邮件 + 一条相关确认应挂在同一条事项下');
  assert.deepEqual(scene.sources.map((s) => s.label), ['原始要求', '受理回邮', '交付说明', '确认信息']);
});

test('TB 指派生成测试事项并标出待我派工', () => {
  const { planSync } = load();
  const items = [];
  planSync(items, fixture);
  const task = items.find((x) => x.type === 'test');
  assert.ok(task);
  assert.equal(task.status, '待我派工');
  assert.equal(task.car, '样车甲');
  assert.ok(task.sources[0].extId.startsWith('TB:'));
});

test('无法定位事项的钉钉记录只进候选，不建事项', () => {
  const { planSync } = load();
  const items = [];
  const plan = planSync(items, fixture);
  assert.equal(plan.candidates.length, 1);
  assert.equal(items.some((x) => x.title.includes('示例同事')), false);
});

test('重复同步不产生重复事项或重复来源', () => {
  const { planSync } = load();
  const items = [];
  planSync(items, fixture);
  const itemCount = items.length;
  const sourceCount = items.reduce((n, x) => n + x.sources.length, 0);

  const again = planSync(items, fixture);
  assert.equal(items.length, itemCount, '重复同步不应新增事项');
  assert.equal(items.reduce((n, x) => n + x.sources.length, 0), sourceCount, '重复同步不应新增来源');
  assert.equal(again.attach.length + again.create.length, 0);
});

test('上游记录更新时保留既有引用，只改来源正文', () => {
  const { planSync } = load();
  const items = [];
  planSync(items, fixture);
  const scene = items.find((x) => x.type === 'scene');
  scene.citations = [{ sourceId: scene.sources[0].extId, label: '原始要求', quote: '请为样车甲新增两条场景数据' }];

  const updated = structuredClone(fixture);
  updated.records[0].body = updated.records[0].body.replace('待处理', '已派工');
  planSync(items, updated);

  assert.equal(items.find((x) => x.type === 'scene').citations.length, 1, '引用应保留');
  assert.ok(items.find((x) => x.type === 'test').sources[0].body.includes('已派工'), '来源正文应更新');
});

test('线程标题去掉回复前缀后才归并', () => {
  const { syncThreadKey } = load();
  assert.equal(syncThreadKey('回复: 示例需求'), '示例需求');
  assert.equal(syncThreadKey('RE: 示例需求'), '示例需求');
  assert.equal(syncThreadKey('示例需求'), '示例需求');
});

test('上游后来识别出车型时纠正旧事项，不另建一条', () => {
  const { planSync } = load();
  const items = [];
  const withoutCar = structuredClone(fixture);
  for (const record of withoutCar.records) if (record.channel === 'TB') record.car = '';
  planSync(items, withoutCar);
  const task = items.find((x) => x.type === 'test');
  assert.equal(task.car, '未识别');

  const withCar = structuredClone(fixture);
  const count = items.length;
  const plan = planSync(items, withCar);
  assert.equal(items.length, count, '不应新增事项');
  assert.equal(items.find((x) => x.type === 'test').car, '样车甲');
  assert.equal(plan.corrected, 1);
});

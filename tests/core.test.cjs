'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../core.js');

const {
  sections,
  brief,
  normalizeImportPayload,
  DEMO_INPUT,
  MAX_FIELD_LEN,
  MAX_TITLE_LEN,
  MIN_RATE,
  MAX_RATE,
  MIN_TARGET_SEC,
  MAX_TARGET_SEC
} = Core;

test('默认虚构示例可复算且完整度与预计时长口径一致', () => {
  const r = brief(DEMO_INPUT);
  assert.equal(r.presentCount, 8);
  assert.equal(r.missing.length, 0);
  assert.equal(r.score, 100);
  assert.equal(r.complete, true);
  assert.equal(r.coreReady, true);
  const expectedChars = r.text.replace(/\s+/g, '').length;
  assert.equal(r.charCount, expectedChars);
  assert.equal(r.estSeconds, Math.ceil((expectedChars / 200) * 60));
  assert.equal(r.withinTarget, true);
  assert.equal(r.privacyHints.length, 0);
  assert.match(r.text, /^什么时候开始：[\s\S]*这次想解决什么：/);
});

test('缺口按固定顺序列出，且前三条进入追问列表', () => {
  const r = brief({ when: '今天早上', where: '左膝外侧', speechRate: 200, targetSeconds: 180 });
  assert.equal(r.presentCount, 2);
  assert.equal(r.missing.length, 6);
  assert.equal(r.score, 25);
  assert.equal(r.coreReady, false);
  assert.deepEqual(r.coreMissing, ['what', 'ask']);
  assert.deepEqual(r.follow, ['具体感觉', '变化规律', '影响了什么']);
  assert.equal(r.followQuestions.length, 3);
  assert.equal(r.followQuestions[0].id, 'what');
});

test('空对象与纯空白字符串不会伪造内容，时长为 0 秒', () => {
  const r1 = brief({});
  assert.equal(r1.score, 0);
  assert.equal(r1.text, '');
  assert.equal(r1.charCount, 0);
  assert.equal(r1.estSeconds, 0);
  assert.equal(r1.openingSeconds, 0);
  assert.equal(r1.complete, false);
  assert.equal(r1.verdictTone, 'empty');

  const r2 = brief({ when: '   \n\t ', where: '   ', ask: '' });
  assert.equal(r2.presentCount, 0);
  assert.equal(r2.missing.length, 8);
  assert.equal(r2.estSeconds, 0);
});

test('保留用户内部换行并规范化 CRLF 为 LF', () => {
  const r = brief({ what: '第一行：刺痛\r\n第二行：偶尔发紧' });
  assert.equal(r.values.what, '第一行：刺痛\n第二行：偶尔发紧');
  assert.match(r.text, /具体感觉：第一行：刺痛\n第二行：偶尔发紧/);
});

test('语速、目标时长和预计超时的边界计算准确', () => {
  const longText = '测'.repeat(300);
  const r = brief({
    when: longText,
    where: '右上腹',
    what: '胀闷',
    ask: '需要做哪些检查',
    speechRate: 120,
    targetSeconds: 60
  });
  const chars = r.text.replace(/\s+/g, '').length;
  const expectedSec = Math.ceil((chars / 120) * 60);
  assert.equal(r.estSeconds, expectedSec);
  assert.equal(r.withinTarget, false);
  assert.equal(r.overTargetSeconds, expectedSec - 60);
  assert.equal(r.longestField.id, 'when');
  assert.ok(r.suggestions.some((s) => s.kind === 'trim_focus'));

  const boundaryExact = brief({
    when: '甲'.repeat(94),
    speechRate: 200,
    targetSeconds: 30
  });
  // '什么时候开始：' is 7 chars + 94 chars = 101 -> ceil(101/200*60)=31 > 30
  assert.equal(boundaryExact.charCount, 101);
  assert.equal(boundaryExact.estSeconds, 31);
  assert.equal(boundaryExact.withinTarget, false);

  const boundaryPass = brief({
    when: '甲'.repeat(93),
    speechRate: 200,
    targetSeconds: 30
  });
  // 7 + 93 = 100 -> ceil(100/200*60)=30 <= 30
  assert.equal(boundaryPass.charCount, 100);
  assert.equal(boundaryPass.estSeconds, 30);
  assert.equal(boundaryPass.withinTarget, true);
});

test('非法输入（非对象、超长字段、越界语速、小数语速、越界目标）全部显式报错', () => {
  assert.throws(() => brief('bad'), /必须是对象/);
  assert.throws(() => brief([]), /必须是对象/);
  assert.throws(() => brief({ title: '标'.repeat(MAX_TITLE_LEN + 1) }), /卡片标题不能超过/);
  assert.throws(() => brief({ what: '字'.repeat(MAX_FIELD_LEN + 1) }), /超过 500 字上限/);
  assert.throws(() => brief({ speechRate: MIN_RATE - 1 }), /需在 120 到 300 之间/);
  assert.throws(() => brief({ speechRate: MAX_RATE + 1 }), /需在 120 到 300 之间/);
  assert.throws(() => brief({ speechRate: 180.5 }), /必须是整数/);
  assert.throws(() => brief({ speechRate: NaN }), /必须是整数/);
  assert.throws(() => brief({ targetSeconds: MIN_TARGET_SEC - 1 }), /需在 30 到 300 之间/);
  assert.throws(() => brief({ targetSeconds: MAX_TARGET_SEC + 1 }), /需在 30 到 300 之间/);
});

test('本地隐私检测仅提示手机号与身份证号，不篡改原文本', () => {
  const rawPhone = '联系 13812345678 昨晚开始';
  const rawId = '证件 11010119900101123X';
  const r = brief({ when: rawPhone, allergy: rawId });
  assert.equal(r.values.when, rawPhone);
  assert.equal(r.values.allergy, rawId);
  assert.equal(r.privacyHints.length, 2);
  assert.equal(r.privacyHints[0].kind, 'phone');
  assert.equal(r.privacyHints[1].kind, 'idcard');
});

test('JSON 备份导入同时兼容整包结果与平铺表单，且拒绝非法结构', () => {
  const res = brief(DEMO_INPUT);
  const norm1 = normalizeImportPayload(res);
  assert.equal(norm1.when, DEMO_INPUT.when);
  assert.equal(norm1.speechRate, 200);
  assert.equal(norm1.targetSeconds, 180);

  const norm2 = normalizeImportPayload({ when: '三天前', speechRate: 240 });
  assert.equal(norm2.when, '三天前');
  assert.equal(norm2.speechRate, 240);
  assert.equal(norm2.where, '');

  assert.throws(() => normalizeImportPayload(null), /顶层必须是对象/);
  assert.throws(() => normalizeImportPayload([]), /顶层必须是对象/);
  assert.throws(() => normalizeImportPayload({ foo: 'bar' }), /缺少已知字段/);
  assert.throws(() => normalizeImportPayload({ when: '正常', speechRate: 999 }), /需在 120 到 300 之间/);
});

test('随机 200 组填充子集独立对拍完整度、分组计数与口述时长', () => {
  let seed = 20261210;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let i = 0; i < 200; i++) {
    const input = {
      speechRate: MIN_RATE + Math.floor(rand() * (MAX_RATE - MIN_RATE + 1)),
      targetSeconds: MIN_TARGET_SEC + Math.floor(rand() * (MAX_TARGET_SEC - MIN_TARGET_SEC + 1))
    };
    let filled = 0;
    const lines = [];
    for (const s of sections) {
      if (rand() > 0.45) {
        const len = 1 + Math.floor(rand() * 45);
        const val = '痛'.repeat(len);
        input[s.id] = val;
        filled++;
        lines.push(`${s.label}：${val}`);
      } else {
        input[s.id] = rand() > 0.5 ? '   ' : '';
      }
    }
    const r = brief(input);
    const refText = lines.join('\n');
    const refChars = refText.replace(/\s+/g, '').length;
    const refSec = refChars === 0 ? 0 : Math.ceil((refChars / input.speechRate) * 60);
    assert.equal(r.presentCount, filled);
    assert.equal(r.score, Math.round((filled / 8) * 100));
    assert.equal(r.charCount, refChars);
    assert.equal(r.estSeconds, refSec);
    assert.equal(r.groupSummary.reduce((a, g) => a + g.done, 0), filled);
    assert.equal(r.groupSummary.reduce((a, g) => a + g.total, 0), 8);
  }
});

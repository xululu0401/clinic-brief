'use strict';

const MAX_FIELD_LEN = 500;
const MAX_TITLE_LEN = 60;
const MIN_RATE = 120;
const MAX_RATE = 300;
const DEFAULT_RATE = 200;
const MIN_TARGET_SEC = 30;
const MAX_TARGET_SEC = 300;
const DEFAULT_TARGET_SEC = 180;

const CORE_IDS = ['when', 'where', 'what', 'ask'];

const sections = [
  {
    id: 'when',
    group: 'step1',
    groupTitle: '第一步：时间与部位',
    core: true,
    label: '什么时候开始',
    shortLabel: '起病时间',
    hint: '例如：昨晚开始、持续 3 天、断断续续两周',
    question: '这个情况大概是从哪一天、哪个时段开始的？是一直有还是阵发？',
    quickNote: '记不清具体几点，大概从最近两天开始'
  },
  {
    id: 'where',
    group: 'step1',
    groupTitle: '第一步：时间与部位',
    core: true,
    label: '哪里不舒服',
    shortLabel: '具体部位',
    hint: '写清部位、左右侧、局部还是大片范围',
    question: '具体是左侧还是右侧？集中在一点还是连着一片？',
    quickNote: '说不清准确边界，感觉偏局部'
  },
  {
    id: 'what',
    group: 'step1',
    groupTitle: '第一步：时间与部位',
    core: true,
    label: '具体感觉',
    shortLabel: '表现描述',
    hint: '疼/胀/痒/麻/发紧/发热等，直接用自己的话写',
    question: '这种不舒服具体是什么感觉？有没有同时伴随别的不适？',
    quickNote: '说不出医学名称，就是反复发紧不舒服'
  },
  {
    id: 'change',
    group: 'step2',
    groupTitle: '第二步：变化与影响',
    core: false,
    label: '变化规律',
    shortLabel: '加重或缓解',
    hint: '什么时候更明显，做什么动作/冷热/休息会减轻',
    question: '这几天是越来越重、没变化还是时轻时重？什么情况会诱发或缓解？',
    quickNote: '目前没摸清规律，暂未观察到明显缓解方式'
  },
  {
    id: 'impact',
    group: 'step2',
    groupTitle: '第二步：变化与影响',
    core: false,
    label: '影响了什么',
    shortLabel: '日常影响',
    hint: '睡眠、进食、走路、说话、上班或学习受到哪些影响',
    question: '目前对吃饭、睡觉或日常活动有多大影响？',
    quickNote: '暂未明显影响进食与睡眠'
  },
  {
    id: 'meds',
    group: 'step3',
    groupTitle: '第三步：已做与诉求',
    core: false,
    label: '已做与已用',
    shortLabel: '用药与检查',
    hint: '吃过/涂过什么药（名称与时间）、做过什么检查或化验',
    question: '来之前自己用过什么药、做过什么检查？用完有没有变化？',
    quickNote: '本次就诊前未自行用药，也未做过相关检查'
  },
  {
    id: 'allergy',
    group: 'step3',
    groupTitle: '第三步：已做与诉求',
    core: false,
    label: '过敏与既往',
    shortLabel: '过敏与背景',
    hint: '已知药物/食物过敏、基础病、近期手术、孕哺状态等',
    question: '有没有药物过敏史、长期服用的药或其他既往病史？',
    quickNote: '目前不知道有药物过敏，无已知慢性基础病'
  },
  {
    id: 'ask',
    group: 'step3',
    groupTitle: '第三步：已做与诉求',
    core: true,
    label: '这次想解决什么',
    shortLabel: '就诊诉求',
    hint: '想请医生重点排查什么、是否需要检查、日常如何观察',
    question: '今天看诊最想先弄清楚哪一两个问题？',
    quickNote: '想请医生判断是否需要进一步检查，以及后续观察要点'
  }
];

const DEMO_INPUT = {
  title: '就诊前叙述卡（虚构示例）',
  speechRate: DEFAULT_RATE,
  targetSeconds: DEFAULT_TARGET_SEC,
  when: '昨晚睡前开始，今天上午仍有',
  where: '右侧喉咙偏上，吞口水时位置较固定',
  what: '吞咽时短暂刺痛，讲话多了略干，未自行测体温',
  change: '喝温水后缓解十几分钟，早起和晚上感觉更明显',
  impact: '昨晚睡得偏浅，今早吃干硬食物变慢',
  meds: '今天早上喝过温水，未自行服药，未做血常规或咽拭子',
  allergy: '目前不知道有药物过敏；无已知慢性病，未长期服药',
  ask: '想请医生现场看一下局部情况，并了解是否需要检查及回家观察要点'
};

function clean(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
}

function parseIntInRange(raw, name, min, max, fallback) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    throw new Error(`${name} 必须是整数`);
  }
  if (num < min || num > max) {
    throw new Error(`${name} 需在 ${min} 到 ${max} 之间`);
  }
  return num;
}

function detectPrivacyHints(values, title) {
  const hints = [];
  const phoneRe = /(?:^|\D)(1[3-9]\d{9})(?!\d)/;
  const idCardRe = /(?:^|\D)([1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx])(?![\dXx])/;
  const check = (fieldId, label, text) => {
    if (!text) return;
    if (phoneRe.test(text)) {
      hints.push({ fieldId, label, kind: 'phone', message: `「${label}」里包含疑似 11 位手机号，导出或带进诊室前建议删去。` });
    }
    if (idCardRe.test(text)) {
      hints.push({ fieldId, label, kind: 'idcard', message: `「${label}」里包含疑似 18 位身份证号，建议不要填在叙述卡里。` });
    }
  };
  check('title', '卡片标题', title);
  for (const s of sections) {
    check(s.id, s.label, values[s.id]);
  }
  return hints;
}

function validateInput(input) {
  if (input !== undefined && input !== null && (typeof input !== 'object' || Array.isArray(input))) {
    throw new Error('输入数据必须是对象');
  }
  const src = input || {};
  const title = clean(src.title);
  if (title.length > MAX_TITLE_LEN) {
    throw new Error(`卡片标题不能超过 ${MAX_TITLE_LEN} 字`);
  }
  const speechRate = parseIntInRange(src.speechRate, '口述语速（字/分钟）', MIN_RATE, MAX_RATE, DEFAULT_RATE);
  const targetSeconds = parseIntInRange(src.targetSeconds, '目标时长（秒）', MIN_TARGET_SEC, MAX_TARGET_SEC, DEFAULT_TARGET_SEC);

  const values = {};
  for (const s of sections) {
    const val = clean(src[s.id]);
    if (val.length > MAX_FIELD_LEN) {
      throw new Error(`「${s.label}」超过 ${MAX_FIELD_LEN} 字上限（当前 ${val.length} 字），请精简后再整理`);
    }
    values[s.id] = val;
  }
  return { title, speechRate, targetSeconds, values };
}

function brief(input) {
  const { title, speechRate, targetSeconds, values } = validateInput(input);
  const presentSections = sections.filter((s) => values[s.id].length > 0);
  const missingSections = sections.filter((s) => values[s.id].length === 0);

  const present = presentSections.map((s) => s.id);
  const missing = missingSections.map((s) => s.id);
  const score = Math.round((present.length / sections.length) * 100);

  const corePresent = CORE_IDS.filter((id) => values[id].length > 0);
  const coreMissing = CORE_IDS.filter((id) => values[id].length === 0);
  const coreReady = coreMissing.length === 0;

  const followSections = missingSections.slice(0, 3);
  const follow = followSections.map((s) => s.label);
  const followQuestions = followSections.map((s) => ({
    id: s.id,
    label: s.label,
    question: s.question,
    quickNote: s.quickNote
  }));

  const text = presentSections.map((s) => `${s.label}：${values[s.id]}`).join('\n');
  const charCount = text.replace(/\s+/g, '').length;
  const estSeconds = charCount === 0 ? 0 : Math.ceil((charCount / speechRate) * 60);
  const overTargetSeconds = Math.max(0, estSeconds - targetSeconds);
  const withinTarget = estSeconds <= targetSeconds;

  const coreLines = CORE_IDS
    .filter((id) => values[id].length > 0)
    .map((id) => {
      const sec = sections.find((s) => s.id === id);
      return `${sec.shortLabel}：${values[id]}`;
    });
  const openingText = coreLines.join('；');
  const openingChars = openingText.replace(/\s+/g, '').length;
  const openingSeconds = openingChars === 0 ? 0 : Math.ceil((openingChars / speechRate) * 60);

  let longestField = null;
  for (const s of presentSections) {
    const len = values[s.id].replace(/\s+/g, '').length;
    if (!longestField || len > longestField.chars) {
      longestField = { id: s.id, label: s.label, chars: len };
    }
  }

  const groupSummary = ['step1', 'step2', 'step3'].map((gid) => {
    const list = sections.filter((s) => s.group === gid);
    const done = list.filter((s) => values[s.id].length > 0).length;
    return {
      group: gid,
      title: list[0].groupTitle,
      done,
      total: list.length
    };
  });

  const privacyHints = detectPrivacyHints(values, title);

  const suggestions = [];
  if (present.length === 0) {
    suggestions.push({
      kind: 'focus',
      fieldId: 'when',
      label: '先从「什么时候开始」写第一句',
      detail: '哪怕只写一两句起病时间和部位，也能快速生成能带进诊室的提纲。'
    });
  } else {
    for (const s of followSections) {
      suggestions.push({
        kind: 'quick_fill',
        fieldId: s.id,
        quickNote: s.quickNote,
        label: `补上「${s.label}」或标记为“暂无/不确定”`,
        detail: s.question
      });
    }
    if (!withinTarget && longestField) {
      suggestions.push({
        kind: 'trim_focus',
        fieldId: longestField.id,
        label: `预计口述 ${estSeconds} 秒，超出目标 ${overTargetSeconds} 秒`,
        detail: `最长项是「${longestField.label}」（${longestField.chars} 字），点此跳转精简，或把目标时长放宽到 ${Math.min(MAX_TARGET_SEC, Math.max(targetSeconds, estSeconds))} 秒。`,
        suggestedTarget: Math.min(MAX_TARGET_SEC, Math.max(targetSeconds, estSeconds))
      });
    }
  }

  let verdictTitle = '';
  let verdictTone = 'ready';
  if (present.length === 0) {
    verdictTitle = '还没填内容，先写清「何时开始、哪里不舒服、具体感觉」';
    verdictTone = 'empty';
  } else if (!coreReady) {
    const names = coreMissing.map((id) => sections.find((s) => s.id === id).label).join('、');
    verdictTitle = `已填 ${present.length}/8 项，还差核心项：${names}`;
    verdictTone = 'warn';
  } else if (!withinTarget) {
    verdictTitle = `核心 4 项齐备，但全文约 ${estSeconds} 秒，建议先念核心开场（约 ${openingSeconds} 秒）`;
    verdictTone = 'warn';
  } else if (missing.length > 0) {
    verdictTitle = `核心 4 项已齐（约 ${estSeconds} 秒），再补 ${missing.length} 项背景会更省来回追问`;
    verdictTone = 'ok';
  } else {
    verdictTitle = `8 项信息已齐备，预计 ${estSeconds} 秒说完（开场核心约 ${openingSeconds} 秒）`;
    verdictTone = 'ready';
  }

  return {
    title: title || '就诊前叙述卡',
    speechRate,
    targetSeconds,
    values,
    present,
    missing,
    presentCount: present.length,
    totalCount: sections.length,
    score,
    corePresent,
    coreMissing,
    coreReady,
    follow,
    followQuestions,
    text,
    charCount,
    estSeconds,
    overTargetSeconds,
    withinTarget,
    openingText,
    openingChars,
    openingSeconds,
    longestField,
    groupSummary,
    privacyHints,
    suggestions,
    verdictTitle,
    verdictTone,
    complete: missing.length === 0
  };
}

function normalizeImportPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('JSON 备份格式无效：顶层必须是对象');
  }
  const source = raw.values && typeof raw.values === 'object' && !Array.isArray(raw.values)
    ? Object.assign({}, raw.values, {
        title: raw.title,
        speechRate: raw.speechRate,
        targetSeconds: raw.targetSeconds
      })
    : raw;

  const hasKnownKey = ['title', 'speechRate', 'targetSeconds', ...sections.map((s) => s.id)]
    .some((k) => Object.prototype.hasOwnProperty.call(source, k));
  if (!hasKnownKey) {
    throw new Error('JSON 备份缺少已知字段，无法导入');
  }
  const checked = validateInput(source);
  return Object.assign(
    {
      title: checked.title,
      speechRate: checked.speechRate,
      targetSeconds: checked.targetSeconds
    },
    checked.values
  );
}

const AppCore = {
  MAX_FIELD_LEN,
  MAX_TITLE_LEN,
  MIN_RATE,
  MAX_RATE,
  DEFAULT_RATE,
  MIN_TARGET_SEC,
  MAX_TARGET_SEC,
  DEFAULT_TARGET_SEC,
  CORE_IDS,
  sections,
  DEMO_INPUT,
  clean,
  validateInput,
  brief,
  normalizeImportPayload
};

if (typeof window !== 'undefined') {
  window.AppCore = AppCore;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = AppCore;
}

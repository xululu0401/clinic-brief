'use strict';

(function () {
  const Core = window.AppCore;
  const STORAGE_KEY = 'clinic-brief-v2';
  const GROUPS = ['step1', 'step2', 'step3'];
  const $ = (id) => document.getElementById(id);

  let activeGroup = 'step1';
  let showAllSteps = false;
  let lastResult = null;
  let lastError = null;
  let highlightId = null;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  function setStatus(msg, isErr) {
    const el = $('status-msg');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'status-msg' + (isErr ? ' err' : '');
  }

  function readFormState() {
    const data = {
      title: $('inp-title').value,
      speechRate: $('inp-rate').value,
      targetSeconds: $('inp-target').value
    };
    Core.sections.forEach((s) => {
      const ta = document.querySelector(`textarea[data-id="${s.id}"]`);
      data[s.id] = ta ? ta.value : '';
    });
    return data;
  }

  function applyFormState(state) {
    $('inp-title').value = state.title !== undefined ? state.title : '';
    $('inp-rate').value = state.speechRate !== undefined ? state.speechRate : Core.DEFAULT_RATE;
    $('inp-target').value = state.targetSeconds !== undefined ? state.targetSeconds : Core.DEFAULT_TARGET_SEC;
    Core.sections.forEach((s) => {
      const ta = document.querySelector(`textarea[data-id="${s.id}"]`);
      if (ta) ta.value = state[s.id] !== undefined ? state[s.id] : '';
    });
  }

  function buildFieldsDom() {
    $('fields').innerHTML = Core.sections.map((s) => {
      const coreBadge = s.core ? '<span class="badge badge-core">核心项</span>' : '';
      return `<div class="check-item" data-group="${s.group}" data-card="${s.id}">
        <div class="check-head">
          <div class="check-left">
            <span class="badge badge-miss" data-status="${s.id}">待填写</span>
            <span class="check-title">${esc(s.label)}</span>
            ${coreBadge}
          </div>
          <button type="button" class="ghost mini" data-quick="${s.id}">填入「暂无/记不清」</button>
        </div>
        <p class="check-hint">${esc(s.hint)}</p>
        <textarea data-id="${s.id}" aria-label="${esc(s.label)}"></textarea>
        <div class="check-foot">
          <span class="char-tip" data-count="${s.id}">0 / ${Core.MAX_FIELD_LEN} 字</span>
          <button type="button" class="ghost mini" data-clear-one="${s.id}">清空此项</button>
        </div>
      </div>`;
    }).join('');

    Core.sections.forEach((s) => {
      const ta = document.querySelector(`textarea[data-id="${s.id}"]`);
      ta.addEventListener('input', () => {
        highlightId = null;
        recompute();
      });
    });

    $('fields').addEventListener('click', (e) => {
      const qBtn = e.target.closest('[data-quick]');
      if (qBtn) {
        const id = qBtn.dataset.quick;
        const sec = Core.sections.find((x) => x.id === id);
        const ta = document.querySelector(`textarea[data-id="${id}"]`);
        if (sec && ta) {
          ta.value = sec.quickNote;
          highlightId = id;
          recompute();
          setStatus(`已把「${sec.label}」填入占位说明，请按实际情况改写。`, false);
        }
        return;
      }
      const cBtn = e.target.closest('[data-clear-one]');
      if (cBtn) {
        const id = cBtn.dataset.clearOne;
        const ta = document.querySelector(`textarea[data-id="${id}"]`);
        if (ta) {
          ta.value = '';
          recompute();
        }
      }
    });
  }

  function updateVisibility() {
    const cards = document.querySelectorAll('.check-item');
    cards.forEach((card) => {
      const visible = showAllSteps || card.dataset.group === activeGroup;
      card.classList.toggle('hidden', !visible);
      card.classList.toggle('highlight', highlightId === card.dataset.card);
    });
    const idx = GROUPS.indexOf(activeGroup);
    $('btn-prev').disabled = showAllSteps || idx <= 0;
    $('btn-next').disabled = showAllSteps || idx >= GROUPS.length - 1;
    $('btn-toggle-all').textContent = showAllSteps ? '切回分步填写' : '展开全部 8 项';
  }

  function renderTabs(groupSummary) {
    const fallback = GROUPS.map((g, i) => {
      const list = Core.sections.filter((s) => s.group === g);
      return { group: g, title: list[0].groupTitle, done: 0, total: list.length, idx: i };
    });
    const items = groupSummary || fallback;
    $('step-tabs').innerHTML = items.map((g) => {
      const isAct = !showAllSteps && activeGroup === g.group;
      return `<button type="button" role="tab" aria-selected="${isAct}" class="step-tab${isAct ? ' active' : ''}" data-step="${g.group}">
        <span class="step-tab-title">${esc(g.title)}</span>
        <span class="step-tab-meta">已填 ${g.done} / ${g.total} 项</span>
      </button>`;
    }).join('');
  }

  function updateFieldBadges(rawState) {
    Core.sections.forEach((s) => {
      const val = Core.clean(rawState[s.id]);
      const card = document.querySelector(`[data-card="${s.id}"]`);
      const badge = document.querySelector(`[data-status="${s.id}"]`);
      const countEl = document.querySelector(`[data-count="${s.id}"]`);
      if (card) card.classList.toggle('filled', val.length > 0);
      if (badge) {
        badge.textContent = val.length > 0 ? '已填写' : '待填写';
        badge.className = 'badge ' + (val.length > 0 ? 'badge-done' : 'badge-miss');
      }
      if (countEl) {
        countEl.textContent = `${val.length} / ${Core.MAX_FIELD_LEN} 字`;
        countEl.className = 'char-tip' + (val.length > Core.MAX_FIELD_LEN ? ' over' : '');
      }
    });
  }

  function focusField(fieldId) {
    const sec = Core.sections.find((s) => s.id === fieldId);
    if (!sec) return;
    if (!showAllSteps) {
      activeGroup = sec.group;
      updateVisibility();
      renderTabs(lastResult ? lastResult.groupSummary : null);
    }
    highlightId = fieldId;
    updateVisibility();
    const ta = document.querySelector(`textarea[data-id="${fieldId}"]`);
    if (ta) {
      ta.focus();
      ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function setExportButtonsEnabled(enabled) {
    document.querySelectorAll('[data-kind]').forEach((b) => {
      b.disabled = !enabled;
    });
    $('btn-copy').disabled = !enabled;
  }

  function renderError(err) {
    const vc = $('verdict-card');
    vc.className = 'card verdict tone-err';
    $('verdict-out').innerHTML = `<p class="verdict-title">输入存在问题，暂未生成叙述卡</p>
      <div class="alert-box">${esc(err.message)}</div>
      <p class="char-tip">请修正上方标红或越界的输入后，系统会立即重新整理；旧的无效结果已清空，不会用脏数据导出。</p>`;
    $('brief-out').innerHTML = `<p class="char-tip">修正输入错误后，这里会重新显示可带走的诊室口述卡。</p>`;
    $('sugg-out').innerHTML = `<p class="char-tip">当前存在输入校验错误，请先修正后再查看追问建议。</p>`;
    setExportButtonsEnabled(false);
  }

  function renderResult(r) {
    const vc = $('verdict-card');
    vc.className = 'card verdict tone-' + r.verdictTone;

    const privacyHtml = r.privacyHints.length
      ? `<div class="alert-box"><strong>本地隐私提醒（未自动修改你的文字）：</strong><ul>${r.privacyHints.map((h) => `<li>${esc(h.message)}</li>`).join('')}</ul></div>`
      : '';

    $('verdict-out').innerHTML = `
      <p class="verdict-title">${esc(r.verdictTitle)}</p>
      <div class="kpis">
        <div class="kpi">
          <div class="kpi-label">已填栏位</div>
          <div class="kpi-val">${r.presentCount} / ${r.totalCount}</div>
          <div class="kpi-sub">完整度 ${r.score}% · 非医学评分</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">核心 4 项</div>
          <div class="kpi-val">${r.corePresent.length} / 4</div>
          <div class="kpi-sub">${r.coreReady ? '开场要点已齐' : '尚缺 ' + r.coreMissing.length + ' 项'}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">预计口述时长</div>
          <div class="kpi-val">${r.estSeconds} 秒</div>
          <div class="kpi-sub">${r.withinTarget ? '在 ' + r.targetSeconds + ' 秒目标内' : '超出目标 ' + r.overTargetSeconds + ' 秒'}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">开场核心提纲</div>
          <div class="kpi-val">${r.openingSeconds} 秒</div>
          <div class="kpi-sub">${r.charCount} 字 · ${r.speechRate} 字/分</div>
        </div>
      </div>
      <div class="meter"><i style="width:${r.score}%"></i></div>
      ${privacyHtml}
    `;

    $('brief-out').innerHTML = `
      <h3>30–60 秒开口第一段（核心 4 项）</h3>
      <div class="opening-box">${r.openingText ? esc(r.openingText) : '还没有填写核心 4 项（时间、部位、感觉、想解决什么）。'}</div>
      <h3>完整诊室叙述卡（${esc(r.title)}）</h3>
      <div class="brief-box">${r.text ? esc(r.text) : '还没有任何已填内容。请先在上方填写至少一项。'}</div>
    `;

    const suggHtml = r.suggestions.length
      ? `<div class="sugg-list">${r.suggestions.map((sg, idx) => {
          let btns = `<button type="button" class="mini sub" data-act-focus="${esc(sg.fieldId)}">去这一项填写</button>`;
          if (sg.kind === 'quick_fill') {
            btns += `<button type="button" class="mini ghost" data-act-fill="${esc(sg.fieldId)}">先记「暂无/记不清」</button>`;
          } else if (sg.kind === 'trim_focus' && sg.suggestedTarget) {
            btns += `<button type="button" class="mini ghost" data-act-target="${sg.suggestedTarget}">目标改为 ${sg.suggestedTarget} 秒</button>`;
          }
          return `<div class="sugg-item" data-sugg-idx="${idx}">
            <div class="sugg-text">
              <p class="sugg-title">${esc(sg.label)}</p>
              <p class="sugg-desc">${esc(sg.detail)}</p>
            </div>
            <div class="sugg-btns">${btns}</div>
          </div>`;
        }).join('')}</div>`
      : `<p class="char-tip">8 个要点均已填写且在 ${r.targetSeconds} 秒目标内。进诊室前可先轻声念一遍「开口第一段」，并核对是否带齐既往检查报告。</p>`;

    $('sugg-out').innerHTML = suggHtml;
    setExportButtonsEnabled(true);
  }

  function recompute() {
    const state = readFormState();
    updateFieldBadges(state);
    try {
      const res = Core.brief(state);
      lastResult = res;
      lastError = null;
      renderTabs(res.groupSummary);
      updateVisibility();
      renderResult(res);
    } catch (err) {
      lastResult = null;
      lastError = err;
      renderTabs(null);
      updateVisibility();
      renderError(err);
    }
  }

  function wrapLines(ctx, text, maxWidth) {
    const paragraphs = String(text || '').split('\n');
    const out = [];
    for (const para of paragraphs) {
      if (!para) {
        out.push('');
        continue;
      }
      let cur = '';
      for (const ch of Array.from(para)) {
        const next = cur + ch;
        if (ctx.measureText(next).width > maxWidth && cur) {
          out.push(cur);
          cur = ch;
        } else {
          cur = next;
        }
      }
      if (cur) out.push(cur);
    }
    return out;
  }

  function buildPngBlob(payload) {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f4f7f4';
    ctx.fillRect(0, 0, 1080, 1350);

    ctx.fillStyle = '#154b44';
    ctx.fillRect(0, 0, 1080, 196);

    ctx.fillStyle = '#bfe0d8';
    ctx.font = '600 26px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    ctx.fillText('诊室前口述整理卡 · 仅供信息整理，不做医学诊断', 60, 62);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 54px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    ctx.fillText('进诊室先说什么', 60, 128);

    ctx.fillStyle = '#e5f2ee';
    ctx.font = '400 26px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    const subTitle = `${payload.title}  |  已填 ${payload.presentCount}/8 项（${payload.score}%）  |  约 ${payload.estSeconds} 秒`;
    const subLines = wrapLines(ctx, subTitle, 960);
    ctx.fillText(subLines[0] || '', 60, 174);

    // White card body
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(48, 224, 984, 1020);
    ctx.strokeStyle = '#cddbd4';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 224, 984, 1020);

    let y = 278;
    const maxY = 1210;
    ctx.fillStyle = '#1f685e';
    ctx.font = '700 28px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    ctx.fillText('逐项整理内容', 80, y);
    y += 44;

    const entries = Core.sections.filter((s) => payload.values[s.id]);
    if (entries.length === 0) {
      ctx.fillStyle = '#566963';
      ctx.font = '400 28px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
      ctx.fillText('尚未填写任何内容。', 80, y);
    } else {
      let truncated = false;
      for (const s of entries) {
        if (y > maxY - 60) {
          truncated = true;
          break;
        }
        ctx.fillStyle = '#154b44';
        ctx.font = '700 26px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
        ctx.fillText(`■ ${s.label}`, 80, y);
        y += 36;

        ctx.fillStyle = '#1d2b28';
        ctx.font = '400 25px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
        const lines = wrapLines(ctx, payload.values[s.id], 910);
        const allowed = lines.slice(0, 3);
        if (lines.length > 3) {
          allowed[2] = allowed[2].slice(0, Math.max(1, allowed[2].length - 1)) + '…';
        }
        for (const line of allowed) {
          if (y > maxY - 30) {
            truncated = true;
            break;
          }
          ctx.fillText(line, 92, y);
          y += 34;
        }
        y += 14;
      }
      if (truncated) {
        ctx.fillStyle = '#9e4e1c';
        ctx.font = '600 24px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
        ctx.fillText('（内容较长，完整文本请查看导出的 Markdown 或 CSV）', 80, maxY - 6);
      }
    }

    // Footer
    ctx.fillStyle = '#566963';
    ctx.font = '400 22px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    const foot1 = `语速 ${payload.speechRate} 字/分钟 · 目标 ${payload.targetSeconds} 秒 · 共 ${payload.charCount} 字 · 未填项：${payload.follow.length ? payload.follow.join('、') : '无'}`;
    ctx.fillText(wrapLines(ctx, foot1, 984)[0] || '', 48, 1286);
    ctx.fillText('说明：完整度仅表示已填栏位比例，不是病情评分；不替代医生问诊，急症请直接急救。', 48, 1320);

    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('生成 PNG 失败'));
      }, 'image/png');
    });
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleDownload(kind) {
    if (!lastResult) {
      setStatus('请先修正输入错误再导出。', true);
      return;
    }
    const r = lastResult;
    if (kind === 'json') {
      const payload = {
        version: '1.0.0',
        app: '进诊室先说什么',
        title: r.title,
        speechRate: r.speechRate,
        targetSeconds: r.targetSeconds,
        values: r.values,
        summary: {
          presentCount: r.presentCount,
          totalCount: r.totalCount,
          score: r.score,
          charCount: r.charCount,
          estSeconds: r.estSeconds,
          openingSeconds: r.openingSeconds,
          follow: r.follow
        }
      };
      triggerBlobDownload(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }), 'clinic-brief.json');
      setStatus('已导出 JSON 备份。', false);
      return;
    }
    if (kind === 'csv') {
      const bom = '\uFEFF';
      const rows = [
        ['栏位', '是否核心项', '填写状态', '内容'],
        ...Core.sections.map((s) => [
          s.label,
          s.core ? '是' : '否',
          r.values[s.id] ? '已填' : '未填',
          r.values[s.id] || ''
        ])
      ];
      const csv = bom + rows.map((row) => row.map((cell) => '"' + String(cell).replace(/"/g, '""') + '"').join(',')).join('\n');
      triggerBlobDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'clinic-brief.csv');
      setStatus('已导出 CSV 清单。', false);
      return;
    }
    if (kind === 'md') {
      const md = [
        `# ${r.title}`,
        '',
        `- 工具：进诊室先说什么（仅供就诊前口述信息整理，不做医学诊断）`,
        `- 已填栏位：${r.presentCount}/${r.totalCount}（${r.score}%，非医学评分）`,
        `- 预计口述时长：约 ${r.estSeconds} 秒（按 ${r.speechRate} 字/分钟估算，目标 ${r.targetSeconds} 秒）`,
        `- 医生可能先追问：${r.follow.length ? r.follow.join('、') : '8 项均已覆盖'}`,
        '',
        '## 开口第一段（核心 4 项）',
        '',
        r.openingText || '（尚未填写核心项）',
        '',
        '## 完整叙述卡',
        '',
        r.text || '（尚未填写内容）',
        ''
      ].join('\n');
      triggerBlobDownload(new Blob([md], { type: 'text/markdown;charset=utf-8' }), 'clinic-brief.md');
      setStatus('已导出 Markdown 叙述卡。', false);
      return;
    }
    if (kind === 'png') {
      try {
        const blob = await buildPngBlob(r);
        triggerBlobDownload(blob, 'clinic-brief.png');
        setStatus('已导出 1080×1350 PNG 结果卡。', false);
      } catch (e) {
        setStatus(e.message || '导出 PNG 失败', true);
      }
    }
  }

  function bindEvents() {
    $('inp-title').addEventListener('input', recompute);
    $('inp-rate').addEventListener('input', recompute);
    $('inp-target').addEventListener('input', recompute);

    $('step-tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-step]');
      if (!btn) return;
      showAllSteps = false;
      activeGroup = btn.dataset.step;
      highlightId = null;
      renderTabs(lastResult ? lastResult.groupSummary : null);
      updateVisibility();
    });

    $('btn-toggle-all').addEventListener('click', () => {
      showAllSteps = !showAllSteps;
      renderTabs(lastResult ? lastResult.groupSummary : null);
      updateVisibility();
    });

    $('btn-prev').addEventListener('click', () => {
      const idx = GROUPS.indexOf(activeGroup);
      if (idx > 0) {
        activeGroup = GROUPS[idx - 1];
        renderTabs(lastResult ? lastResult.groupSummary : null);
        updateVisibility();
      }
    });

    $('btn-next').addEventListener('click', () => {
      const idx = GROUPS.indexOf(activeGroup);
      if (idx < GROUPS.length - 1) {
        activeGroup = GROUPS[idx + 1];
        renderTabs(lastResult ? lastResult.groupSummary : null);
        updateVisibility();
      }
    });

    $('btn-demo').addEventListener('click', () => {
      applyFormState(Core.DEMO_INPUT);
      highlightId = null;
      recompute();
      setStatus('已载入虚构示例内容。', false);
    });

    $('btn-clear').addEventListener('click', () => {
      applyFormState({
        title: '',
        speechRate: Core.DEFAULT_RATE,
        targetSeconds: Core.DEFAULT_TARGET_SEC
      });
      highlightId = null;
      recompute();
      setStatus('已清空所有栏位，可从第一步重新填写。', false);
    });

    $('btn-save').addEventListener('click', () => {
      if (lastError) {
        setStatus('当前存在输入错误，请先修正后再保存。', true);
        return;
      }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(readFormState()));
        setStatus('已保存到当前浏览器本机存储，刷新或重新打开会自动恢复。', false);
      } catch (e) {
        setStatus('本机存储不可用：' + e.message, true);
      }
    });

    $('btn-restore').addEventListener('click', () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
          setStatus('本机还没有保存过记录。', true);
          return;
        }
        const parsed = Core.normalizeImportPayload(JSON.parse(raw));
        applyFormState(parsed);
        highlightId = null;
        recompute();
        setStatus('已读取本机保存的叙述卡。', false);
      } catch (e) {
        setStatus('读取本机记录失败：' + e.message, true);
      }
    });

    $('sugg-out').addEventListener('click', (e) => {
      const focusBtn = e.target.closest('[data-act-focus]');
      if (focusBtn) {
        focusField(focusBtn.dataset.actFocus);
        return;
      }
      const fillBtn = e.target.closest('[data-act-fill]');
      if (fillBtn) {
        const id = fillBtn.dataset.actFill;
        const sec = Core.sections.find((x) => x.id === id);
        const ta = document.querySelector(`textarea[data-id="${id}"]`);
        if (sec && ta) {
          ta.value = sec.quickNote;
          recompute();
          setStatus(`已将「${sec.label}」补入占位说明并重新整理。`, false);
        }
        return;
      }
      const targetBtn = e.target.closest('[data-act-target]');
      if (targetBtn) {
        $('inp-target').value = targetBtn.dataset.actTarget;
        recompute();
        setStatus(`已将目标口述时长调整为 ${targetBtn.dataset.actTarget} 秒。`, false);
      }
    });

    document.querySelectorAll('[data-kind]').forEach((btn) => {
      btn.addEventListener('click', () => handleDownload(btn.dataset.kind));
    });

    $('btn-copy').addEventListener('click', async () => {
      if (!lastResult || !lastResult.text) {
        setStatus('当前没有可复制的文本。', true);
        return;
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(lastResult.text);
          setStatus('已复制完整叙述卡纯文本。', false);
        } else {
          setStatus('当前环境不支持自动剪贴板，请直接选中卡片文字复制或下载 Markdown。', true);
        }
      } catch (e) {
        setStatus('复制失败，请手动选中卡片文字或下载 Markdown。', true);
      }
    });

    $('btn-import').addEventListener('click', () => {
      $('file-import').value = '';
      $('file-import').click();
    });

    $('file-import').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = Core.normalizeImportPayload(JSON.parse(String(reader.result || '')));
          applyFormState(parsed);
          highlightId = null;
          recompute();
          setStatus(`已导入备份文件「${file.name}」。`, false);
        } catch (err) {
          setStatus('导入失败（已保留你当前内容）：' + err.message, true);
        }
      };
      reader.onerror = () => setStatus('读取文件失败，请重试。', true);
      reader.readAsText(file, 'utf-8');
    });
  }

  function init() {
    buildFieldsDom();
    bindEvents();
    let loaded = false;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = Core.normalizeImportPayload(JSON.parse(saved));
        applyFormState(parsed);
        loaded = true;
      }
    } catch (e) {
      // ignore corrupted localStorage and fall back to demo
    }
    if (!loaded) {
      applyFormState(Core.DEMO_INPUT);
    }
    recompute();
    if (loaded) {
      setStatus('已自动恢复上次保存在本机的内容。', false);
    }
  }

  init();
})();

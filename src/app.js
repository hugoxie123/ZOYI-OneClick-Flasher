/* ==========================================================================
   app.js · ZOYI-OneClick-Flasher Application Controller
   ========================================================================== */

(function (global) {
  'use strict';

  const state = {
    catalog: null,
    env: { channel: 'offline', label: '🟡 离线预览模式（支持完整三步演示；实刷请双击本地启动器或用 Chrome/Edge）', serverInfo: null },
    theme: 'dark',
    search: '',
    category: 'all',
    currentModel: null,
    selectedTrackIdx: 0,
    fileInfo: null,
    demoMode: false,
    drives: [],
    selectedDrivePath: '',
    drivePollTimer: null,
    flashing: false
  };

  const $ = (id) => document.getElementById(id);

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function loadCatalog() {
    if (global.__ZOYI_CATALOG__) {
      return global.__ZOYI_CATALOG__;
    }
    const resp = await fetch('./catalog.json', { cache: 'no-store' });
    if (!resp.ok) throw new Error('无法加载 catalog.json（HTTP ' + resp.status + '）');
    return resp.json();
  }

  function applyTheme(theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    $('themeToggleIcon').textContent = state.theme === 'dark' ? '☀️' : '🌙';
    $('themeToggleLabel').textContent = state.theme === 'dark' ? '亮色' : '暗色';
    try {
      localStorage.setItem('zoyi-flasher-theme', state.theme);
    } catch (_e) {
      // ignore storage errors in restricted contexts
    }
  }

  function initTheme() {
    let saved = 'dark';
    try {
      saved = localStorage.getItem('zoyi-flasher-theme') || 'dark';
    } catch (_e) {
      saved = 'dark';
    }
    applyTheme(saved);
  }

  function renderEnvCapsule() {
    const el = $('envCapsule');
    el.setAttribute('data-channel', state.env.channel);
    $('envCapsuleText').textContent = state.env.label;
  }

  function renderEcoNav() {
    const wrap = $('ecoNavLinks');
    const items = (state.catalog && state.catalog.ecosystem) || [];
    if (!wrap || items.length === 0) return;
    const iconMap = { portal: '⚡', allseries: '🎭', openosc: '📺', zoyilab: '🔬' };
    wrap.innerHTML = items
      .map((item) => {
        const ic = iconMap[item.id] || '↗';
        const isCurrent = Boolean(item.current);
        const cls = isCurrent ? 'eco-pill active' : 'eco-pill';
        const attrs = isCurrent
          ? 'aria-current="page"'
          : 'target="_blank" rel="noopener noreferrer"';
        const suffix = isCurrent ? '' : ' ↗';
        return `<a class="${cls}" href="${escHtml(item.url)}" title="${escHtml(item.desc || '')}" ${attrs}>${ic} ${escHtml(item.short || item.name)}${suffix}</a>`;
      })
      .join('');
  }

  function renderFooterEco() {
    const wrap = $('footerEcoGrid');
    const items = (state.catalog && state.catalog.ecosystem) || [];
    if (!wrap || items.length === 0) return;
    wrap.innerHTML = items
      .map((item) => {
        const attrs = item.current ? '' : 'target="_blank" rel="noopener noreferrer"';
        const tag = item.current ? '当前站点' : '直达 ↗';
        return `
          <a class="footer-eco-card ${item.current ? 'current' : ''}" href="${escHtml(item.url)}" ${attrs}>
            <div class="footer-eco-head">
              <strong>${escHtml(item.name)}</strong>
              <span class="footer-eco-tag">${tag}</span>
            </div>
            <p>${escHtml(item.desc || '')}</p>
          </a>
        `;
      })
      .join('');
  }

  function renderDrawerLinks() {
    const wrap = $('drawerLinks');
    const sources = (state.catalog && state.catalog.sources) || {};
    wrap.innerHTML = Object.keys(sources)
      .map((k) => {
        const s = sources[k];
        return `<a href="${escHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escHtml(s.label)} ↗</a>`;
      })
      .join('');
  }

  function renderCategories() {
    const cats = (state.catalog && state.catalog.categories) || [];
    const wrap = $('categoryPills');
    wrap.innerHTML = cats
      .map((c) => {
        const active = c.id === state.category;
        return `<button type="button" class="cat-pill" role="tab" data-cat="${escHtml(c.id)}" aria-selected="${active ? 'true' : 'false'}">${escHtml(c.label)}</button>`;
      })
      .join('');
  }

  function matchesModel(m) {
    // Category filter
    if (state.category === 'ready' && !m.hasFirmware) return false;
    if (state.category === 'upcoming' && m.hasFirmware) return false;
    if (!['all', 'ready', 'upcoming'].includes(state.category) && m.category !== state.category) return false;

    // Search query
    const q = state.search.trim().toLowerCase();
    if (!q) return true;
    const normQ = q.replace(/[\s_-]+/g, '');
    const haystack = [
      m.id,
      m.name,
      m.subtitle,
      m.categoryLabel,
      ...(m.aliases || [])
    ].join(' ').toLowerCase();
    const normHay = haystack.replace(/[\s_-]+/g, '');
    return haystack.includes(q) || normHay.includes(normQ);
  }

  function renderHomeGrid() {
    const models = (state.catalog && state.catalog.models) || [];
    const filtered = models.filter(matchesModel);
    const grid = $('modelGrid');

    $('metricTotal').textContent = String(models.length);
    $('metricReady').textContent = String(models.filter((m) => m.hasFirmware).length);
    $('gridCountText').textContent = `已显示 ${filtered.length} / ${models.length} 款众仪彩屏仪表`;
    $('searchClearBtn').hidden = !state.search;

    if (filtered.length === 0) {
      grid.innerHTML = '';
      $('emptyState').hidden = false;
      return;
    }

    $('emptyState').hidden = true;
    grid.innerHTML = filtered
      .map((m) => {
        const iconSvg = global.ZoyiPanels.renderCardIcon(m.panelType);
        const volText = m.boot.verified
          ? (m.boot.volumeLabel + (m.boot.targetDir ? '\\' + m.boot.targetDir + '\\' : '\\'))
          : '通道待核实 · 预留槽';
        const cardLinks = Array.isArray(m.links) ? m.links.slice(0, 2) : [];
        const linksHtml = cardLinks.length
          ? `<div class="card-links">${cardLinks
              .map(
                (lk) =>
                  `<a class="card-ext-link" href="${escHtml(lk.url)}" target="_blank" rel="noopener noreferrer" title="${escHtml(lk.label)}">${escHtml(lk.short || lk.label)} ↗</a>`
              )
              .join('')}</div>`
          : '';
        return `
          <article class="model-card" data-model-id="${escHtml(m.id)}" tabindex="0" role="button" aria-label="打开 ${escHtml(m.name)} 一键刷机工作台">
            <div>
              <div class="card-top">
                <div class="card-art">${iconSvg}</div>
                <div class="card-head-info">
                  <div class="card-badges">
                    <span class="badge ${escHtml(m.cardBadgeTone || 'slate')}">${escHtml(m.cardBadge)}</span>
                    <span class="badge slate">${escHtml(m.categoryLabel)}</span>
                  </div>
                  <h2 class="card-model-name">${escHtml(m.name)}</h2>
                </div>
              </div>
              <p class="card-subtitle">${escHtml(m.subtitle)}</p>
              ${linksHtml}
            </div>
            <div class="card-bottom">
              <span class="card-vol" title="${escHtml(volText)}">盘符：${escHtml(volText)}</span>
              <span class="card-cta">进入一键刷机 →</span>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function openHome() {
    stopDrivePolling();
    state.currentModel = null;
    state.fileInfo = null;
    state.flashing = false;
    $('workbenchView').hidden = true;
    $('homeView').hidden = false;
    if (global.location.hash) {
      try {
        history.replaceState(null, '', '#');
      } catch (_e) {
        // ignore
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openModel(modelId) {
    const models = (state.catalog && state.catalog.models) || [];
    const model = models.find((m) => m.id === modelId);
    if (!model) return;

    state.currentModel = model;
    state.selectedTrackIdx = 0;
    state.fileInfo = null;
    state.flashing = false;
    state.demoMode = false;
    $('demoModeToggle').checked = false;
    $('firmwareFileInput').value = '';

    $('homeView').hidden = true;
    $('workbenchView').hidden = false;
    $('flashConsole').hidden = true;
    $('outcomeCard').hidden = true;

    renderWorkbenchHeader(model);
    renderWorkbenchEcoLinks(model);
    renderStep1(model);
    renderStep2(model);
    renderStep3(model);

    if (state.env.channel === 'local') {
      refreshDrivesNow();
      startDrivePolling();
    } else {
      stopDrivePolling();
    }

    try {
      history.replaceState(null, '', '#model=' + encodeURIComponent(model.id));
    } catch (_e) {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderWorkbenchHeader(model) {
    $('wbModelName').textContent = model.name;
    const badge = $('wbModelBadge');
    badge.textContent = model.cardBadge;
    badge.className = 'badge ' + (model.cardBadgeTone || 'slate');
    $('wbModelCategory').textContent = model.categoryLabel;
    $('wbModelSubtitle').textContent = model.subtitle;

    const manualLink = $('wbManualLink');
    if (model.boot && model.boot.manualUrl) {
      manualLink.href = model.boot.manualUrl;
      manualLink.textContent = '📖 官方手册' + (model.boot.manualPage ? `（第 ${model.boot.manualPage} 页）` : '');
      manualLink.hidden = false;
    } else {
      manualLink.hidden = true;
    }
  }

  function renderWorkbenchEcoLinks(model) {
    const wrap = $('wbEcoLinks');
    if (!wrap) return;
    const links = Array.isArray(model.links) ? model.links : [];
    if (links.length === 0) {
      wrap.innerHTML = `<span class="wb-eco-empty">当前机型暂无关联开源固件仓，欢迎提交资料或扩展方案。</span>`;
      return;
    }
    wrap.innerHTML =
      `<span class="wb-eco-title">关联入口：</span>` +
      links
        .map(
          (lk) =>
            `<a class="wb-eco-link" href="${escHtml(lk.url)}" target="_blank" rel="noopener noreferrer">${escHtml(lk.label)} ↗</a>`
        )
        .join('');
  }

  function renderStep1(model) {
    const boot = model.boot;
    $('svgPanelContainer').innerHTML = global.ZoyiPanels.renderStep1Panel(model);

    const modeChip = $('step1ModeChip');
    if (!boot.verified) {
      modeChip.textContent = '升级按键/通道待核实';
      modeChip.className = 'step-chip';
      $('step1Lead').textContent = '该机型升级按键与 U 盘通道尚未公开核实，已预留全系扩展槽位（不虚构组合键）';
    } else if (boot.mode === 'menu') {
      modeChip.textContent = '开机菜单开启 USB';
      modeChip.className = 'step-chip ready';
      $('step1Lead').textContent = '按照面板发光位置进入菜单开启 USB 存储模式，再用数据线连接电脑';
    } else {
      modeChip.textContent = '物理组合键引导';
      modeChip.className = 'step-chip ready';
      $('step1Lead').textContent = '请先将仪表彻底关机，按下方发光键位顺序操作进入 U 盘模式';
    }

    const keyRow = $('keycapsRow');
    if (!boot.verified || !boot.keyCaps || boot.keyCaps.length === 0) {
      keyRow.innerHTML = `<div class="keycap-unverified">⚠️ 升级按键/通道待核实 · 已预留扩展槽位（切勿盲目套用其他型号组合键）</div>`;
    } else {
      keyRow.innerHTML = boot.keyCaps
        .map((k, idx) => {
          const plus = idx < boot.keyCaps.length - 1 ? '<span class="keycap-plus" aria-hidden="true">+</span>' : '';
          return `
            <div class="keycap-pill">
              <span class="keycap-step">${k.step}</span>
              <div>
                <div class="keycap-action">${escHtml(k.action)}</div>
                <div class="keycap-name">${escHtml(k.key)}</div>
              </div>
            </div>${plus}
          `;
        })
        .join('');
    }

    $('screenPreviewText').textContent = boot.screenPreview;
    $('screenPreviewSub').textContent = boot.screenSub || '';
    $('volumeLabelText').textContent = boot.volumeLabel;
    $('targetPathHintText').textContent = boot.targetPathHint;

    const tipBox = $('modelExtraTip');
    tipBox.textContent = boot.extraTip || boot.rescueNote || '';
    tipBox.className = 'model-tip-box' + ((boot.macosWarning || !boot.verified || model.id === 'XR1' || model.id === 'DQ01' || model.id === 'DQ02') ? ' warn' : '');
  }

  function renderStep2(model) {
    const statesMap = (state.catalog && state.catalog.states) || {};
    const tracks = model.tracks || [];
    const grid = $('trackGrid');
    grid.innerHTML = tracks
      .map((t, idx) => {
        const st = statesMap[t.state] || { label: t.state, tone: 'slate' };
        const selected = idx === state.selectedTrackIdx;
        return `
          <button type="button" class="track-card" role="radio" data-track-idx="${idx}" data-track-id="${escHtml(t.id)}" aria-checked="${selected ? 'true' : 'false'}">
            <div class="track-top">
              <span class="track-title">${escHtml(t.title)}</span>
              <span class="badge ${escHtml(st.tone)}">${escHtml(st.label)}</span>
            </div>
            <div class="track-version">${escHtml(t.version)}</div>
            <p class="track-summary">${escHtml(t.summary)}</p>
            <div class="track-delivery">${escHtml(t.delivery)}</div>
          </button>
        `;
      })
      .join('');

    const allowedExts = (model.boot.extensions || ['.bin']).join(' / ');
    const maxLabel = global.ZoyiEngine.formatBytes(model.boot.maxSizeBytes || 16777216);
    $('dropzoneMeta').textContent = `支持扩展名：${allowedExts} · 体积上限 ${maxLabel} · 浏览器本地计算 SHA-256（零上传）`;
    $('firmwareFileInput').setAttribute('accept', (model.boot.extensions || ['.bin']).join(','));

    renderFileInspectState();
  }

  function renderFileInspectState() {
    const model = state.currentModel;
    if (!model) return;
    const track = model.tracks[state.selectedTrackIdx] || model.tracks[0];
    const cloudHint = $('cloudSlotHint');
    const inspectBox = $('fileInspectBox');
    const chip = $('step2ReadyChip');

    if (!state.fileInfo) {
      inspectBox.hidden = true;
      cloudHint.hidden = false;
      if (track && track.downloadUrl) {
        $('cloudSlotHintText').textContent = '已配置云端直连地址，也可选择本地固件覆盖刷入。';
      } else {
        $('cloudSlotHintText').textContent = `当前版本（${track ? track.title : model.name}）预留云端直连槽位（downloadUrl 待发布）：请先导入本地固件文件，或点击下方「🎬 体验一键自动刷机演示」体验完整流程。`;
      }
      chip.textContent = '等待选择固件';
      chip.className = 'step-chip';
      return;
    }

    cloudHint.hidden = true;
    inspectBox.hidden = false;
    const info = state.fileInfo;
    inspectBox.className = 'file-inspect' + (info.ok ? '' : ' blocked');
    $('inspectStatusBadge').textContent = info.ok ? '✅ 本地校验通过 · 可安全写入' : '⛔ 校验未通过 · 已拦截刷写';
    $('inspectOrigName').textContent = info.origName;
    $('inspectFileSize').textContent = info.sizeLabel;
    $('inspectTargetPath').textContent = info.targetDisplayPath;
    $('inspectSha256').textContent = info.sha256;

    const alerts = [];
    for (const err of info.errors) {
      alerts.push(`<div class="alert-line error">${escHtml(err)}</div>`);
    }
    for (const w of info.warnings) {
      alerts.push(`<div class="alert-line warn">${escHtml(w)}</div>`);
    }
    if (info.ok && alerts.length === 0) {
      alerts.push('<div class="alert-line ok">扩展名、文件体积与基础防呆检查全部通过，目标路径已自动规范化。</div>');
    }
    $('inspectAlerts').innerHTML = alerts.join('');

    if (info.ok) {
      chip.textContent = '固件校验通过';
      chip.className = 'step-chip ready';
    } else {
      chip.textContent = '防呆已拦截';
      chip.className = 'step-chip error';
    }
  }

  function renderStep3(model) {
    const channel = state.env.channel;
    const ind = $('driveIndicator');
    const selectorRow = $('driveSelectorRow');
    const localOpts = $('localOptionsRow');
    const refreshBtn = $('refreshDrivesBtn');
    const fallbackBox = $('browserFallbackBox');
    const dlBtn = $('downloadRenamedBtn');
    const flashBtn = $('primaryFlashBtn');
    const flashLabel = $('primaryFlashLabel');

    const fileBlocked = Boolean(state.fileInfo && !state.fileInfo.ok);
    const hasValidFile = Boolean(state.fileInfo && state.fileInfo.ok);
    const localSourceBar = $('localEngineSourceBar');
    if (localSourceBar) {
      localSourceBar.hidden = channel === 'local';
    }

    if (state.demoMode) {
      ind.setAttribute('data-state', 'demo');
      $('driveStatusTitle').textContent = '演示模式已开启（无需连接物理仪表）';
      $('driveStatusSub').textContent = '将模拟识别虚拟盘 ' + (model.boot.volumeLabel || 'DISK') + ' 并跑完完整进度条，绝不写入任何真实磁盘';
      selectorRow.hidden = true;
      localOpts.hidden = true;
      refreshBtn.hidden = true;
      fallbackBox.hidden = true;
      dlBtn.hidden = true;
      flashLabel.textContent = '🎬 启动一键自动刷机演示';
      flashBtn.disabled = state.flashing || fileBlocked;
      return;
    }

    if (channel === 'local') {
      refreshBtn.hidden = false;
      localOpts.hidden = false;
      fallbackBox.hidden = true;
      dlBtn.hidden = true;

      if (state.drives.length > 0) {
        ind.setAttribute('data-state', 'ready');
        const activeDrive = state.drives.find((d) => d.path === state.selectedDrivePath) || state.drives[0];
        state.selectedDrivePath = activeDrive.path;
        $('driveStatusTitle').textContent = `已自动识别到仪表盘：${activeDrive.label || activeDrive.name}（${activeDrive.path}）`;
        $('driveStatusSub').textContent = `可用空间 ${activeDrive.free_human || '-'} · 目标路径：${model.boot.targetDir ? (model.boot.targetDir + '/') : '根目录 / '}${state.fileInfo ? state.fileInfo.targetFilename : model.boot.suggestedFilename}`;

        selectorRow.hidden = false;
        const sel = $('driveSelect');
        sel.innerHTML = state.drives
          .map((d) => {
            const tag = d.recommended ? ' [推荐匹配]' : '';
            return `<option value="${escHtml(d.path)}" ${d.path === state.selectedDrivePath ? 'selected' : ''}>${escHtml(d.label || d.name)} · ${escHtml(d.path)} (${escHtml(d.free_human || '')})${tag}</option>`;
          })
          .join('');
        $('driveMetaBadge').textContent = activeDrive.is_mock ? '模拟测试盘 · 安全隔离' : '可移动仪表盘 · 白名单核验';
      } else {
        ind.setAttribute('data-state', 'waiting');
        $('driveStatusTitle').textContent = '等待检测到众仪仪表盘（每 1.5 秒自动扫描）...';
        $('driveStatusSub').textContent = `请按 Step 1 进入 U 盘模式，电脑出现 ${model.boot.volumeLabel} 盘后将自动绿灯点亮`;
        selectorRow.hidden = true;
      }

      flashLabel.textContent = '⚡ 一键自动刷入仪表';
      flashBtn.disabled = state.flashing || fileBlocked || !hasValidFile || state.drives.length === 0;
      return;
    }

    if (channel === 'web') {
      refreshBtn.hidden = true;
      selectorRow.hidden = true;
      localOpts.hidden = true;
      fallbackBox.hidden = true;
      dlBtn.hidden = !hasValidFile;

      ind.setAttribute('data-state', 'web');
      $('driveStatusTitle').textContent = '浏览器极速直写通道就绪（Chrome/Edge）';
      $('driveStatusSub').textContent = model.boot.targetDir
        ? `点击下方按钮将调用安全目录选择器，自动写入 ${model.boot.volumeLabel}\\${model.boot.targetDir}\\ 并核验 SHA-256`
        : `点击下方按钮将调用浏览器直存通道，直接保存至 ${model.boot.volumeLabel}\\ 根目录并核验 SHA-256`;

      flashLabel.textContent = '⚡ 一键自动刷入仪表';
      flashBtn.disabled = state.flashing || fileBlocked || !hasValidFile;
      return;
    }

    // Offline / unsupported browser fallback
    refreshBtn.hidden = true;
    selectorRow.hidden = true;
    localOpts.hidden = true;
    fallbackBox.hidden = false;
    dlBtn.hidden = !hasValidFile;

    ind.setAttribute('data-state', 'waiting');
    $('driveStatusTitle').textContent = '当前浏览器不支持网页直写（已启用规范文件下载 + 演示模式）';
    $('driveStatusSub').textContent = '实刷请改用桌面 Chrome/Edge，或双击本地启动器开启自动识盘引擎';
    flashLabel.textContent = '⚡ 请先启用本地引擎或 Chrome/Edge';
    flashBtn.disabled = true;
  }

  async function refreshDrivesNow() {
    if (state.env.channel !== 'local' || !state.currentModel) return;
    try {
      const data = await global.ZoyiEngine.fetchLocalDrives(state.currentModel.id);
      state.drives = (data && data.drives) || [];
      if (state.drives.length > 0 && !state.drives.some((d) => d.path === state.selectedDrivePath)) {
        const rec = state.drives.find((d) => d.recommended) || state.drives[0];
        state.selectedDrivePath = rec.path;
      }
      renderStep3(state.currentModel);
    } catch (_err) {
      // keep silent during background polling
    }
  }

  function startDrivePolling() {
    stopDrivePolling();
    state.drivePollTimer = setInterval(refreshDrivesNow, 1500);
  }

  function stopDrivePolling() {
    if (state.drivePollTimer) {
      clearInterval(state.drivePollTimer);
      state.drivePollTimer = null;
    }
  }

  async function handleFileSelected(file) {
    if (!file || !state.currentModel) return;
    const track = state.currentModel.tracks[state.selectedTrackIdx] || state.currentModel.tracks[0];
    state.fileInfo = await global.ZoyiEngine.inspectFirmwareFile(file, state.currentModel, track);
    renderFileInspectState();
    renderStep3(state.currentModel);
  }

  function resetConsole(mode) {
    const consoleEl = $('flashConsole');
    consoleEl.hidden = false;
    $('outcomeCard').hidden = true;
    const banner = $('consoleModeBanner');
    banner.setAttribute('data-mode', mode);
    $('consoleModeBadge').textContent = mode === 'demo'
      ? '[演示模拟 · 未写入真实设备]'
      : '[真实磁盘写入 · 正在刷盘并校验 SHA-256]';
    $('consolePercentText').textContent = '0%';
    $('progressFill').style.width = '0%';
    $('progressTrack').setAttribute('aria-valuenow', '0');
    $('consoleStages').innerHTML = '';
  }

  function pushConsoleProgress(evt, mode) {
    const pct = Math.max(0, Math.min(100, evt.percent || 0));
    $('consolePercentText').textContent = pct + '%';
    $('progressFill').style.width = pct + '%';
    $('progressTrack').setAttribute('aria-valuenow', String(pct));

    const stages = $('consoleStages');
    const prevActives = stages.querySelectorAll('.stage-line.active');
    prevActives.forEach((el) => {
      el.classList.remove('active');
      el.classList.add('done');
      const icon = el.querySelector('.stage-ic');
      if (icon) icon.textContent = '✓';
    });

    const line = document.createElement('div');
    line.className = 'stage-line ' + (pct >= 100 ? 'done' : 'active');
    const prefix = mode === 'demo' ? '🎬' : (pct >= 100 ? '✓' : '▸');
    line.innerHTML = `<span class="stage-ic">${prefix}</span><span>${escHtml(evt.text)}</span>`;
    stages.appendChild(line);
  }

  function showOutcomeSuccess(result, model) {
    const card = $('outcomeCard');
    card.hidden = false;
    const isDemo = result.mode === 'demo';
    const isRebooted = result.status === 'flashed_device_rebooted';
    card.setAttribute('data-mode', isDemo ? 'demo' : 'real');

    const banner = $('consoleModeBanner');
    banner.setAttribute('data-mode', isDemo ? 'demo' : 'real');
    if (isDemo) {
      $('consoleModeBadge').textContent = '[演示模拟 · 未写入真实设备]';
      $('outcomeModePill').textContent = '[演示模拟 · 未写入真实设备]';
      $('outcomeIcon').textContent = '🎬';
      $('outcomeTitle').textContent = `${model.name} 一键自动刷机演示完成`;
    } else if (isRebooted) {
      $('consoleModeBadge').textContent = '[真实磁盘写入 · 仪表已自动断盘重启]';
      $('outcomeModePill').textContent = '[真实磁盘写入 · 仪表已自动断盘重启]';
      $('outcomeIcon').textContent = '⚡';
      $('outcomeTitle').textContent = `${model.name} 固件已写入，仪表正在自动升级重启`;
    } else {
      $('consoleModeBadge').textContent = '[真实磁盘写入 · SHA-256 已核验]';
      $('outcomeModePill').textContent = '[真实磁盘写入 · SHA-256 已核验]';
      $('outcomeIcon').textContent = '✅';
      $('outcomeTitle').textContent = `${model.name} 固件一键刷入成功`;
    }

    $('outcomeDesc').textContent = result.message;

    const details = [
      `目标路径：${result.targetPath}`,
      `写入字节：${global.ZoyiEngine.formatBytes(result.bytesWritten)} (${result.bytesWritten} B)`,
      `SHA-256：${result.sha256}`
    ];
    if (result.cleanedFiles && result.cleanedFiles.length > 0) {
      details.push(`已自动清理旧/隐藏文件：${result.cleanedFiles.join(', ')}`);
    }
    if (result.usedSavePickerFallback) {
      details.push('通道说明：已自动绕过浏览器根目录限制，通过直存文件通道完成写入。');
    }
    $('outcomeDetails').innerHTML = details.map((d) => `<div>${escHtml(d)}</div>`).join('');

    $('outcomeNextGuide').textContent = isDemo
      ? '下一步（演示指引）：真实刷机时，此时安全弹出并拔掉 USB 线，按电源键开机即可看到新固件界面。'
      : (model.boot.rebootAfterWrite
        ? '下一步：等待仪表屏幕进度到达 100% 并自动关机/重启（约 17–19 秒），随后拔掉 USB 线正常开机验证。'
        : '下一步：在电脑中安全弹出磁盘，拔掉 USB 数据线并按电源键重启仪表即可完成升级。');
  }

  function showOutcomeError(errMsg) {
    const card = $('outcomeCard');
    card.hidden = false;
    card.setAttribute('data-mode', 'error');
    $('consoleModeBanner').setAttribute('data-mode', 'error');
    $('consoleModeBadge').textContent = '[写入未完成 · 已安全中止]';
    $('outcomeModePill').textContent = '[已拦截或取消 · 仪表未受损]';
    $('outcomeIcon').textContent = '⚠️';
    $('outcomeTitle').textContent = '本次刷写未完成';
    $('outcomeDesc').textContent = errMsg;
    $('outcomeDetails').textContent = '提示：请确认固件文件与机型匹配、USB 数据线稳定连接，或开启「🎬 演示模式」先行试玩流程。';
    $('outcomeNextGuide').textContent = '';
  }

  async function executeFlash(forceDemo) {
    const model = state.currentModel;
    if (!model || state.flashing) return;

    const runAsDemo = Boolean(forceDemo || state.demoMode);
    if (!runAsDemo && (!state.fileInfo || !state.fileInfo.ok)) {
      return;
    }

    state.flashing = true;
    renderStep3(model);
    resetConsole(runAsDemo ? 'demo' : 'real');

    const track = model.tracks[state.selectedTrackIdx] || model.tracks[0];
    try {
      let result;
      if (runAsDemo) {
        result = await global.ZoyiEngine.runInteractiveDemo(
          { model: model, track: track, fileInfo: state.fileInfo && state.fileInfo.ok ? state.fileInfo : null },
          (evt) => pushConsoleProgress(evt, 'demo')
        );
      } else if (state.env.channel === 'local') {
        result = await global.ZoyiEngine.flashViaLocalServer(
          {
            model: model,
            fileInfo: state.fileInfo,
            drivePath: state.selectedDrivePath,
            cleanOld: $('optCleanOld').checked,
            cleanMacDot: $('optCleanMacDot').checked
          },
          (evt) => pushConsoleProgress(evt, 'real')
        );
      } else {
        result = await global.ZoyiEngine.flashViaBrowserApi(
          { model: model, fileInfo: state.fileInfo },
          (evt) => pushConsoleProgress(evt, 'real')
        );
      }
      showOutcomeSuccess(result, model);
    } catch (err) {
      showOutcomeError((err && err.message) ? err.message : String(err));
    } finally {
      state.flashing = false;
      renderStep3(model);
    }
  }

  function openRescueDrawer() {
    $('rescueBackdrop').hidden = false;
    $('rescueDrawer').hidden = false;
    $('closeRescueBtn').focus();
  }

  function closeRescueDrawer() {
    $('rescueBackdrop').hidden = true;
    $('rescueDrawer').hidden = true;
  }

  function initSubmitModelOptions() {
    const sel = $('subModelSelect');
    if (!sel) return;
    const models = (state.catalog && state.catalog.models) || [];
    const opts = models.map((m) => `<option value="${escHtml(m.id)}">${escHtml(m.name)}（${escHtml(m.categoryLabel)}）</option>`);
    opts.push('<option value="NEW">其他 / 接入新众仪机型</option>');
    sel.innerHTML = opts.join('');
  }

  function updateSubmissionDraft() {
    const selVal = $('subModelSelect').value;
    const isNew = selVal === 'NEW';
    $('subCustomModelWrap').hidden = !isNew;

    const models = (state.catalog && state.catalog.models) || [];
    const modelObj = models.find((m) => m.id === selVal);
    const modelLabel = isNew
      ? ($('subCustomModelInput').value.trim() || '新机型（待填写型号）')
      : (modelObj ? modelObj.name : selVal);

    const subType = $('subTypeSelect').value;
    const license = $('subLicenseSelect').value;
    const verify = $('subVerifySelect').value;
    const repoUrl = $('subRepoUrl').value.trim();
    const highlights = $('subHighlights').value.trim();
    const confirmed = $('subNoOemConfirm').checked;

    const mdLines = [
      `### 目标机型 / Target Model`,
      `- ${modelLabel}`,
      ``,
      `### 投稿类型 / Submission Type`,
      `- ${subType}`,
      ``,
      `### 开源协议与合规确认 / License & Compliance`,
      `- 协议：${license}`,
      `- [${confirmed ? 'x' : ' '}] 我确认本投稿不包含任何原厂闭源二进制载荷（.ZTK/.ZRTO/.OSC/.bin）或设备转储`,
      ``,
      `### 验证状态 / Verification Status`,
      `- ${verify}`,
      ``,
      `### 开源仓库或 Release 链接`,
      `- ${repoUrl || '（待补充）'}`,
      ``,
      `### 亮点说明与注意事项`,
      highlights || '- （请补充功能亮点、测试项数、盘名或安全提醒）'
    ];
    const body = mdLines.join('\n');
    $('subMarkdownPreview').value = body;

    const issueTitle = `[${subType}] ${modelLabel}`;
    const label = subType === '实机验机反馈' ? 'hardware-verification' : 'firmware-submission';
    const issueUrl =
      'https://github.com/hugoxie123/ZOYI-OneClick-Flasher/issues/new' +
      `?title=${encodeURIComponent(issueTitle)}` +
      `&labels=${encodeURIComponent(label)}` +
      `&body=${encodeURIComponent(body)}`;
    $('subIssueLink').href = issueUrl;
  }

  function openSubmitDrawer(presetModelId) {
    if (presetModelId) {
      const sel = $('subModelSelect');
      if (Array.from(sel.options).some((o) => o.value === presetModelId)) {
        sel.value = presetModelId;
      }
    }
    updateSubmissionDraft();
    $('submitBackdrop').hidden = false;
    $('submitDrawer').hidden = false;
    $('closeSubmitBtn').focus();
  }

  function closeSubmitDrawer() {
    $('submitBackdrop').hidden = true;
    $('submitDrawer').hidden = true;
  }

  async function copySubmissionTemplate() {
    const text = $('subMarkdownPreview').value;
    let ok = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (_e) {
      ok = false;
    }
    if (!ok) {
      const ta = $('subMarkdownPreview');
      ta.select();
      try {
        ok = document.execCommand('copy');
      } catch (_e) {
        ok = false;
      }
    }
    const toast = $('subCopyToast');
    toast.textContent = ok ? '已复制模板！' : '请手动全选复制';
    toast.hidden = false;
    setTimeout(() => { toast.hidden = true; }, 2200);
  }

  function bindEvents() {
    $('brandHomeBtn').addEventListener('click', openHome);
    $('backToHallBtn').addEventListener('click', openHome);

    $('themeToggleBtn').addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    $('rescueDrawerBtn').addEventListener('click', openRescueDrawer);
    $('closeRescueBtn').addEventListener('click', closeRescueDrawer);
    $('rescueBackdrop').addEventListener('click', closeRescueDrawer);

    $('submitModalBtn').addEventListener('click', () => openSubmitDrawer(state.currentModel ? state.currentModel.id : ''));
    $('homeSubmitBtn').addEventListener('click', () => openSubmitDrawer(''));
    $('wbSubmitBtn').addEventListener('click', () => openSubmitDrawer(state.currentModel ? state.currentModel.id : ''));
    $('closeSubmitBtn').addEventListener('click', closeSubmitDrawer);
    $('submitBackdrop').addEventListener('click', closeSubmitDrawer);
    $('subCopyBtn').addEventListener('click', copySubmissionTemplate);

    ['subModelSelect', 'subTypeSelect', 'subLicenseSelect', 'subVerifySelect', 'subNoOemConfirm'].forEach((id) => {
      $(id).addEventListener('change', updateSubmissionDraft);
    });
    ['subCustomModelInput', 'subRepoUrl', 'subHighlights'].forEach((id) => {
      $(id).addEventListener('input', updateSubmissionDraft);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!$('rescueDrawer').hidden) closeRescueDrawer();
        if (!$('submitDrawer').hidden) closeSubmitDrawer();
      }
    });

    $('searchInput').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderHomeGrid();
    });

    $('searchClearBtn').addEventListener('click', () => {
      state.search = '';
      $('searchInput').value = '';
      renderHomeGrid();
      $('searchInput').focus();
    });

    $('resetFilterBtn').addEventListener('click', () => {
      state.search = '';
      state.category = 'all';
      $('searchInput').value = '';
      renderCategories();
      renderHomeGrid();
    });

    $('categoryPills').addEventListener('click', (e) => {
      const btn = e.target.closest('.cat-pill');
      if (!btn) return;
      state.category = btn.getAttribute('data-cat') || 'all';
      renderCategories();
      renderHomeGrid();
    });

    $('modelGrid').addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      const card = e.target.closest('.model-card');
      if (!card) return;
      openModel(card.getAttribute('data-model-id'));
    });

    $('modelGrid').addEventListener('keydown', (e) => {
      if (e.target.closest('a')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        const card = e.target.closest('.model-card');
        if (!card) return;
        e.preventDefault();
        openModel(card.getAttribute('data-model-id'));
      }
    });

    $('trackGrid').addEventListener('click', (e) => {
      const card = e.target.closest('.track-card');
      if (!card || !state.currentModel) return;
      state.selectedTrackIdx = parseInt(card.getAttribute('data-track-idx'), 10) || 0;
      renderStep2(state.currentModel);
      if (state.fileInfo) {
        // Recompute normalized target filename when switching track
        const fakeFile = new File([state.fileInfo.bytes], state.fileInfo.origName);
        handleFileSelected(fakeFile);
      }
    });

    const dz = $('fileDropzone');
    const fileInput = $('firmwareFileInput');
    $('pickFileBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput.click();
    });
    dz.addEventListener('click', () => fileInput.click());
    dz.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });
    dz.addEventListener('dragover', (e) => {
      e.preventDefault();
      dz.classList.add('dragover');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleFileSelected(f);
    });
    fileInput.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) handleFileSelected(f);
    });

    $('clearFileBtn').addEventListener('click', () => {
      state.fileInfo = null;
      $('firmwareFileInput').value = '';
      renderFileInspectState();
      if (state.currentModel) renderStep3(state.currentModel);
    });

    $('demoModeToggle').addEventListener('change', (e) => {
      state.demoMode = e.target.checked;
      if (state.currentModel) renderStep3(state.currentModel);
    });

    $('driveSelect').addEventListener('change', (e) => {
      state.selectedDrivePath = e.target.value;
      if (state.currentModel) renderStep3(state.currentModel);
    });

    $('refreshDrivesBtn').addEventListener('click', refreshDrivesNow);

    $('primaryFlashBtn').addEventListener('click', () => executeFlash(false));

    $('startDemoBtn').addEventListener('click', () => {
      state.demoMode = true;
      $('demoModeToggle').checked = true;
      if (state.currentModel) renderStep3(state.currentModel);
      executeFlash(true);
    });

    $('topDemoTriggerBtn').addEventListener('click', () => {
      state.demoMode = true;
      $('demoModeToggle').checked = true;
      if (state.currentModel) renderStep3(state.currentModel);
      $('step3Card').scrollIntoView({ behavior: 'smooth', block: 'start' });
      executeFlash(true);
    });

    $('downloadRenamedBtn').addEventListener('click', () => {
      if (state.fileInfo && state.fileInfo.ok) {
        global.ZoyiEngine.triggerRenamedDownload(state.fileInfo);
      }
    });
  }

  async function init() {
    initTheme();
    bindEvents();

    state.catalog = await loadCatalog();
    renderEcoNav();
    renderFooterEco();
    renderDrawerLinks();
    initSubmitModelOptions();
    updateSubmissionDraft();
    renderCategories();
    renderHomeGrid();

    state.env = await global.ZoyiEngine.detectEnvironment();
    renderEnvCapsule();

    const hash = global.location.hash || '';
    const m = hash.match(/model=([A-Za-z0-9_-]+)/);
    if (m && m[1]) {
      openModel(decodeURIComponent(m[1]));
    }
  }

  // Expose tiny read-only debug hook for automated tests
  global.__ZOYI_APP__ = {
    getState: () => state,
    refreshEnv: async () => {
      state.env = await global.ZoyiEngine.detectEnvironment();
      renderEnvCapsule();
      if (state.currentModel) renderStep3(state.currentModel);
      return state.env;
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);

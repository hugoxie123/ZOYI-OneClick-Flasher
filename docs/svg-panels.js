/* ==========================================================================
   svg-panels.js · High-Contrast Industrial Instrument SVG Renderer
   Covers 6+ form factors:
   1. scope2 (ZT-706S / ZT-703S)
   2. scope1 (ZT-702S / ZT-701 / ZT-700)
   3. thermal (ZT-R02 / ZT-R01)
   4. tester / lcr (ZT-XT1 / ZT-DQ01 / ZT-DQ02 / ZT-XC1 / ZT-XR1)
   5. tweezer (ZT-MD1 / ZT-MD2)
   6. iron & supply (ZT-N1 Pro / ZT-N2 / ZT-DY365)
   ========================================================================== */

(function (global) {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function stepBadge(step) {
    const map = { 1: '①', 2: '②', 3: '③' };
    return map[step] || String(step);
  }

  function highlightRing(cx, cy, r, step, labelText) {
    const num = stepBadge(step);
    return `
      <g class="svg-highlight-node" data-step="${step}" data-key="${esc(labelText)}">
        <circle class="svg-pulse-ring" cx="${cx}" cy="${cy}" r="${r + 8}" fill="none" stroke="#ff6b2b" stroke-width="2.5"/>
        <circle cx="${cx}" cy="${cy}" r="${r + 3}" fill="rgba(255,107,43,0.22)" stroke="#ff6b2b" stroke-width="2.2"/>
        <g transform="translate(${cx + r - 2}, ${cy - r - 4})">
          <circle cx="0" cy="0" r="10.5" fill="#ff6b2b" stroke="#080c12" stroke-width="1.8"/>
          <text x="0" y="3.8" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800" font-family="sans-serif">${num}</text>
        </g>
      </g>
    `;
  }

  function renderCardIcon(panelType) {
    const common = 'width="54" height="54" viewBox="0 0 64 64" fill="none" aria-hidden="true"';
    switch (panelType) {
      case 'scope2':
        return `<svg ${common}>
          <rect x="14" y="4" width="10" height="7" rx="2" fill="#475569"/>
          <rect x="40" y="4" width="10" height="7" rx="2" fill="#475569"/>
          <rect x="8" y="10" width="48" height="48" rx="9" fill="#162032" stroke="#38bdf8" stroke-width="2"/>
          <rect x="14" y="16" width="36" height="22" rx="4" fill="#07131f" stroke="#00e5ff" stroke-width="1.5"/>
          <path d="M17 29 L22 29 L25 21 L29 33 L34 22 L38 29 L47 29" stroke="#00e5ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M17 24 Q24 19 31 24 T47 24" stroke="#ff6b2b" stroke-width="1.6" stroke-linecap="round"/>
          <rect x="15" y="42" width="7" height="4" rx="1.5" fill="#ff6b2b"/>
          <rect x="25" y="42" width="7" height="4" rx="1.5" fill="#334155"/>
          <rect x="35" y="42" width="7" height="4" rx="1.5" fill="#334155"/>
          <circle cx="46" cy="50" r="3.5" fill="#ff6b2b"/>
          <circle cx="20" cy="51" r="2.6" fill="#64748b"/>
          <circle cx="29" cy="51" r="2.6" fill="#64748b"/>
        </svg>`;
      case 'scope1':
        return `<svg ${common}>
          <rect x="27" y="4" width="10" height="7" rx="2" fill="#475569"/>
          <rect x="11" y="10" width="42" height="49" rx="8" fill="#162032" stroke="#38bdf8" stroke-width="2"/>
          <rect x="16" y="16" width="32" height="20" rx="3.5" fill="#07131f" stroke="#00e5ff" stroke-width="1.5"/>
          <path d="M19 28 L25 20 L30 31 L36 22 L45 26" stroke="#00e5ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <rect x="17" y="40" width="8" height="4" rx="1.5" fill="#ff6b2b"/>
          <rect x="28" y="40" width="8" height="4" rx="1.5" fill="#334155"/>
          <rect x="39" y="40" width="8" height="4" rx="1.5" fill="#334155"/>
          <circle cx="20" cy="52" r="3" fill="#dc2626"/>
          <circle cx="32" cy="52" r="3" fill="#1e293b" stroke="#94a3b8" stroke-width="1.2"/>
          <circle cx="44" cy="52" r="3" fill="#dc2626"/>
        </svg>`;
      case 'thermal':
        return `<svg ${common}>
          <rect x="22" y="3" width="20" height="10" rx="4" fill="#1e293b" stroke="#ff6b2b" stroke-width="1.6"/>
          <circle cx="32" cy="8" r="3" fill="#ff6b2b"/>
          <rect x="12" y="12" width="40" height="47" rx="8" fill="#162032" stroke="#fb923c" stroke-width="2"/>
          <rect x="17" y="17" width="30" height="21" rx="3.5" fill="#1e0b2e" stroke="#ff6b2b" stroke-width="1.5"/>
          <circle cx="32" cy="27" r="7" fill="url(#thGradIcon)" opacity="0.95"/>
          <defs>
            <radialGradient id="thGradIcon">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="55%" stop-color="#f97316"/>
              <stop offset="100%" stop-color="#7c2d12"/>
            </radialGradient>
          </defs>
          <rect x="18" y="42" width="11" height="5" rx="2" fill="#ff6b2b"/>
          <rect x="35" y="42" width="11" height="5" rx="2" fill="#334155"/>
          <circle cx="22" cy="53" r="2.8" fill="#ef4444"/>
          <circle cx="32" cy="53" r="2.8" fill="#334155"/>
          <circle cx="42" cy="53" r="2.8" fill="#ef4444"/>
        </svg>`;
      case 'tester':
      case 'lcr':
        return `<svg ${common}>
          <rect x="11" y="7" width="42" height="50" rx="8" fill="#162032" stroke="#10b981" stroke-width="2"/>
          <rect x="16" y="13" width="32" height="19" rx="3.5" fill="#061b17" stroke="#00e5ff" stroke-width="1.5"/>
          <text x="32" y="25" text-anchor="middle" fill="#00e5ff" font-size="8.5" font-weight="800" font-family="monospace">${panelType === 'tester' ? 'XT1' : 'LCR'}</text>
          <rect x="17" y="36" width="9" height="4.5" rx="1.5" fill="#ff6b2b"/>
          <rect x="28" y="36" width="9" height="4.5" rx="1.5" fill="#334155"/>
          <rect x="39" y="36" width="8" height="4.5" rx="1.5" fill="#334155"/>
          <rect x="18" y="45" width="28" height="7" rx="2.5" fill="#0f172a" stroke="#10b981" stroke-width="1.2"/>
          <circle cx="24" cy="48.5" r="1.6" fill="#10b981"/>
          <circle cx="32" cy="48.5" r="1.6" fill="#f59e0b"/>
          <circle cx="40" cy="48.5" r="1.6" fill="#ef4444"/>
        </svg>`;
      case 'tweezer':
        return `<svg ${common}>
          <path d="M12 50 L27 25 L34 25 L21 53 Z" fill="#f59e0b"/>
          <path d="M52 50 L37 25 L30 25 L43 53 Z" fill="#f59e0b"/>
          <rect x="21" y="7" width="22" height="28" rx="6" fill="#162032" stroke="#00e5ff" stroke-width="2"/>
          <rect x="25" y="12" width="14" height="11" rx="2" fill="#07131f" stroke="#00e5ff" stroke-width="1.3"/>
          <circle cx="28" cy="29" r="2.6" fill="#ff6b2b"/>
          <circle cx="36" cy="29" r="2.6" fill="#38bdf8"/>
        </svg>`;
      case 'iron':
        return `<svg ${common}>
          <path d="M8 50 L20 38 L25 43 L13 55 L6 56 Z" fill="#94a3b8"/>
          <path d="M21 37 L44 14 Q49 9 54 14 Q59 19 54 24 L31 47 Z" fill="#162032" stroke="#ff6b2b" stroke-width="2"/>
          <rect x="33" y="21" width="12" height="6" rx="2" transform="rotate(-45 39 24)" fill="#07131f" stroke="#00e5ff" stroke-width="1.4"/>
          <circle cx="31" cy="36" r="3.2" fill="#ff6b2b"/>
        </svg>`;
      case 'supply':
      default:
        return `<svg ${common}>
          <rect x="6" y="12" width="52" height="40" rx="8" fill="#162032" stroke="#f59e0b" stroke-width="2"/>
          <rect x="12" y="18" width="26" height="18" rx="3" fill="#07131f" stroke="#00e5ff" stroke-width="1.5"/>
          <text x="25" y="29" text-anchor="middle" fill="#00e5ff" font-size="8" font-weight="800" font-family="monospace">12.0V</text>
          <circle cx="48" cy="27" r="6" fill="#1e293b" stroke="#f59e0b" stroke-width="1.8"/>
          <circle cx="17" cy="44" r="3.2" fill="#ef4444"/>
          <circle cx="28" cy="44" r="3.2" fill="#1e293b" stroke="#94a3b8" stroke-width="1.2"/>
          <circle cx="48" cy="44" r="3" fill="#10b981"/>
        </svg>`;
    }
  }

  function findSlotStep(model, slotName) {
    const caps = (model.boot && model.boot.keyCaps) || [];
    const hit = caps.find((k) => k.slot === slotName);
    return hit ? hit : null;
  }

  function renderStep1Panel(model) {
    const pType = model.panelType;
    const boot = model.boot || {};
    const verified = boot.verified !== false;
    const screenMain = esc(boot.screenPreview || 'USB-Boot');
    const volText = esc(boot.volumeLabel || 'DISK');
    const highlightCount = verified ? (boot.keyCaps || []).length : 0;

    if (pType === 'scope2') {
      const sF1 = findSlotStep(model, 'f1');
      const sPwr = findSlotStep(model, 'power');
      const sUsb = findSlotStep(model, 'usb');
      return `<svg viewBox="0 0 340 270" role="img" aria-label="${esc(model.name)} 双通道示波万用表面板引导图" data-panel-type="scope2" data-model="${esc(model.id)}" data-highlight-count="${highlightCount}">
        <!-- Dual BNC Top Ports -->
        <rect x="74" y="8" width="38" height="20" rx="5" fill="#2b384c" stroke="#64748b" stroke-width="1.8"/>
        <text x="93" y="21" text-anchor="middle" fill="#cbd5e1" font-size="9" font-family="monospace">CH1</text>
        <rect x="194" y="8" width="38" height="20" rx="5" fill="#2b384c" stroke="#64748b" stroke-width="1.8"/>
        <text x="213" y="21" text-anchor="middle" fill="#cbd5e1" font-size="9" font-family="monospace">CH2</text>

        <!-- Chassis -->
        <rect x="26" y="26" width="256" height="226" rx="20" fill="#131c2b" stroke="#364a66" stroke-width="2.5"/>
        <rect x="34" y="34" width="240" height="210" rx="14" fill="#0d1420" stroke="#223147" stroke-width="1.2"/>

        <!-- Brand Plate -->
        <text x="48" y="52" fill="#94a3b8" font-size="11" font-weight="800" font-family="monospace">ZOYI ${esc(model.id)}</text>
        <text x="260" y="52" text-anchor="end" fill="#00e5ff" font-size="10" font-family="monospace">2CH SCOPE</text>

        <!-- Color LCD Screen -->
        <rect x="46" y="60" width="216" height="90" rx="8" fill="#04101a" stroke="#00e5ff" stroke-width="2"/>
        <path d="M56 122 L82 122 L92 98 L106 132 L122 104 L136 122 L252 122" stroke="rgba(0,229,255,0.22)" stroke-width="1.8" fill="none"/>
        <rect x="64" y="72" width="180" height="28" rx="5" fill="rgba(0,229,255,0.14)" stroke="rgba(0,229,255,0.5)" stroke-width="1"/>
        <text x="154" y="90" text-anchor="middle" fill="#00e5ff" font-size="13" font-weight="800" font-family="monospace">${screenMain}</text>
        <text x="154" y="138" text-anchor="middle" fill="#94a3b8" font-size="10.5" font-family="monospace">VOL: ${volText}</text>

        <!-- F1 - F4 Softkeys -->
        <g>
          <rect x="50" y="164" width="44" height="26" rx="6" fill="${sF1 ? '#ff6b2b' : '#1e2b3e'}" stroke="${sF1 ? '#ffd0b8' : '#3a4f6e'}" stroke-width="1.6"/>
          <text x="72" y="181" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="800" font-family="monospace">F1</text>

          <rect x="104" y="164" width="44" height="26" rx="6" fill="#1e2b3e" stroke="#3a4f6e" stroke-width="1.3"/>
          <text x="126" y="181" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="monospace">F2</text>

          <rect x="158" y="164" width="44" height="26" rx="6" fill="#1e2b3e" stroke="#3a4f6e" stroke-width="1.3"/>
          <text x="180" y="181" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="monospace">F3</text>

          <rect x="212" y="164" width="44" height="26" rx="6" fill="#1e2b3e" stroke="#3a4f6e" stroke-width="1.3"/>
          <text x="234" y="181" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="monospace">F4</text>
        </g>

        <!-- Bottom Controls: D-Pad + Power Key -->
        <circle cx="106" cy="216" r="20" fill="#182334" stroke="#334865" stroke-width="1.5"/>
        <circle cx="106" cy="216" r="7" fill="#0d1420" stroke="#4b6282"/>
        <rect x="210" y="202" width="46" height="28" rx="8" fill="${sPwr ? '#ff6b2b' : '#253348'}" stroke="${sPwr ? '#ffd0b8' : '#475569'}" stroke-width="1.6"/>
        <text x="233" y="220" text-anchor="middle" fill="#ffffff" font-size="11.5" font-weight="800" font-family="sans-serif">电源</text>

        <!-- Right-side USB-C Port -->
        <rect x="282" y="106" width="18" height="34" rx="4" fill="#1e293b" stroke="${sUsb ? '#00e5ff' : '#475569'}" stroke-width="2"/>
        <text x="308" y="160" text-anchor="middle" fill="#00e5ff" font-size="10.5" font-weight="800" font-family="monospace">USB-C</text>

        ${sF1 ? highlightRing(72, 177, 17, sF1.step, sF1.key) : ''}
        ${sPwr ? highlightRing(233, 216, 17, sPwr.step, sPwr.key) : ''}
        ${sUsb ? highlightRing(291, 123, 14, sUsb.step, sUsb.key) : ''}
      </svg>`;
    }

    if (pType === 'scope1') {
      const sF1 = findSlotStep(model, 'f1');
      const sPwr = findSlotStep(model, 'power');
      const sMenu = findSlotStep(model, 'menu');
      const sOk = findSlotStep(model, 'ok');
      const sUsb = findSlotStep(model, 'usb');
      return `<svg viewBox="0 0 340 270" role="img" aria-label="${esc(model.name)} 单通道示波万用表面板引导图" data-panel-type="scope1" data-model="${esc(model.id)}" data-highlight-count="${highlightCount}" data-unverified="${verified ? 'false' : 'true'}">
        <!-- Single Top BNC -->
        <rect x="136" y="6" width="36" height="20" rx="5" fill="#2b384c" stroke="#64748b" stroke-width="1.8"/>
        <text x="154" y="19" text-anchor="middle" fill="#cbd5e1" font-size="9" font-family="monospace">BNC</text>

        <!-- Vertical Handheld Body -->
        <rect x="66" y="24" width="176" height="236" rx="18" fill="#131c2b" stroke="${verified ? '#364a66' : '#f59e0b'}" stroke-width="2.4"/>
        <text x="82" y="46" fill="#94a3b8" font-size="11" font-weight="800" font-family="monospace">ZOYI ${esc(model.id)}</text>

        <!-- Screen -->
        <rect x="80" y="54" width="148" height="76" rx="7" fill="#04101a" stroke="${verified ? '#00e5ff' : '#f59e0b'}" stroke-width="1.8"/>
        <text x="154" y="88" text-anchor="middle" fill="${verified ? '#00e5ff' : '#f59e0b'}" font-size="11.5" font-weight="800" font-family="monospace">${screenMain}</text>
        <text x="154" y="112" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="monospace">${verified ? 'VOL: ' + volText : '已预留扩展槽位'}</text>

        <!-- Row 1 Keys -->
        <rect x="82" y="142" width="42" height="24" rx="5" fill="${sF1 ? '#ff6b2b' : '#1e2b3e'}" stroke="${sF1 ? '#ffd0b8' : '#3a4f6e'}" stroke-width="1.4"/>
        <text x="103" y="158" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800" font-family="monospace">F1</text>

        <rect x="133" y="142" width="42" height="24" rx="5" fill="${sMenu ? '#ff6b2b' : '#1e2b3e'}" stroke="${sMenu ? '#ffd0b8' : '#3a4f6e'}" stroke-width="1.4"/>
        <text x="154" y="158" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="700" font-family="sans-serif">菜单</text>

        <rect x="184" y="142" width="42" height="24" rx="5" fill="${sOk ? '#ff6b2b' : '#1e2b3e'}" stroke="${sOk ? '#ffd0b8' : '#3a4f6e'}" stroke-width="1.4"/>
        <text x="205" y="158" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="700" font-family="monospace">OK</text>

        <!-- Power + DMM Jacks -->
        <rect x="82" y="176" width="54" height="24" rx="6" fill="${sPwr ? '#ff6b2b' : '#253348'}" stroke="${sPwr ? '#ffd0b8' : '#475569'}" stroke-width="1.4"/>
        <text x="109" y="192" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800" font-family="sans-serif">电源</text>

        <circle cx="102" cy="230" r="11" fill="#1e293b" stroke="#ef4444" stroke-width="2"/>
        <circle cx="154" cy="230" r="11" fill="#0f172a" stroke="#94a3b8" stroke-width="2"/>
        <circle cx="206" cy="230" r="11" fill="#1e293b" stroke="#ef4444" stroke-width="2"/>

        <!-- Side USB-C -->
        <rect x="242" y="96" width="18" height="32" rx="4" fill="#1e293b" stroke="${sUsb ? '#00e5ff' : '#475569'}" stroke-width="2"/>
        <text x="278" y="148" text-anchor="middle" fill="#00e5ff" font-size="10.5" font-weight="800" font-family="monospace">USB-C</text>

        ${sF1 ? highlightRing(103, 154, 15, sF1.step, sF1.key) : ''}
        ${sMenu ? highlightRing(154, 154, 15, sMenu.step, sMenu.key) : ''}
        ${sOk ? highlightRing(205, 154, 15, sOk.step, sOk.key) : ''}
        ${sPwr ? highlightRing(109, 188, 15, sPwr.step, sPwr.key) : ''}
        ${sUsb ? highlightRing(251, 112, 13, sUsb.step, sUsb.key) : ''}
      </svg>`;
    }

    if (pType === 'thermal') {
      const sIr = findSlotStep(model, 'irdmm');
      const sPwr = findSlotStep(model, 'power');
      const sMenu = findSlotStep(model, 'menu');
      const sOk = findSlotStep(model, 'ok');
      const sUsb = findSlotStep(model, 'usb');
      return `<svg viewBox="0 0 340 270" role="img" aria-label="${esc(model.name)} 热成像万用表面板引导图" data-panel-type="thermal" data-model="${esc(model.id)}" data-highlight-count="${highlightCount}">
        <defs>
          <radialGradient id="irGlow">
            <stop offset="0%" stop-color="#fef08a"/>
            <stop offset="45%" stop-color="#ff6b2b"/>
            <stop offset="100%" stop-color="#3b0764"/>
          </radialGradient>
        </defs>
        <!-- IR Camera Top Module -->
        <rect x="114" y="6" width="80" height="24" rx="8" fill="#1e293b" stroke="#ff6b2b" stroke-width="2"/>
        <circle cx="154" cy="18" r="7" fill="#0f172a" stroke="#ff6b2b" stroke-width="1.8"/>
        <circle cx="154" cy="18" r="3" fill="#ff6b2b"/>

        <!-- Handheld Thermal DMM Chassis -->
        <rect x="66" y="28" width="176" height="232" rx="18" fill="#131c2b" stroke="#364a66" stroke-width="2.4"/>
        <text x="82" y="48" fill="#fb923c" font-size="11" font-weight="800" font-family="monospace">ZOYI ${esc(model.id)} IR</text>

        <!-- Thermal Screen -->
        <rect x="80" y="56" width="148" height="78" rx="7" fill="#1a0826" stroke="#ff6b2b" stroke-width="1.8"/>
        <ellipse cx="154" cy="95" rx="46" ry="22" fill="url(#irGlow)" opacity="0.32"/>
        <text x="154" y="88" text-anchor="middle" fill="#00e5ff" font-size="11.5" font-weight="800" font-family="monospace">${screenMain}</text>
        <text x="154" y="112" text-anchor="middle" fill="#fde68a" font-size="10" font-family="monospace">DISK\\firmware\\</text>

        <!-- Controls -->
        <rect x="82" y="146" width="66" height="26" rx="6" fill="${sIr ? '#ff6b2b' : (sMenu ? '#ff6b2b' : '#1e2b3e')}" stroke="${(sIr || sMenu) ? '#ffd0b8' : '#3a4f6e'}" stroke-width="1.5"/>
        <text x="115" y="163" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="800" font-family="monospace">${sIr ? 'IR/DMM' : '系统设置'}</text>

        <rect x="160" y="146" width="66" height="26" rx="6" fill="${sPwr ? '#ff6b2b' : (sOk ? '#ff6b2b' : '#1e2b3e')}" stroke="${(sPwr || sOk) ? '#ffd0b8' : '#3a4f6e'}" stroke-width="1.5"/>
        <text x="193" y="163" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="800" font-family="sans-serif">${sPwr ? '电源键' : '开启 USB'}</text>

        <circle cx="102" cy="226" r="11" fill="#1e293b" stroke="#ef4444" stroke-width="2"/>
        <circle cx="154" cy="226" r="11" fill="#0f172a" stroke="#94a3b8" stroke-width="2"/>
        <circle cx="206" cy="226" r="11" fill="#1e293b" stroke="#ef4444" stroke-width="2"/>

        <!-- Side USB-C -->
        <rect x="242" y="100" width="18" height="32" rx="4" fill="#1e293b" stroke="${sUsb ? '#00e5ff' : '#475569'}" stroke-width="2"/>
        <text x="278" y="152" text-anchor="middle" fill="#00e5ff" font-size="10.5" font-weight="800" font-family="monospace">USB-C</text>

        ${sIr ? highlightRing(115, 159, 16, sIr.step, sIr.key) : ''}
        ${sMenu ? highlightRing(115, 159, 16, sMenu.step, sMenu.key) : ''}
        ${sPwr ? highlightRing(193, 159, 16, sPwr.step, sPwr.key) : ''}
        ${sOk ? highlightRing(193, 159, 16, sOk.step, sOk.key) : ''}
        ${sUsb ? highlightRing(251, 116, 13, sUsb.step, sUsb.key) : ''}
      </svg>`;
    }

    if (pType === 'tester' || pType === 'lcr') {
      const sMain = findSlotStep(model, 'range') || findSlotStep(model, 'xdq') || findSlotStep(model, 'hold');
      const sPwr = findSlotStep(model, 'power');
      const sUsb = findSlotStep(model, 'usb');
      const key1Label = sMain ? sMain.key : 'RANGE';
      return `<svg viewBox="0 0 340 270" role="img" aria-label="${esc(model.name)} 晶体管与电桥面板引导图" data-panel-type="${esc(pType)}" data-model="${esc(model.id)}" data-highlight-count="${highlightCount}">
        <rect x="64" y="18" width="180" height="238" rx="18" fill="#131c2b" stroke="#2d4c49" stroke-width="2.4"/>
        <text x="80" y="40" fill="#10b981" font-size="11" font-weight="800" font-family="monospace">ZOYI ${esc(model.id)}</text>
        <text x="228" y="40" text-anchor="end" fill="#64748b" font-size="9.5" font-family="monospace">${pType === 'tester' ? 'TESTER' : 'LCR'}</text>

        <!-- Color LCD -->
        <rect x="78" y="48" width="152" height="76" rx="7" fill="#041512" stroke="#10b981" stroke-width="1.8"/>
        <text x="154" y="78" text-anchor="middle" fill="#00e5ff" font-size="${screenMain.length > 14 ? '9.8' : '11.5'}" font-weight="800" font-family="monospace">${screenMain}</text>
        <text x="154" y="106" text-anchor="middle" fill="#10b981" font-size="10.5" font-family="monospace">VOL: ${volText}</text>

        <!-- Physical Keypad -->
        <rect x="80" y="138" width="68" height="28" rx="6" fill="${sMain ? '#ff6b2b' : '#1e2b3e'}" stroke="${sMain ? '#ffd0b8' : '#3a4f6e'}" stroke-width="1.6"/>
        <text x="114" y="156" text-anchor="middle" fill="#ffffff" font-size="11.5" font-weight="800" font-family="monospace">${esc(key1Label)}</text>

        <rect x="160" y="138" width="68" height="28" rx="6" fill="${sPwr ? '#ff6b2b' : '#1e2b3e'}" stroke="${sPwr ? '#ffd0b8' : '#3a4f6e'}" stroke-width="1.6"/>
        <text x="194" y="156" text-anchor="middle" fill="#ffffff" font-size="11.5" font-weight="800" font-family="sans-serif">电源键</text>

        <!-- Secondary Keys -->
        <rect x="80" y="175" width="44" height="18" rx="4" fill="#1a2638" stroke="#334865"/>
        <rect x="132" y="175" width="44" height="18" rx="4" fill="#1a2638" stroke="#334865"/>
        <rect x="184" y="175" width="44" height="18" rx="4" fill="#1a2638" stroke="#334865"/>

        <!-- Bottom Component ZIF / Kelvin Ports -->
        <rect x="84" y="206" width="140" height="34" rx="7" fill="#0b111c" stroke="#10b981" stroke-width="1.4"/>
        <text x="154" y="220" text-anchor="middle" fill="#64748b" font-size="9" font-family="monospace">${pType === 'tester' ? '1-2-3 TRANSISTOR SLOT' : 'KELVIN / LCR TERMINALS'}</text>
        <circle cx="108" cy="231" r="4" fill="#10b981"/>
        <circle cx="138" cy="231" r="4" fill="#f59e0b"/>
        <circle cx="170" cy="231" r="4" fill="#ef4444"/>
        <circle cx="200" cy="231" r="4" fill="#38bdf8"/>

        <!-- USB-C -->
        <rect x="244" y="92" width="18" height="32" rx="4" fill="#1e293b" stroke="${sUsb ? '#00e5ff' : '#475569'}" stroke-width="2"/>
        <text x="280" y="144" text-anchor="middle" fill="#00e5ff" font-size="10.5" font-weight="800" font-family="monospace">USB-C</text>

        ${sMain ? highlightRing(114, 152, 16, sMain.step, sMain.key) : ''}
        ${sPwr ? highlightRing(194, 152, 16, sPwr.step, sPwr.key) : ''}
        ${sUsb ? highlightRing(253, 108, 13, sUsb.step, sUsb.key) : ''}
      </svg>`;
    }

    if (pType === 'tweezer') {
      const sLeft = findSlotStep(model, 'left') || findSlotStep(model, 'key4');
      const sPwr = findSlotStep(model, 'power') || findSlotStep(model, 'key1');
      const sUsb = findSlotStep(model, 'usb');
      const k1 = sLeft ? sLeft.key : 'KEY4';
      const k2 = sPwr ? sPwr.key : 'KEY1';
      return `<svg viewBox="0 0 340 270" role="img" aria-label="${esc(model.name)} 镊子电桥面板引导图" data-panel-type="tweezer" data-model="${esc(model.id)}" data-highlight-count="${highlightCount}">
        <!-- Gold Precision Tweezer Tips -->
        <path d="M98 250 L132 162 L148 162 L114 252 Z" fill="#f59e0b" stroke="#fde68a" stroke-width="1"/>
        <path d="M214 250 L180 162 L164 162 L198 252 Z" fill="#f59e0b" stroke="#fde68a" stroke-width="1"/>

        <!-- Tweezer Upper Body -->
        <rect x="98" y="22" width="116" height="148" rx="22" fill="#131c2b" stroke="#00e5ff" stroke-width="2.2"/>
        <text x="156" y="42" text-anchor="middle" fill="#94a3b8" font-size="11" font-weight="800" font-family="monospace">ZOYI ${esc(model.id)}</text>

        <!-- Compact Color Strip Display -->
        <rect x="114" y="50" width="84" height="44" rx="6" fill="#04101a" stroke="#00e5ff" stroke-width="1.6"/>
        <text x="156" y="76" text-anchor="middle" fill="#00e5ff" font-size="11.5" font-weight="800" font-family="monospace">${screenMain}</text>

        <!-- Two Main Keys -->
        <rect x="112" y="106" width="40" height="24" rx="5" fill="${sLeft ? '#ff6b2b' : '#1e2b3e'}" stroke="#ffd0b8" stroke-width="1.4"/>
        <text x="132" y="122" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="800" font-family="monospace">${model.id === 'MD2' ? 'KEY4' : '◀'}</text>

        <rect x="160" y="106" width="40" height="24" rx="5" fill="${sPwr ? '#ff6b2b' : '#1e2b3e'}" stroke="#ffd0b8" stroke-width="1.4"/>
        <text x="180" y="122" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="800" font-family="monospace">${model.id === 'MD2' ? 'KEY1' : '电源'}</text>

        <!-- Side USB-C -->
        <rect x="214" y="64" width="18" height="30" rx="4" fill="#1e293b" stroke="#00e5ff" stroke-width="2"/>
        <text x="252" y="114" text-anchor="middle" fill="#00e5ff" font-size="10.5" font-weight="800" font-family="monospace">USB-C</text>

        ${sLeft ? highlightRing(132, 118, 15, sLeft.step, k1) : ''}
        ${sPwr ? highlightRing(180, 118, 15, sPwr.step, k2) : ''}
        ${sUsb ? highlightRing(223, 79, 13, sUsb.step, sUsb.key) : ''}
      </svg>`;
    }

    if (pType === 'iron') {
      const sCool = findSlotStep(model, 'cool');
      const sOk = findSlotStep(model, 'ok');
      const sUsb = findSlotStep(model, 'usb');
      return `<svg viewBox="0 0 340 270" role="img" aria-label="${esc(model.name)} 智能电烙铁引导图" data-panel-type="iron" data-model="${esc(model.id)}" data-highlight-count="${highlightCount}" data-unverified="${verified ? 'false' : 'true'}">
        <!-- Soldering Tip -->
        <path d="M22 145 L84 128 L84 146 L22 145 Z" fill="#94a3b8" stroke="#cbd5e1" stroke-width="1.2"/>
        <rect x="84" y="122" width="22" height="30" rx="4" fill="#334155"/>

        <!-- CNC Pen Handle -->
        <rect x="104" y="106" width="184" height="62" rx="16" fill="#131c2b" stroke="${verified ? '#ff6b2b' : '#f59e0b'}" stroke-width="2.4"/>
        <text x="196" y="92" text-anchor="middle" fill="#94a3b8" font-size="12" font-weight="800" font-family="monospace">ZOYI ${esc(model.name)}</text>

        <!-- OLED Window -->
        <rect x="118" y="120" width="90" height="34" rx="6" fill="#04101a" stroke="${verified ? '#00e5ff' : '#f59e0b'}" stroke-width="1.6"/>
        <text x="163" y="141" text-anchor="middle" fill="${verified ? '#00e5ff' : '#f59e0b'}" font-size="10.5" font-weight="800" font-family="monospace">${screenMain}</text>

        <!-- OK Button -->
        <circle cx="242" cy="137" r="15" fill="${sOk ? '#ff6b2b' : '#1e2b3e'}" stroke="${sOk ? '#ffd0b8' : '#475569'}" stroke-width="1.8"/>
        <text x="242" y="141" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800" font-family="monospace">OK</text>

        <!-- Tail USB-C -->
        <rect x="288" y="123" width="22" height="28" rx="5" fill="#1e293b" stroke="${sUsb ? '#00e5ff' : '#475569'}" stroke-width="2"/>
        <text x="299" y="170" text-anchor="middle" fill="#00e5ff" font-size="10.5" font-weight="800" font-family="monospace">USB-C</text>

        <!-- Cooling Hint Badge -->
        <text x="64" y="178" text-anchor="middle" fill="#38bdf8" font-size="10.5" font-weight="700" font-family="sans-serif">先断电冷却</text>

        ${sCool ? highlightRing(64, 140, 16, sCool.step, sCool.key) : ''}
        ${sOk ? highlightRing(242, 137, 16, sOk.step, sOk.key) : ''}
        ${sUsb ? highlightRing(299, 137, 14, sUsb.step, sUsb.key) : ''}
      </svg>`;
    }

    // Default / supply (ZT-DY365)
    return `<svg viewBox="0 0 340 270" role="img" aria-label="${esc(model.name)} 可编程电源与万用表面板示意" data-panel-type="supply" data-model="${esc(model.id)}" data-highlight-count="${highlightCount}" data-unverified="${verified ? 'false' : 'true'}">
      <rect x="24" y="34" width="292" height="202" rx="18" fill="#131c2b" stroke="#f59e0b" stroke-width="2.4"/>
      <text x="42" y="58" fill="#f59e0b" font-size="12" font-weight="800" font-family="monospace">ZOYI ${esc(model.name)} · PSU + DMM</text>

      <!-- Dual Display Window -->
      <rect x="40" y="68" width="176" height="96" rx="8" fill="#04101a" stroke="#f59e0b" stroke-width="1.8"/>
      <text x="128" y="106" text-anchor="middle" fill="#f59e0b" font-size="12.5" font-weight="800" font-family="monospace">${screenMain}</text>
      <text x="128" y="132" text-anchor="middle" fill="#94a3b8" font-size="10.5" font-family="sans-serif">操作前务必断开输出负载</text>
      <text x="128" y="150" text-anchor="middle" fill="#64748b" font-size="9.5" font-family="monospace">双板结构 · 已预留扩展槽位</text>

      <!-- Rotary Encoder & Keys -->
      <circle cx="264" cy="108" r="28" fill="#182334" stroke="#475569" stroke-width="2"/>
      <circle cx="264" cy="108" r="10" fill="#0f172a" stroke="#f59e0b" stroke-width="1.5"/>
      <rect x="234" y="150" width="60" height="22" rx="5" fill="#1e293b" stroke="#334865"/>
      <text x="264" y="165" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="monospace">OUT / SET</text>

      <!-- Output Terminals -->
      <circle cx="68" cy="202" r="13" fill="#1e293b" stroke="#ef4444" stroke-width="2.4"/>
      <text x="68" y="206" text-anchor="middle" fill="#ef4444" font-size="11" font-weight="800">+</text>
      <circle cx="114" cy="202" r="13" fill="#0f172a" stroke="#94a3b8" stroke-width="2.4"/>
      <text x="114" y="206" text-anchor="middle" fill="#94a3b8" font-size="11" font-weight="800">-</text>
      <circle cx="176" cy="202" r="13" fill="#1e293b" stroke="#10b981" stroke-width="2.4"/>
      <text x="176" y="206" text-anchor="middle" fill="#10b981" font-size="9" font-weight="800">DMM</text>
    </svg>`;
  }

  global.ZoyiPanels = {
    renderCardIcon: renderCardIcon,
    renderStep1Panel: renderStep1Panel
  };
})(window);

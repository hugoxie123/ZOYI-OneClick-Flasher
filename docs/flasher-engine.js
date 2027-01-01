/* ==========================================================================
   flasher-engine.js · Unified Validation, Channel Detection & Dual-Write Engine
   - Local Web Crypto SHA-256 + Extension/Size/Board-ID Guard (zero upload)
   - Channel A: Local Python Direct Flasher Engine (127.0.0.1 API)
   - Channel B: Browser Direct Write (showDirectoryPicker + showSaveFilePicker fallback)
   - Channel C: Offline Preview / Renamed Download + Interactive Demo Mode
   ========================================================================== */

(function (global) {
  'use strict';

  function toHex(buffer) {
    const bytes = new Uint8Array(buffer);
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
      out += bytes[i].toString(16).padStart(2, '0');
    }
    return out;
  }

  async function computeSha256(arrayBuffer) {
    if (global.crypto && global.crypto.subtle && typeof global.crypto.subtle.digest === 'function') {
      const digest = await global.crypto.subtle.digest('SHA-256', arrayBuffer);
      return toHex(digest);
    }
    // Pure JS SHA-256 fallback for non-secure contexts (e.g. plain file:// in older browsers)
    return sha256Fallback(new Uint8Array(arrayBuffer));
  }

  function sha256Fallback(data) {
    const K = new Uint32Array([
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ]);
    let H = new Uint32Array([
      0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,
      0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19
    ]);
    const bitLen = data.length * 8;
    const padLen = ((data.length + 9 + 63) & ~63);
    const padded = new Uint8Array(padLen);
    padded.set(data);
    padded[data.length] = 0x80;
    const dv = new DataView(padded.buffer);
    dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(padLen - 4, bitLen >>> 0, false);

    const W = new Uint32Array(64);
    for (let offset = 0; offset < padLen; offset += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(offset + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = ((W[i - 15] >>> 7) | (W[i - 15] << 25)) ^ ((W[i - 15] >>> 18) | (W[i - 15] << 14)) ^ (W[i - 15] >>> 3);
        const s1 = ((W[i - 2] >>> 17) | (W[i - 2] << 15)) ^ ((W[i - 2] >>> 19) | (W[i - 2] << 13)) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return Array.from(H).map((x) => x.toString(16).padStart(8, '0')).join('');
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KiB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MiB';
  }

  function containsPattern(bytes, patternBytes) {
    if (!patternBytes.length || bytes.length < patternBytes.length) return false;
    const scanLimit = Math.min(bytes.length, 262144); // scan first 256 KiB header region
    outer: for (let i = 0; i <= scanLimit - patternBytes.length; i++) {
      for (let j = 0; j < patternBytes.length; j++) {
        if (bytes[i + j] !== patternBytes[j]) continue outer;
      }
      return true;
    }
    return false;
  }

  function hexToBytes(hexStr) {
    const clean = hexStr.replace(/^0x/i, '');
    const out = [];
    for (let i = 0; i < clean.length; i += 2) {
      out.push(parseInt(clean.slice(i, i + 2), 16));
    }
    return out;
  }

  function inspectBoardId(bytes, fileName, boardIdRule) {
    if (!boardIdRule) return { ok: true, matched: null, conflict: null };
    const expectedBE = hexToBytes(boardIdRule.expectedHex);
    const expectedLE = expectedBE.slice().reverse();
    const expectedFound = containsPattern(bytes, expectedBE) || containsPattern(bytes, expectedLE);

    const forbiddenList = boardIdRule.forbidden || [];
    for (const bad of forbiddenList) {
      const badBE = hexToBytes(bad.hex);
      const badLE = badBE.slice().reverse();
      const badNameHit = fileName.toUpperCase().includes(bad.ascii.toUpperCase()) && !fileName.toUpperCase().includes(boardIdRule.expectedAscii.toUpperCase());
      const badBinHit = containsPattern(bytes, badBE) || containsPattern(bytes, badLE);
      if ((badBinHit && !expectedFound) || badNameHit) {
        return {
          ok: false,
          matched: false,
          conflict: bad
        };
      }
    }
    return {
      ok: true,
      matched: expectedFound,
      conflict: null
    };
  }

  function resolveTargetFilename(model, track, origName) {
    const extMatch = origName.match(/(\.[A-Za-z0-9]+)$/);
    const origExt = extMatch ? extMatch[1] : '';
    const allowed = (model.boot && model.boot.extensions) || ['.bin'];
    const validExt = allowed.find((e) => e.toLowerCase() === origExt.toLowerCase());
    if (track && track.recommendedFilename && validExt) {
      const recBase = track.recommendedFilename.replace(/\.[A-Za-z0-9]+$/, '');
      return recBase + validExt;
    }
    if (origName && validExt) {
      return origName.replace(/[^A-Za-z0-9._-]/g, '_');
    }
    return (track && track.recommendedFilename) || (model.boot && model.boot.suggestedFilename) || ('ZOYI-' + model.id + '.bin');
  }

  async function inspectFirmwareFile(file, model, track) {
    const boot = model.boot || {};
    const errors = [];
    const warnings = [];
    const origName = file.name || 'firmware.bin';

    if (origName.startsWith('._') || origName.startsWith('.DS_Store')) {
      errors.push('禁止刷入 macOS 伴随隐藏文件（._* / .DS_Store），请选择真正的固件包。');
    }

    const allowedExts = boot.extensions || ['.bin'];
    const extMatch = origName.match(/(\.[A-Za-z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const extOk = allowedExts.some((a) => a.toLowerCase() === ext.toLowerCase());
    if (!extOk) {
      errors.push('文件扩展名不匹配：' + model.name + ' 仅允许 ' + allowedExts.join(' / ') + '，当前为 "' + (ext || '无后缀') + '"。');
    }

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    if (bytes.length === 0) {
      errors.push('固件文件为 0 字节空文件，已拦截刷写。');
    }

    const maxSize = boot.maxSizeBytes || (16 * 1024 * 1024);
    if (bytes.length > maxSize) {
      errors.push('文件体积超出上限：当前 ' + formatBytes(bytes.length) + '，' + model.name + ' 允许上限为 ' + formatBytes(maxSize) + '。');
    }

    const sha256 = await computeSha256(arrayBuffer);

    const boardCheck = inspectBoardId(bytes, origName, boot.boardId);
    if (!boardCheck.ok && boardCheck.conflict) {
      errors.push(
        '⛔ 型号防呆拦截：检测到该固件属于 ' + boardCheck.conflict.model +
        '（Board ID ' + boardCheck.conflict.hex + '），严禁刷入 ' + model.name +
        '（要求 ' + boot.boardId.expectedHex + '），已强制禁止刷写！'
      );
    } else if (boot.boardId && boardCheck.matched) {
      warnings.push('Board ID 核验一致：已匹配 ' + model.name + '（' + boot.boardId.expectedHex + '）。');
    }

    if (boot.macosWarning) {
      warnings.push('提示：' + model.name + ' 对 macOS 隐藏文件敏感，建议用 Windows 或本地直写引擎刷入。');
    }

    const targetFilename = resolveTargetFilename(model, track, origName);
    const targetSubdir = boot.targetDir || '';
    const volPrefix = (boot.volumeLabel || 'DISK') + '\\';
    const targetDisplayPath = targetSubdir
      ? (volPrefix + targetSubdir + '\\' + targetFilename)
      : (volPrefix + targetFilename);

    return {
      ok: errors.length === 0,
      origName: origName,
      size: bytes.length,
      sizeLabel: formatBytes(bytes.length),
      sha256: sha256,
      bytes: bytes,
      buffer: arrayBuffer,
      targetSubdir: targetSubdir,
      targetFilename: targetFilename,
      targetDisplayPath: targetDisplayPath,
      errors: errors,
      warnings: warnings
    };
  }

  function isLocalHostOrigin() {
    if (!global.location) return false;
    const h = global.location.hostname;
    const p = global.location.protocol;
    return (p === 'http:' || p === 'https:') && (h === '127.0.0.1' || h === 'localhost');
  }

  async function detectEnvironment() {
    // 1. Check local Python flasher engine ONLY when served from loopback 127.0.0.1/localhost
    if (isLocalHostOrigin() && typeof global.fetch === 'function') {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1500);
        const resp = await global.fetch('/api/health', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal
        });
        clearTimeout(timer);
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.ok && data.engine === 'zoyi-local-flasher') {
            return {
              channel: 'local',
              label: '🟢 本地直写引擎已连接（支持自动识别仪表盘）',
              serverInfo: data
            };
          }
        }
      } catch (_err) {
        // Not running under server.py, fall through cleanly
      }
    }

    // 2. Check Browser File System Access API (Chrome / Edge in secure context)
    const ua = (global.navigator && global.navigator.userAgent) || '';
    const isMobileUa = /Android|iPhone|iPad|Mobile/i.test(ua);
    const hasWritePicker = (typeof global.showDirectoryPicker === 'function') || (typeof global.showSaveFilePicker === 'function');
    if (global.isSecureContext && hasWritePicker && !isMobileUa && global.location.protocol !== 'file:') {
      return {
        channel: 'web',
        label: '🔵 浏览器极速直写就绪（Chrome/Edge）',
        serverInfo: null
      };
    }

    // 3. Offline Preview / Fallback mode
    return {
      channel: 'offline',
      label: '🟡 离线预览模式（支持完整三步演示；实刷请双击本地启动器或用 Chrome/Edge）',
      serverInfo: null
    };
  }

  async function fetchLocalDrives(modelId) {
    if (!isLocalHostOrigin()) {
      throw new Error('本地直写引擎仅在 localhost / 127.0.0.1 环境下可用');
    }
    const url = '/api/drives?model=' + encodeURIComponent(modelId || '');
    const resp = await global.fetch(url, { method: 'GET', cache: 'no-store' });
    if (!resp.ok) throw new Error('驱动盘列表请求失败：HTTP ' + resp.status);
    return resp.json();
  }

  async function flashViaLocalServer(params, onProgress) {
    if (!isLocalHostOrigin()) {
      throw new Error('本地直写引擎仅在 localhost / 127.0.0.1 环境下可用');
    }
    const { model, fileInfo, drivePath, cleanOld, cleanMacDot } = params;
    onProgress({ percent: 15, stage: 'connecting', text: '正在校验目标仪表盘安全白名单...' });

    const headers = {
      'Content-Type': 'application/octet-stream',
      'X-Model-Id': model.id,
      'X-Drive-Path': encodeURIComponent(drivePath),
      'X-Target-Subdir': encodeURIComponent(fileInfo.targetSubdir || ''),
      'X-Target-Filename': encodeURIComponent(fileInfo.targetFilename),
      'X-Expected-Sha256': fileInfo.sha256,
      'X-Clean-Old': cleanOld ? '1' : '0',
      'X-Clean-Mac-Dot': cleanMacDot ? '1' : '0'
    };

    onProgress({ percent: 45, stage: 'writing', text: '正在通过本地引擎高速写入固件并执行 fsync 刷盘...' });

    const resp = await global.fetch('/api/flash', {
      method: 'POST',
      headers: headers,
      body: fileInfo.bytes
    });

    const payload = await resp.json().catch(() => ({ ok: false, error: '服务端响应非 JSON' }));
    if (!resp.ok || !payload.ok) {
      throw new Error(payload.error || ('本地引擎写入失败（HTTP ' + resp.status + '）'));
    }

    onProgress({ percent: 90, stage: 'verifying', text: '正在核验读回摘要与仪表重启状态...' });
    onProgress({ percent: 100, stage: 'done', text: '本地直写完成' });

    return {
      mode: 'real',
      channel: 'local',
      status: payload.status || 'flashed_verified',
      targetPath: payload.target_path || fileInfo.targetDisplayPath,
      sha256: payload.sha256 || fileInfo.sha256,
      bytesWritten: payload.bytes_written || fileInfo.size,
      cleanedFiles: payload.cleaned_files || [],
      message: payload.message || '固件已写入仪表盘并通过 SHA-256 读回核验。'
    };
  }

  async function writeChunksToWritable(writable, bytes, onChunkProgress) {
    const chunkSize = 64 * 1024;
    let offset = 0;
    const total = bytes.length || 1;
    while (offset < bytes.length) {
      const end = Math.min(offset + chunkSize, bytes.length);
      await writable.write(bytes.subarray(offset, end));
      offset = end;
      const pct = Math.min(82, 22 + Math.round((offset / total) * 60));
      onChunkProgress(pct, offset, bytes.length);
    }
  }

  async function flashViaSaveFilePicker(model, fileInfo, onProgress, reasonNote) {
    if (typeof global.showSaveFilePicker !== 'function') {
      throw new Error('当前浏览器不支持 showSaveFilePicker，请使用桌面 Chrome/Edge 或双击本地启动器。');
    }
    const ext = (fileInfo.targetFilename.match(/(\.[A-Za-z0-9]+)$/) || ['', '.bin'])[1];
    onProgress({
      percent: 14,
      stage: 'picking',
      text: reasonNote || ('请在弹出窗口中选择 ' + (model.boot.volumeLabel || '仪表') + ' 盘根目录并点击「保存」...')
    });

    const fileHandle = await global.showSaveFilePicker({
      id: 'zoyi-save-' + model.id,
      suggestedName: fileInfo.targetFilename,
      types: [
        {
          description: model.name + ' 固件文件',
          accept: { 'application/octet-stream': [ext] }
        }
      ]
    });

    onProgress({ percent: 22, stage: 'writing', text: '正在流式直写固件到 ' + (fileHandle.name || fileInfo.targetFilename) + '...' });

    let rebooted = false;
    try {
      const writable = await fileHandle.createWritable();
      await writeChunksToWritable(writable, fileInfo.bytes, (pct, done, total) => {
        onProgress({
          percent: pct,
          stage: 'writing',
          text: '正在直写字节流：' + formatBytes(done) + ' / ' + formatBytes(total)
        });
      });
      onProgress({ percent: 86, stage: 'flushing', text: '正在刷盘并关闭文件句柄...' });
      await writable.close();
    } catch (err) {
      if (err && (err.name === 'NotFoundError' || err.name === 'InvalidStateError')) {
        rebooted = true;
      } else {
        throw err;
      }
    }

    if (!rebooted && typeof fileHandle.getFile === 'function') {
      onProgress({ percent: 94, stage: 'verifying', text: '正在读回固件核验 SHA-256...' });
      try {
        const readBackFile = await fileHandle.getFile();
        const readBuf = await readBackFile.arrayBuffer();
        const readSha = await computeSha256(readBuf);
        if (readSha !== fileInfo.sha256) {
          throw new Error('写后读回 SHA-256 不一致，请勿拔线并重试！');
        }
      } catch (err) {
        if (err && (err.name === 'NotFoundError' || err.name === 'InvalidStateError')) {
          rebooted = true;
        } else {
          throw err;
        }
      }
    }

    onProgress({ percent: 100, stage: 'done', text: rebooted ? '写入完成，仪表已自动重启断盘' : '写入并核验完成' });
    return {
      mode: 'real',
      channel: 'web-save-picker',
      status: rebooted ? 'flashed_device_rebooted' : 'flashed_verified',
      targetPath: (model.boot.volumeLabel || 'DISK') + '\\' + (fileHandle.name || fileInfo.targetFilename),
      sha256: fileInfo.sha256,
      bytesWritten: fileInfo.size,
      cleanedFiles: [],
      usedSavePickerFallback: Boolean(reasonNote),
      message: rebooted
        ? '固件已刷入磁盘，仪表引导盘已自动断开并开始升级重启（AT32/UF2 正常现象）。'
        : '固件已通过浏览器极速直写写入仪表并完成 SHA-256 读回核验。'
    };
  }

  async function flashViaBrowserApi(params, onProgress) {
    const { model, fileInfo } = params;
    const targetSubdir = fileInfo.targetSubdir || '';

    // Root-directory targets go directly to showSaveFilePicker to avoid Windows Chrome root-drive SecurityError
    if (!targetSubdir && typeof global.showSaveFilePicker === 'function') {
      return flashViaSaveFilePicker(model, fileInfo, onProgress, null);
    }

    if (typeof global.showDirectoryPicker !== 'function') {
      return flashViaSaveFilePicker(model, fileInfo, onProgress, null);
    }

    onProgress({
      percent: 12,
      stage: 'picking',
      text: '请在弹窗中选中 ' + (model.boot.volumeLabel || 'DISK') + ' 仪表盘' + (targetSubdir ? ('（或直接选中 ' + targetSubdir + ' 目录）') : '') + '...'
    });

    let dirHandle;
    try {
      dirHandle = await global.showDirectoryPicker({
        id: 'zoyi-' + model.id,
        mode: 'readwrite'
      });
    } catch (err) {
      // Automatic seamless fallback when Windows Chrome blocks drive root ("contains system files" -> SecurityError)
      if (err && err.name === 'SecurityError' && typeof global.showSaveFilePicker === 'function') {
        return flashViaSaveFilePicker(
          model,
          fileInfo,
          onProgress,
          '检测到系统限制授权盘符根目录，已自动切换为直存文件通道：请在弹出窗口中进入仪表盘点击「保存」...'
        );
      }
      if (err && err.name === 'AbortError') {
        throw new Error('已取消选择目录，未写入任何数据。');
      }
      throw err;
    }

    let targetDirHandle = dirHandle;
    if (targetSubdir && (dirHandle.name || '').toLowerCase() !== targetSubdir.toLowerCase()) {
      onProgress({ percent: 18, stage: 'subdir', text: '正在定位/创建 ' + targetSubdir + '/ 子目录...' });
      targetDirHandle = await dirHandle.getDirectoryHandle(targetSubdir, { create: true });
    }

    const fileHandle = await targetDirHandle.getFileHandle(fileInfo.targetFilename, { create: true });
    onProgress({ percent: 24, stage: 'writing', text: '正在流式写入 ' + fileInfo.targetDisplayPath + '...' });

    let rebooted = false;
    try {
      const writable = await fileHandle.createWritable();
      await writeChunksToWritable(writable, fileInfo.bytes, (pct, done, total) => {
        onProgress({
          percent: pct,
          stage: 'writing',
          text: '正在直写字节流：' + formatBytes(done) + ' / ' + formatBytes(total)
        });
      });
      onProgress({ percent: 86, stage: 'flushing', text: '正在刷盘并同步文件系统...' });
      await writable.close();
    } catch (err) {
      if (err && (err.name === 'NotFoundError' || err.name === 'InvalidStateError')) {
        rebooted = true;
      } else {
        throw err;
      }
    }

    if (!rebooted && typeof fileHandle.getFile === 'function') {
      onProgress({ percent: 94, stage: 'verifying', text: '正在读回固件核验 SHA-256...' });
      try {
        const readBackFile = await fileHandle.getFile();
        const readBuf = await readBackFile.arrayBuffer();
        const readSha = await computeSha256(readBuf);
        if (readSha !== fileInfo.sha256) {
          throw new Error('写后读回 SHA-256 不一致，请重新写入！');
        }
      } catch (err) {
        if (err && (err.name === 'NotFoundError' || err.name === 'InvalidStateError')) {
          rebooted = true;
        } else {
          throw err;
        }
      }
    }

    onProgress({ percent: 100, stage: 'done', text: rebooted ? '写入完成，仪表已自动重启断盘' : '写入并核验完成' });
    return {
      mode: 'real',
      channel: 'web-directory-picker',
      status: rebooted ? 'flashed_device_rebooted' : 'flashed_verified',
      targetPath: (dirHandle.name || model.boot.volumeLabel || 'DISK') + '\\' + (targetSubdir ? targetSubdir + '\\' : '') + fileInfo.targetFilename,
      sha256: fileInfo.sha256,
      bytesWritten: fileInfo.size,
      cleanedFiles: [],
      usedSavePickerFallback: false,
      message: rebooted
        ? '固件已刷入磁盘，仪表引导盘在落盘瞬间自动断开重启（AT32/UF2 正常升级行为）。'
        : '固件已通过浏览器目录直写至目标位置并通过 SHA-256 核验。'
    };
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function runInteractiveDemo(params, onProgress) {
    const { model, track, fileInfo } = params;
    const speed = global.__ZOYI_DEMO_FAST__ ? 18 : 140;
    const demoFilename = fileInfo
      ? fileInfo.targetFilename
      : ((track && track.recommendedFilename) || model.boot.suggestedFilename || ('ZOYI-' + model.id + '.bin'));
    const demoSubdir = model.boot.targetDir ? (model.boot.targetDir + '\\') : '';
    const demoVol = model.boot.volumeLabel || 'DISK';
    const demoTarget = demoVol + '\\' + demoSubdir + demoFilename;
    const demoSha = fileInfo
      ? fileInfo.sha256
      : 'demo0000' + model.id.toLowerCase().padEnd(8, '0') + 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934c';
    const demoBytes = fileInfo ? fileInfo.size : 262144;

    const timeline = [
      { percent: 12, stage: 'detect', text: '[演示模拟] 已识别虚拟仪表盘 ' + demoVol + ' (16 MB FAT16)' },
      { percent: 26, stage: 'verify', text: '[演示模拟] 校验机型 ' + model.name + ' 与固件 SHA-256 通过' },
      { percent: 48, stage: 'write1', text: '[演示模拟] 正在写入字节流 48% → ' + demoTarget },
      { percent: 74, stage: 'write2', text: '[演示模拟] 正在写入字节流 74% → 同步刷盘中...' },
      { percent: 92, stage: 'readback', text: '[演示模拟] 写入 100% 完成，读回校验 SHA-256 一致' },
      { percent: 100, stage: 'done', text: '[演示模拟] 虚拟刷机流程全部走通（未写入真实磁盘）' }
    ];

    for (const step of timeline) {
      onProgress(step);
      await sleep(speed);
    }

    return {
      mode: 'demo',
      channel: 'demo',
      status: 'demo_completed',
      targetPath: demoTarget,
      sha256: demoSha,
      bytesWritten: demoBytes,
      cleanedFiles: [],
      message: '演示模拟已完整跑通！以上全过程均在内存动画模拟，未触碰你的任何本地磁盘或物理仪表。'
    };
  }

  function triggerRenamedDownload(fileInfo) {
    const blob = new Blob([fileInfo.bytes], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileInfo.targetFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  global.ZoyiEngine = {
    isLocalHostOrigin: isLocalHostOrigin,
    computeSha256: computeSha256,
    formatBytes: formatBytes,
    inspectFirmwareFile: inspectFirmwareFile,
    detectEnvironment: detectEnvironment,
    fetchLocalDrives: fetchLocalDrives,
    flashViaLocalServer: flashViaLocalServer,
    flashViaBrowserApi: flashViaBrowserApi,
    runInteractiveDemo: runInteractiveDemo,
    triggerRenamedDownload: triggerRenamedDownload
  };
})(window);

# ZOYI-OneClick-Flasher · 众仪全系彩屏一键自动刷机门户

> **选机型 → 按图按键进 U 盘 → 选固件点一键自动写入**  
> One-click web & local flasher portal, interactive SVG key guide, and recovery center for all **17 ZOYI color-screen instruments**. Zero third-party runtime dependencies (Python 3 stdlib + native Web APIs).

[**在线打开门户 · Live Portal**](https://hugoxie123.github.io/ZOYI-OneClick-Flasher/) · [**九款搞笑固件展厅 · All-Series Gallery**](https://hugoxie123.github.io/ZOYI-MemeDMM-AllSeries/) · [**706S/703S 在线模拟器 · OpenOSC Sim**](https://hugoxie123.github.io/OpenOSC-MemeDMM/) · [**热成像/电桥 BYOF 工作台 · ZOYI-Lab**](https://hugoxie123.github.io/ZOYI-Lab/) · [**社区投稿 · Submit**](https://github.com/hugoxie123/ZOYI-OneClick-Flasher/issues/new?template=firmware-submission.md)

---

## 一、众仪开源生态四站互链 / 4-Site Ecosystem

| 站点 / Site | 地址 / URL | 定位 / Purpose |
|---|---|---|
| **一键刷机门户（本站）** | [hugoxie123.github.io/ZOYI-OneClick-Flasher](https://hugoxie123.github.io/ZOYI-OneClick-Flasher/) | 17 款彩屏选表、可视化按键指引、双引擎一键直写与救砖中心 |
| **九款搞笑固件展厅** | [hugoxie123.github.io/ZOYI-MemeDMM-AllSeries](https://hugoxie123.github.io/ZOYI-MemeDMM-AllSeries/) | 9 款彩屏搞笑万用表交互展厅与 `v0.1.0-preview` 纯开源下载 |
| **706S/703S 在线模拟器** | [hugoxie123.github.io/OpenOSC-MemeDMM](https://hugoxie123.github.io/OpenOSC-MemeDMM/) | 706S / 703S V4 在线模拟体验与开源主仓 |
| **热成像/电桥 BYOF 工作台** | [hugoxie123.github.io/ZOYI-Lab](https://hugoxie123.github.io/ZOYI-Lab/) | R01 / R02 / DQ01 / DQ02 无损共存仿真与 WebSerial 工作台 |

---

## 二、快速开始 / Quick Start

### 1. 免安装：GitHub Pages 浏览器极速直写（Chrome / Edge）
- 直接访问 **[https://hugoxie123.github.io/ZOYI-OneClick-Flasher/](https://hugoxie123.github.io/ZOYI-OneClick-Flasher/)**。
- 在公网 HTTPS 域名下页面**不会**探测或请求本地 `/api/*`（零 404 报错），桌面版 Chrome / Edge 会自动亮起 **`🔵 浏览器极速直写就绪（Chrome/Edge）`**。
- 目标位于 `firmware/` 子目录的机型自动调用 `showDirectoryPicker({ mode: 'readwrite' })`；目标位于盘符根目录或触发 Windows 盘符根目录 `SecurityError` 时，无缝自动降级至 `showSaveFilePicker({ suggestedName })` 完成写入与 `SHA-256` 读回校验。

### 2. 推荐：本地自动识盘直写引擎（Windows / macOS）
- 从本仓库下载源码后：
  - **Windows**：双击 `一键启动_Windows.bat`
  - **macOS**：双击 `一键启动_Mac.command`
- 引擎仅绑定本地回环地址 `127.0.0.1` 并自动打开浏览器，顶部胶囊亮起 **`🟢 本地直写引擎已连接（支持自动识别仪表盘）`**。
- 每 1.5 秒自动扫描 `≤ 512 MiB` 可移动仪表盘（硬性白名单拦截系统盘与越界路径），写入时支持自动清理同扩展名旧固件及 macOS 隐藏伴随文件（`._*` / `.DS_Store`）。

### 3. 零设备试玩：离线单文件版 & 交互演示模式
- 执行 `python3 build.py` 后可双击 `dist/ZOYI一键刷机中心_离线单文件版.html` 离线使用。
- 打开 **「🎬 演示模式 · 未连仪表可试玩」**，无需连接任何物理仪表即可完整体验三步自动刷写动画与拔线提示。

---

## 三、全系 17 款机型验证边界 / Honest Verification Matrix

> 严格区分「软件仿真 / 编译过检」与「真实台架实机验证」，绝不将历史某版本或仿真通过外推为全批次实机可靠。

| 机型 | 固件/方案状态 | 实机与软件验证边界（如实标注） |
|---|---|---|
| **ZT-706S** | 已有固件 · OpenOSC | V4 有历史实机启动记录（仅限该次验证，不外推全批次/精度/救砖）；V5（未发布）ARM/宿主软件过检、台架进行中；V6 规划中 |
| **ZT-703S** | 已有固件 · OpenOSC | V4 编译与软件校验通过；V5（未发布）ARM/宿主软件过检、台架进行中；V6 规划中 |
| **ZT-XT1** | 已有固件 · MIT 纯开源 | V1.0/V1.1 曾实机启动；V1.2（公开预览）通过 170 项宿主检查 + 1 万帧 LVGL 压测 + 17 帧渲染，**待台架复测**；原厂恢复文件尚未实测回刷，不承诺故障机必可恢复 |
| **ZT-701** | 已有固件 · BYOF V1025 | V6.0 与官方原厂 V1025 回退均有实机记录（原厂回退已实机验证通过）；V6.2 通过 9/9 Unicorn ARM 回归（含 76 组非万用表/设置向量零污染），**待台架复测** |
| **ZT-R02** | 已有固件 · BYOF V25 | V6.0 双启动曾有实机点亮记录（旧版单位误判已修）；V6.1 通过 28,120 项宿主检查 + 36 组原厂帧重放 + 63 帧 ARM 验证，**待台架复测**；原厂回刷未实测；另有 OpenR V46（ARM 仿真通过、未实刷，见 ZOYI-Lab） |
| **ZT-R01** | 已有固件 · BYOF V27 | Meme V6 通过 196 项宿主检查 + 29 帧 ARM 捕获，**待首启**；另有 OpenR V46（ARM 仿真通过、未实刷，见 ZOYI-Lab） |
| **ZT-702S** | 已有固件 · GPL-3.0 纯开源 | Meme V6 CN/EN ARM 编译与各 25 项宿主逻辑通过，**待首启**（未宣称完整硬件仿真）；可在 AllSeries Release 获取预览包 |
| **ZT-XC1** | 已有固件 · BYOF 205 | 仅改 DMM 分支（0 改共用看门狗/LCR/内阻/校准区），30 组非 DMM 向量及看门狗/标定边界仿真通过，**待首启** |
| **ZT-XR1** | 已有固件 · BYOF 112 | 同上局部 DMM 返工，30 组非 DMM 向量及边界仿真通过，**待首启**；手册存在 `BATT/LCR` 卷名差异待实盘核对 |
| **ZT-DQ01** | 已有固件 · OpenLCR | `OpenLCR V112 ONBOARD46`（BYOF，ARM 仿真通过、未实刷，见 ZOYI-Lab），无搞笑万用表线 |
| **ZT-DQ02** | 已有固件 · OpenLCR | `OpenLCR V112 ONBOARD46`（BYOF，ARM 仿真通过、未实刷，见 ZOYI-Lab），无搞笑万用表线 |
| **ZT-MD1 / ZT-MD2 / ZT-N1 Pro** | 按键指引与原厂恢复 | 无完整万用表功能，仅提供可视化按键指引与原厂恢复资料 |
| **ZT-DY365 / ZT-700 / ZT-N2** | 预留扩展槽位 | 升级按键/通道/安全前提待核实，仅预留扩展槽位，不虚构组合键 |

---

## 四、30 秒扩展新机型 / Extending with a New Model

全系 17 款由 [`catalog.json`](./catalog.json) 数据驱动。详见 [`CONTRIBUTING.md`](./CONTRIBUTING.md) 或点击站内顶部 **「✨ 社区投稿 / 接入新机型」** 按钮生成标准 Issue Markdown 草稿：

```bash
python3 build.py && python3 pack.py
python3 tools/audit.py
python3 tests/test_server.py
node tests/test_browser.cjs   # 需本机 Chrome 与 playwright-core
```

---

## 五、合规红线与许可 / Compliance & License

- **零闭源原厂二进制（BYOF）**：本仓库与 GitHub Pages 严禁包含、托管或分发任何 `.ZTK` / `.ZRTO` / `.OSC` / `.bin` / 合并包或设备转储。本地选中的固件文件仅在浏览器或本机 `127.0.0.1` 引擎内计算 `SHA-256` 与防呆校验，绝不上传。
- **真实写入 vs 演示模式强区分**：演示模式全程标记 `[演示模拟 · 未写入真实设备]`，绝不读写任何磁盘；真实写入标记 `[真实磁盘写入 · SHA-256 已核验]` 或 `[真实磁盘写入 · 仪表已自动断盘重启]`。
- **电气安全**：连接 USB 或刷机前务必拔除全部表笔并断开带电/高压回路，使用支持数据传输的 USB 线。风险自担。
- **开源协议**：[`GPL-3.0-only`](./LICENSE)。

## English Overview

**ZOYI-OneClick-Flasher** is a zero-dependency static portal and optional localhost direct-write engine (`127.0.0.1`) for all 17 ZOYI color-screen instruments. On GitHub Pages it never probes `/api/*`, runs Chrome/Edge File System Access API writes (`showDirectoryPicker` with seamless `showSaveFilePicker` fallback) plus offline SHA-256 & cross-model Board ID validation, and hosts zero proprietary OEM firmware binaries. Run `python3 build.py` to output `docs/` (for GitHub Pages), `dist/site/`, and a standalone offline HTML bundle, then verify with `python3 tools/audit.py` and `python3 tests/test_server.py`. Licensed under **GPL-3.0-only**.

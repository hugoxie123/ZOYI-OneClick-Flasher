# 贡献指南 · Contributing Guide

欢迎为 **ZOYI-OneClick-Flasher** 提交新机型配置、按键引导修正、实机验机反馈或开源固件入口！

---

## 一、30 秒新增一台众仪机型（只需编辑 `catalog.json`）

本门户完全由根目录 [`catalog.json`](./catalog.json) 数据驱动，无需改动核心刷写引擎代码：

1. 在 `catalog.json` 的 `models` 数组中添加或更新机型对象：
   - 必填字段：`id`、`name`、`aliases`、`category`、`categoryLabel`、`subtitle`、`panelType`、`cardBadge`、`cardBadgeTone`、`hasFirmware`、`featured`、`boot`、`tracks`；
   - 可选字段：`links`（指向对应开源仓库、模拟器或纯开源 Release 的精准外链）；
   - `tracks[].downloadUrl` **仅允许填写合法纯开源发布包地址**；BYOF 或未发布版本请留空 `""`。
2. 重新构建纯静态站点与部署目录 `docs/`：
   ```bash
   python3 build.py
   ```
3. 运行合规洁净审计与本地自动化测试：
   ```bash
   python3 tools/audit.py
   python3 tests/test_server.py
   ```
4. 可选：如已安装 `playwright-core` 与桌面 Chrome，可运行端到端浏览器检查：
   ```bash
   node tests/test_browser.cjs
   ```
5. 发起 Pull Request，并勾选 PR 模板中的所有检查项。

---

## 二、绝对合规红线（Strict Compliance Red Lines）

1. **严禁闭源原厂二进制**：任何 Commit、Issue 或 PR 中均禁止包含 `.ZTK` / `.ZRTO` / `.OSC` / `.bin` / `.hex` / `.elf` / `.uf2` / `.zip` 合并包或设备 Flash 转储。
2. **严禁隐私与本机路径泄露**：提交文件与测试报告中不得出现个人本机绝对路径、凭证令牌或未脱敏设备序列号。
3. **诚实标注验证边界**：严格区分「软件仿真 / 编译过检」「历史某版本曾实机启动」「原厂回退已验」「待台架复测」「待首启」与「通道待核实」。未知升级按键请设 `boot.verified: false`，严禁猜测或套用其他型号组合键。
4. **电气安全提醒**：所有固件实验与台架验机均须拔除表笔、断开带电/高压回路后进行。

---

## English Summary

1. **Add or update a model** by editing [`catalog.json`](./catalog.json) only. Keep `tracks[].downloadUrl` empty unless it points to a lawfully redistributable pure open-source release. Set `boot.verified: false` if key combinations are not publicly verified.
2. **Rebuild & verify locally**:
   ```bash
   python3 build.py
   python3 tools/audit.py
   python3 tests/test_server.py
   ```
3. **Hard rules**: Zero proprietary OEM binaries (`.ZTK`, `.ZRTO`, `.OSC`, `.bin`, dumps), zero private local paths/tokens, honest separation of emulation vs. physical bench results, and disconnect all probes before flashing or USB connection.

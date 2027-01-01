---
name: 实机验机反馈 (Hardware Verification)
about: 回报断开表笔台架下的进盘、刷写、开机、按键或原厂回退实测结果
title: "[验机] ZT-XXX - 固件版本实测反馈"
labels: hardware-verification
---

> **安全与隐私提示**：请仅在断开表笔、隔离限流低压台架下测试，切勿接市电或高压回路。请勿附带序列号、原厂固件包、备份文件或包含个人隐私路径的日志。

### 测试设备与固件 / Device & Build
- 机型 / Model：
- 主板版本 / Board Rev（如有）：
- 固件版本与来源 / Firmware Version：
- 固件文件 `SHA-256`：

### 刷写环境 / Flashing Channel
- [ ] 本地 Python 直写引擎（`server.py`）
- [ ] Chrome / Edge 浏览器极速直写
- [ ] 手动拖盘拷贝

### 安全前置确认 / Pre-check
- [ ] 已拔除全部表笔并断开被测电路
- [ ] 已确认盘名与目标子目录（根目录或 `firmware/`）匹配该机型

### 观察结果 / Observed Results
- 进 U 盘组合键 / 菜单入口是否准确：
- 刷写后是否正常启动与响应按键：
- 原厂回退恢复结果（若已测试）：
- 异常现象 / 问题复现步骤：

## 变更说明 / Summary

- 

## 合规与验证检查清单 / Checklist

- [ ] 如新增或更新机型，仅修改 `catalog.json` 并保持 17+ 机型 schema 完整（`downloadUrl` 仅指向合法纯开源发布包，其余留空）
- [ ] 诚实标注「软件仿真/过检」与「实机验证/待复测/待首启」边界，不虚构未核实的组合键或通道
- [ ] 已执行 `python3 build.py` 同步生成 `docs/` 纯静态部署目录
- [ ] 已执行 `python3 tools/audit.py` 并通过（0 闭源原厂二进制、0 隐私路径泄露、0 根绝对资源引用）
- [ ] 已执行 `python3 tests/test_server.py`（若修改了本地引擎或校验规则）
- [ ] 确认本 PR **不包含** `.ZTK` / `.ZRTO` / `.OSC` / `.bin` / `.hex` / `.elf` / `.uf2` / `.zip` 等原厂闭源二进制文件

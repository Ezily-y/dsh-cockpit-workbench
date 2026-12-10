# 验收与发版

1. 执行 npm run build、npm run check、npm pack --dry-run。确认构建后的 client.js 与提交一致；只打包运行入口和说明文件。
2. 在独立 profile 或空白工作台进行业务测试。打开一个会话，右侧栏「＋」或「开始」中应同时看到「工作区文件」和「座舱工作台」。
3. 核对今日 → 车云需求 → 原始要求与交付说明 → 确认关闭。检查窄栏返回焦点与宽栏分栏，在节点查看甘特图和本地文件。
4. 名单导入两行，其中一行缺科室。补充后核对并确认，再传相同名单应显示零变化。预览后编辑同一分工，旧确认应提示冲突。用已打开的工作台分别从侧栏和 Agent 验证，观察修改人、文件名和行号。
5. 适配 TB 时分别测模拟写入、成功回执、错配回执和同 ID 重试。工作电脑用经授权的测试数据执行。未验证真实平台时在 PR 说明。
6. 发版从干净 main 构建，更新 package.json 的版本，执行 npm pack，发布对应 Git tag 和 GitHub Release，将 .tgz 上传为附件。用独立 DSH profile 从下载包安装并核对 bundle 注册、页面入口及宿主服务。
7. 工作电脑更新到指定版本后重启 DSH；开发链接安装则拉取并构建。回退时重新安装上一版本的包，或检出对应 tag 并构建。若涉及数据迁移，先做本机备份，核对旧版本能读取新记录后再回退。

独立 Web profile 首次可用下列命令创建并安装下载的包：

~~~powershell
dsh --profile cockpit-check --from-default-profile web --dump-config | Out-Null
dsh plugin --profile cockpit-check add (Resolve-Path .\dsh-cockpit-workbench-0.2.0.tgz).Path
dsh --profile cockpit-check --port 3195
~~~

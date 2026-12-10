# 座舱工作台 · DSH 插件

在 DeepSeek Harness 会话右侧栏，与「工作区文件」并列跟进个人事项、车型节点、科室窗口人和本地文件。初次打开使用虚构示例，可建立自己的空白工作台。

## 在工作电脑安装

**日常使用**：安装 DSH 桌面客户端。从 [Releases](https://github.com/Ezily-y/dsh-cockpit-workbench/releases) 下载指定版本的 npm 格式 `.tgz`。在 PowerShell 将包加入桌面配置，路径换成实际下载位置。

~~~powershell
dsh plugin --profile desktop add (Resolve-Path .\dsh-cockpit-workbench-0.2.0.tgz).Path
~~~

重新打开桌面版，进入一个会话，展开右侧栏，在「开始」或「＋」里点「座舱工作台」。单独运行的 Web profile 与桌面 profile 各自管理插件。首次装好后请按[验收清单](docs/verification.md)核对本机版本。

**参与开发**：使用此 GitHub 仓库的本地克隆作为安装来源。两种安装方式任选一种，同一配置只保留一份。

~~~powershell
git clone https://github.com/Ezily-y/dsh-cockpit-workbench.git
cd dsh-cockpit-workbench
npm run build
dsh plugin --profile desktop add ("link:" + (Get-Location).Path.Replace('\','/'))
~~~

开发构建使用 Node.js 22 或更新版本。使用名单导入需安装 Python 3.10+，执行 `python -m pip install -r requirements.txt`。桌面宿主需能运行 `python`；可在启动 DSH 前把 `DSH_ROSTER_PYTHON` 指向解释器绝对路径。插件界面无需 npm 运行时依赖。

## 两台电脑如何协作

| 阅读顺序 | 用途 |
|---|---|
| [协作约定](CONTRIBUTING.md) | 本机 Codex 负责大需求，工作电脑微调和适配，经分支、PR、验证汇入 main |
| [界面与业务规范](docs/design.md) | 侧栏布局、职责判定、车型隔离、事项与证据 |
| [实现与数据适配](docs/integration.md) | 宿主和客户端边界、名单接口、TB 回执、邮件和钉钉的接入位置 |
| [验证与发版](docs/verification.md) | 双机验收、打包、更新与回退 |
| [现有功能说明](docs/features.md) | 今日、节点、负责人、本地文件、来源与自动化的操作方式 |

业务数据保存在本机 DSH 配置、浏览器存储和用户目录中。GitHub 同步源代码、文档和构造的示例。工作电脑的数据、原始附件、连接器地址和凭据均保存在仓库外。

名单导入支持 .xlsx 与 .csv。打开「负责人」可拖入文件，预览差异后确认。DSH 原生工具 `workbench_owner_import` 提供相同的核对流程，需保持目标工作台页签打开。DS Bot 的附件路径和工具开放策略须在实际部署中验证。

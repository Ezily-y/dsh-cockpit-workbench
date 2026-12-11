# 实现与数据适配

## 应从哪一层开始改

| 位置 | 责任 |
|---|---|
| index.js、roster.py | DSH 宿主的同源认证名单接口、原生 Agent 工具、受限文件读取和本机队列 |
| client.template.js、workbench.html、style.css、ui.js | 右侧栏注册、iframe、宿主主题与公共控件 |
| app.js、workspace.js | 视图、职责判断、状态变化、工作台选择和旧数据归一化 |
| owners.js、roster.js | 手工分工、列映射、补问、预览、版本核对、写回及行级来源 |
| evidence.js、operations.js | 引用、项目清单、本地文件句柄与 TB 自动化 |
| mock-data.js、build.js | 示例数据与静态资源打包；提交前重建 client.js |

事项、职责和分工的主数据在当前工作台 localStorage 内；本地文件句柄在 IndexedDB 中。宿主 SQLite 保存名单导入队列，默认位于用户目录 .dsh/cockpit-roster，测试可用 DSH_ROSTER_HOME 隔离。两台电脑拥有独立工作台数据。不要把整个 DSH 配置或该目录放进版本控制。

## 负责人名单

支持 .xlsx（openpyxl，读取已缓存的公式值）和 .csv（UTF-8、GB18030）。多工作表须选择。识别前导说明后的表头，按原工作表行号反馈问题。保留文本格式的电话与前导零。限制 8 MB、10000 行和 200 列；单元格中的说明按普通数据处理。

去标识示例：

~~~csv
车型,工作分类,模块,部门,科室,窗口人,负责范围
样车甲,车型窗口,语音,示例研发部,测试科,甲,确认验收范围
~~~

分工范围由项目、工作分类、业务模块、部门和科室构成；匹配到已有分工时比较负责人、联系方式和自定义字段。空单元格保留原值，文件里未出现的分工保留。重复范围和缺失信息在预览里解决。本版只做增量更新。记录文件名、工作表、原始行号、差异和时间。

Agent 工具 workbench_owner_import 支持 spaces、preview、status、confirm。默认值 defaults 与逐行 overrides 为 JSON 字符串。例如第 4 行的科室可填 {"4":{"office":"测试科"}}。先列出目标工作台，再传会话工作目录内的文件路径。收到 questions 后，按使用者的回答重新 preview；拿到 ready 并经确认后，以同一 ID 调 confirm。只有 done 表示写入完成。conflict 时重新比对。工作台关闭时不会执行待办。DS Bot 如果只提供不可读附件 ID，需要在其适配层将本次附件交付到会话可读目录；工作台也提供本地文件选择器。

## 来源同步（工作电脑接入）

工作电脑把三个来源规范成一份 JSON，放在仓库外的 `~/.dsh/cockpit-adapters/sources.json`（可用 `DSH_COCKPIT_SOURCES` 改路径）。宿主提供一个只读端点：

~~~text
POST /cockpit-workbench/sources
Header: X-Cockpit-Sources: 1
Body:   {"op":"load"}
返回:   {"generatedAt":"…","counts":{"邮件":n,"TB":n,"钉钉":n},"problems":[],"records":[…]}
~~~

只允许本机同源工作台调用：owner 身份、同源 Origin、且必须带 `X-Cockpit-Sources: 1`。宿主只读该文件，不写入、不执行连接器。

每条记录至少包含 `channel`、`extId`、`title`、`body`、`date`，以及可选的 `url`、`author`、`car`、`kind`、`stage`。`extId` 是幂等键，约定为「来源系统 + 上游稳定 ID」，例如 `TB:<taskId>`、`邮件:<itemId>`、`钉钉:<messageId>`。

前端 `adapters.js` 分三步：`pullSources()` 取数 → `planSync()` 纯函数算差异 → `applySync()` 落库。规则：

| 来源 | 映射 |
|---|---|
| TB | 生成「测试派工」事项，状态 `待我派工`，来源标注 `TB 指派` |
| 邮件 | 按去掉「回复/转发」前缀的主题归并成一条事项；有交付回邮 → `待确认关闭`，否则 `待回邮` |
| 钉钉 | 只挂到能唯一确定（同车型且同领域，或同车型且唯一）的事项；否则进「待核对候选」，不建事项 |

重复同步只更新原来源的正文与时间，保留 `citations`。上游后来能识别出车型时，重同步直接把「未识别」事项纠正过来，不新建重复事项。`npm test` 用虚构样例覆盖线程归并、幂等、引用保留、候选和纠正规则。

清空同步数据只删带 `extId` 来源的事项，手工新建的事项与负责人名单不受影响。

## 开发模式热加载

面板是 `srcDoc` iframe，正常情况改界面代码要刷新整个浏览器页面。开发时可在插件目录放一个 `dev-hotreload` 标记文件（已在 `.gitignore`，不进仓库），宿主随即提供：

~~~text
POST /cockpit-workbench/bundle
Header: X-Cockpit-Bundle: 1
返回:   {"dev":true,"version":"<mtime:size>","html":"<整份面板文档>"}
~~~

面板每 2.5 秒比对版本号，变了就用 `document.write` 换掉自己的文档——等效于只刷新这一个面板，数据在 localStorage 不受影响。没有标记文件时该端点只回 `{"dev":false}`。这里没有 `eval`：换的是整份文档，不是执行远端脚本。

## 真实数据与 TB

当前邮件、钉钉、会议纪要支持手动登记或模拟来源。真实同步器由工作电脑接入。映射到来源的 channel、title、body、date、url、可选 author；被引用的记录保持稳定 id。建议以「系统名 + 原始记录 ID」作为同步幂等键，时间和原文 URL 采用上游值，更新时保留引用。业务对象与车型匹配不明确时返回候选供核对。

TB 请求为 POST JSON，包含 version、jobId、target、url、instructions、fields。fields 为 key/value 数组。适配器按 jobId 核对重复调用，执行成功后读回字段，返回匹配的 jobId、ok 与 fields。模拟、已发送、回执不匹配及读回成功需能区分。具体凭据和科室测试平台的转换逻辑由工作电脑保存。仓库内可提供以虚构输入驱动的适配代码。参阅[功能说明](features.md)中的请求样例。

本地文件按浏览器授权访问。迁机后重新定位到对应原件。事项 CSV 只覆盖其导出字段，不能用来迁移整个工作台。

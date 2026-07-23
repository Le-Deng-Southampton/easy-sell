# GitHub 同类项目调研与落地记录

调研日期：2026-07-19

## 结论

同类开源项目最值得本项目吸收的不是“全自动抓取并发布”，而是四个可控的生产模式：生成前人工确认、结构化任务规格、Provider/模块边界、可观察的异步任务状态。本轮将前三项落到视频任务提交链路，并补充状态筛选和任务摘要。

本项目继续遵守既有边界：只处理用户主动提供或已授权的数据与素材；不新增未授权抓取，不新增绕过平台限制的自动发布，不复制外部仓库代码。

## 对比项目（12 个）

Star 与活跃时间来自调研当日 GitHub API 快照，仅用于判断样本成熟度，不作为功能优劣的唯一依据。

| 项目 | 快照 | 可借鉴优点 | 本项目取舍 |
|---|---:|---|---|
| [MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo) | 98,036 stars，MIT | 批量候选、横竖画幅、字幕参数、多模型 Provider、Web/API 双入口 | 吸收画幅与字幕规格、显式 Provider 边界；不引入自动素材抓取 |
| [ShortGPT](https://github.com/RayVentura/ShortGPT) | 7,712 stars，MIT | 把脚本、配音、字幕、素材、编辑拆成可持久化引擎步骤 | 吸收“任务清单/manifest”思路，不引入其网络素材搜集 |
| [OpenShorts](https://github.com/mutonby/openshorts) | 2,643 stars | 分阶段流水线、经济/质量成本模式、异步队列 | 吸收生成档位和状态看板；不启用跨平台自动发布 |
| [YumCut](https://github.com/IgorShadurin/app.yumcut.com) | 828 stars | 可重复工作流、模板、批量渲染、多语言输出 | 吸收语言与规格持久化，保留现有批量脚本模块 |
| [Viral Faceless Shorts Generator](https://github.com/Dark2C/Viral-Faceless-Shorts-Generator) | 86 stars | 渲染前人工审批、脚本可编辑、容器化流水线 | 直接吸收强制人工确认门禁 |
| [short-video-maker](https://github.com/gyoridavid/short-video-maker) | 1,241 stars，MIT | REST/MCP 双接口、低算力组合式生成、工作流集成 | 保留现有 Provider Adapter/API 边界，不增加新运行时 |
| [auto-yt-shorts](https://github.com/marvinvr/auto-yt-shorts) | 60 stars，MIT | 元数据、处理、AI、上传模块化，支持并行执行 | 吸收模块职责清晰原则；自动上传不在本项目范围 |
| [Video Wizard](https://github.com/el-frontend/video-wizard) | 16 stars，MIT | PostgreSQL 任务队列、重试/退避、字幕模板、长任务不阻塞 UI | 本轮先补状态可观察性；重试/回调留给真实 Provider 接入 |
| [ClipForge](https://github.com/xixihhhh/clipforge) | 284 stars，AGPL-3.0 | 商品图到卖点、脚本、素材、合成、导出的电商分阶段体验 | 借鉴阶段化体验；只做独立实现，不复用 AGPL 代码 |
| [MoneyPrinterPlus](https://github.com/ddean2009/MoneyPrinterPlus) | 6,710 stars，GPL-3.0 | 本地/云端语音 Provider、批量生成与混剪 | 吸收 Provider 目录概念；不复用 GPL 代码，不做批量平台上传 |
| [AI YouTube Shorts Generator](https://github.com/SaarD00/AI-Youtube-Shorts-Generator) | 176 stars，MIT | 明确 Hook→Context→Mechanism→Twist 结构、Windows 输出兼容 | 脚本结构由现有 Prompt 层承接；视频任务只保存生产规格 |
| [AI Faceless Video Generator](https://github.com/SamurAIGPT/AI-Faceless-Video-Generator) | 464 stars，MIT | Topic→Script→Voice→Avatar→Video 的简洁端到端路径 | 保留现有数字人任务入口，并把人工确认放在最终提交前 |

## 本轮落地

1. 视频任务新增 `aspectRatio`、`captions`、`language`、`qualityMode`、`approvalConfirmed` 结构化规格。
2. 前后端同时执行人工确认门禁，不能通过绕过按钮直接提交未确认任务。
3. 规格会进入 Provider input，并持久化到三个视频任务表的 `config_json`。
4. 旧记录不会被误标为已审核；界面显示“历史任务未记录确认”。
5. Provider 改为显式目录，当前仅允许真实存在的 mock adapter，避免“输入了名称但系统仍调用另一个 Provider”的错觉。
6. 任务页按 queued/running/succeeded/failed 汇总，并可按状态筛选。

## 暂不落地

- 自动抓取热点、网页或平台内容：超出现有授权数据边界。
- 自动发布到抖音、快手、小红书等平台：涉及平台权限、账户安全与合规审核。
- 自动下载网络素材：需要单独的版权、来源证明与授权策略。
- 重试、回调和超时恢复：应与第一个真实 Provider 的幂等键、回调签名和计费语义一起设计，避免先做空壳。

# API Map

当前已实现的基础 API：

| Method | Path | 用途 |
|---|---|---|
| GET | `/api/health` | 系统健康检查 |
| GET | `/api/system/config` | Web、桌面端、Provider 和 Feature Flag 基础配置 |
| GET | `/api/desktop/version` | 桌面端版本与 Web URL |
| POST | `/api/generation/demo` | AI Provider Adapter 联调演示 |
| POST | `/api/auth/register` | 注册用户并创建组织空间，默认授予 Owner 角色 |
| POST | `/api/auth/login` | 邮箱密码登录并写入 httpOnly 会话 Cookie |
| POST | `/api/auth/logout` | 清除当前会话 Cookie |
| GET | `/api/auth/me` | 读取当前用户、组织、角色和权限 |
| GET | `/api/organizations/current` | 读取当前组织和当前成员权限 |
| GET | `/api/organizations/current/members` | 读取当前组织成员角色列表 |
| GET | `/api/products` | 当前组织商品档案列表 |
| POST | `/api/products` | 创建商品档案，包含卖点、人群和场景 |
| GET | `/api/products/[id]` | 商品档案详情 |
| PATCH | `/api/products/[id]` | 更新商品基础信息、卖点、人群和场景 |
| DELETE | `/api/products/[id]` | 删除商品档案及直接子记录 |
| GET | `/api/products/[id]/images` | 读取商品图片列表 |
| POST | `/api/products/[id]/images` | 上传商品图片，支持 JPG、PNG、WebP、GIF，最大 8MB |
| DELETE | `/api/products/[id]/images/[imageId]` | 删除商品图片并维护主图 |
| GET | `/uploads/[...key]` | 读取本地对象存储文件，包括图片和 Markdown 导出 |
| GET | `/api/competitors` | 当前组织商品下的竞品参考列表，可按 `productId` 过滤 |
| POST | `/api/competitors` | 创建竞品参考，包含公开链接、内容摘要、互动指标和结构标签 |
| GET | `/api/competitors/[id]` | 竞品参考详情 |
| PATCH | `/api/competitors/[id]` | 更新竞品参考内容、指标和结构标签 |
| DELETE | `/api/competitors/[id]` | 删除竞品参考及子记录 |
| GET | `/api/products/[id]/analysis` | 读取商品最近一次 AI 分析结果和内容角度 |
| POST | `/api/products/[id]/analysis` | 触发商品分析生成，记录 `generation_runs`、`analysis_runs`、分析结果和内容角度 |
| GET | `/api/products/[id]/scripts` | 读取商品脚本列表 |
| POST | `/api/products/[id]/scripts` | 基于商品和内容角度生成 30/60/90 秒脚本，记录 `generation_runs`、`video_scripts` 和 `script_versions` |
| GET | `/api/scripts/[id]/assets` | 读取脚本分镜、字幕、封面文案和拍摄清单 |
| POST | `/api/scripts/[id]/assets` | 基于脚本生成分镜、字幕、封面文案和拍摄清单，记录 `generation_runs` 和素材子表 |
| GET | `/api/scripts/[id]/compliance-check` | 读取脚本最近合规与相似度检查结果 |
| POST | `/api/scripts/[id]/compliance-check` | 检查脚本、字幕、封面文案合规风险，并与竞品参考计算相似度 |
| GET | `/api/packages` | 读取当前组织可见商品下的素材包列表 |
| POST | `/api/packages` | 基于脚本创建素材包，快照商品、分析、脚本、素材和检查结果 |
| GET | `/api/packages/[id]` | 读取素材包详情和导出记录 |
| POST | `/api/packages/[id]/export` | 生成 Markdown 导出文件，写入 `export_jobs` 并返回 `/uploads/...` 文件地址 |
| GET | `/api/prompts` | 读取 Prompt 模板和版本列表；数据库可用时同步根目录 `prompts/*.md` 到 `prompt_templates`、`prompt_versions` |
| POST | `/api/prompts/[name]/versions` | 创建 Prompt 新版本，可同时激活；要求 `admin:manage` 权限 |
| PATCH | `/api/prompts/[name]/versions/[versionId]` | 激活指定 Prompt 版本；要求 `admin:manage` 权限 |
| GET | `/api/generation-runs` | 读取最近 GenerationRun、Prompt 版本、模型用量和 token/成本汇总；要求 `admin:manage` 权限 |
| GET | `/api/billing` | 读取当前组织套餐、订阅、额度余额、可选套餐和最近用量流水 |
| POST | `/api/billing/subscription` | 切换当前组织套餐；要求 `billing:manage` 权限 |
| GET | `/api/admin/overview` | 读取后台用户、组织、功能开关、系统设置、审计日志和汇总指标；要求 `admin:manage` 权限 |
| PATCH | `/api/admin/users/[id]` | 更新用户状态并写入审计日志；要求 `admin:manage` 权限 |
| PATCH | `/api/admin/organizations/[id]` | 更新组织状态并写入审计日志；要求 `admin:manage` 权限 |
| GET | `/api/admin/feature-flags` | 读取功能开关列表；要求 `admin:manage` 权限 |
| POST | `/api/admin/feature-flags` | 创建或更新功能开关并写入审计日志；要求 `admin:manage` 权限 |
| GET | `/api/admin/system-settings` | 读取系统设置列表；要求 `admin:manage` 权限 |
| POST | `/api/admin/system-settings` | 创建或更新系统设置并写入审计日志；要求 `admin:manage` 权限 |
| GET | `/api/admin/logs` | 读取后台审计日志；要求 `admin:manage` 权限 |

后续 API 仍需按资源继续补齐：

- `/api/jobs/*`

所有修改数据的 API 必须校验登录会话、组织边界、角色权限、额度和 Feature Flag。

# AI 短视频内容增长平台：项目总览

本项目采用“云端 Web SaaS 核心系统 + Electron 桌面客户端 + 后期企业私有化部署”的商用交付形态。

核心系统是 Web SaaS。云端统一管理用户、组织、权限、商品、竞品、AI 生成、Prompt、额度、套餐、素材包、队列任务和后台配置。

Electron 桌面客户端只作为桌面入口，不保存 AI Key，不连接数据库，不执行核心 AI 任务。

## 核心流程

商品信息录入 -> 商品图片上传 -> 竞品参考录入 -> 商品优劣势分析 -> 竞品结构拆解 -> 差异化内容角度 -> 30/60/90 秒脚本 -> 分镜、字幕、封面、拍摄清单 -> 合规与相似度检查 -> 素材包保存与导出 -> 额度和后台管理。

## 技术结构

- `apps/web`：Web SaaS 主应用
- `apps/desktop`：Electron 桌面客户端
- `apps/worker`：BullMQ Worker
- `packages/*`：共享类型、UI、AI、存储、合规、视频和工具
- `prisma`：数据库 schema 和 seed
- `prompts`：AI Prompt 文件
- `docs`：长期开发文档

import type { ComplianceFinding, ContentAngle, ProductSummary, VideoScriptDraft } from "@content-growth/types";

export const navigationItems = [
  { href: "/dashboard", label: "总览", badge: "SaaS" },
  { href: "/products", label: "商品档案" },
  { href: "/competitors", label: "竞品参考" },
  { href: "/analysis", label: "分析与角度" },
  { href: "/scripts", label: "脚本分镜" },
  { href: "/batch", label: "批量生成" },
  { href: "/packages", label: "素材包" },
  { href: "/video-tasks", label: "视频任务" },
  { href: "/templates", label: "模板资产" },
  { href: "/team", label: "团队权限" },
  { href: "/billing", label: "套餐额度" },
  { href: "/admin", label: "管理后台" },
  { href: "/governance", label: "AI 治理诊断", badge: "闭环" },
  { href: "/settings", label: "系统设置" }
];

export const demoProducts: ProductSummary[] = [
  {
    id: "prod_tea_tree",
    name: "茶树控油净痘精华液",
    category: "美妆",
    price: "129",
    audience: "18-30 岁油痘肌人群",
    scenario: "日常护肤、熬夜急救、妆前护理",
    status: "completed"
  },
  {
    id: "prod_air_fryer",
    name: "家用轻油空气炸锅",
    category: "小家电",
    price: "399",
    audience: "年轻租房人群、小家庭",
    scenario: "晚餐快手菜、低油烹饪、周末聚餐",
    status: "ready"
  }
];

export const demoAngles: ContentAngle[] = [
  {
    id: "angle_1",
    title: "痛点对比：出油焦虑到清爽上妆",
    reason: "商品卖点和使用场景连接清楚，适合 30 秒快速种草。",
    riskNote: "避免承诺治疗痘痘，使用护理、清爽、肤感等表达。"
  },
  {
    id: "angle_2",
    title: "场景演示：熬夜后妆前急救流程",
    reason: "通过真实步骤增强可信度，便于拍摄。",
    riskNote: "避免前后效果夸大对比。"
  },
  {
    id: "angle_3",
    title: "成分解释：茶树精粹的温和护理逻辑",
    reason: "适合品牌方做专业感表达。",
    riskNote: "成分表达需基于真实备案和检测信息。"
  }
];

export const demoScripts: VideoScriptDraft[] = [
  {
    id: "script_30",
    durationSeconds: 30,
    title: "30 秒场景种草脚本",
    hook: "熬夜后最怕什么？不是脸累，是第二天上妆还出油。",
    body: ["镜头给到洗漱台和精华液", "展示少量涂抹的清爽质地", "说明适合日常护理和妆前打底"],
    cta: "根据肤质选择护理节奏，敏感肌先局部测试。"
  },
  {
    id: "script_60",
    durationSeconds: 60,
    title: "60 秒痛点解释脚本",
    hook: "油痘肌护肤不一定要越猛越好，关键是稳定和清爽。",
    body: ["提出误区", "讲清商品卖点", "展示三种场景", "加入合规提醒"],
    cta: "收藏这套妆前护理流程，下次熬夜后试试。"
  }
];

export const demoFindings: ComplianceFinding[] = [
  {
    id: "risk_1",
    severity: "high",
    riskType: "医疗化表达",
    matchedText: "治痘",
    suggestion: "改为净肤护理、改善肤感等非医疗化表达。"
  },
  {
    id: "risk_2",
    severity: "medium",
    riskType: "未经证实数据",
    matchedText: "三天见效",
    suggestion: "改为基于真实体验和可验证信息的表达。"
  }
];

export const commercialModules = [
  "用户注册 / 登录",
  "组织空间与权限",
  "商品与图片管理",
  "竞品参考录入",
  "商品优劣势分析",
  "竞品结构拆解",
  "差异化内容角度",
  "30/60/90 秒脚本",
  "分镜/字幕/封面/清单",
  "素材包导出",
  "合规与相似度检查",
  "Prompt 版本管理",
  "额度套餐",
  "管理后台",
  "Electron 桌面端",
  "企业私有化部署"
];

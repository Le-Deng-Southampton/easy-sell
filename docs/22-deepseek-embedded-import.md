# DeepSeek 与内嵌参考导入

## AI Provider

内容生成默认走 DeepSeek Chat Completions，并要求 JSON Object 输出。密钥只从服务端环境变量读取：

```dotenv
AI_PROVIDER="deepseek"
DEEPSEEK_API_KEY=""
DEEPSEEK_MODEL="deepseek-v4-flash"
DEEPSEEK_BASE_URL="https://api.deepseek.com"
```

未配置或无效的密钥会失败关闭，不会自动回退到 Mock。无网络演示必须显式设置
`AI_PROVIDER=mock`。OpenAI 仅保留为旧 Provider 兼容层和可选配音能力，不再是内容生成默认项。

## 内嵌参考视频导入

创作首页直接提供“添加参考视频（可跳过）”。网页端和 Electron 桌面端共用该流程：

1. 用户复制抖音单条公开视频完整链接。
2. 用户主动填写页面标题、作者和当前可见文案。
3. 用户确认数据来自公开页面且有权用于结构参考。
4. 服务端使用当前登录会话和当前组织权限保存参考记录。

系统拒绝短链、非单视频页、Cookie、授权头、网页源码、二进制和文件字段。不再提供浏览器扩展、
连接码、跨域 Bearer 令牌或浏览器本地暂存能力。

浏览器同源限制意味着网页不能自动读取另一个抖音标签页；产品因此采用明确、可审计的手动粘贴，
不通过服务端爬取绕过该边界。

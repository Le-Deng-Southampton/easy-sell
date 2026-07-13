# Shot Plan Prompt

Version: 0.1.0

## 用途
把脚本转化为分镜、字幕、封面文案和拍摄清单。

## 输入字段
- video_script
- product_images
- shooting_constraints

## 输出格式
返回 JSON：

```json
{
  "shots": [
    {
      "index": 1,
      "duration": "0-3s",
      "visual": "string",
      "action": "string",
      "voiceover": "string"
    }
  ],
  "subtitles": ["string"],
  "cover_copies": ["string"],
  "shooting_checklist": ["string"]
}
```

## 风险提示
封面文案同样需要避免夸大承诺和未经证实数据。

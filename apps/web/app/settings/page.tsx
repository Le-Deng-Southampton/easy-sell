import { existsSync } from "node:fs";
import path from "node:path";
import { getAiProviderStatus } from "@content-growth/ai";
import { Badge, Card } from "@content-growth/ui";
import { CheckCircle, CloudCheck, ShieldCheck } from "@phosphor-icons/react/dist/ssr";
import { ModulePage } from "@/components/module-page";

export default function SettingsPage() {
  const aiStatus = getAiProviderStatus();
  const isRealAi = aiStatus.ready && aiStatus.provider === "deepseek-chat";
  const databaseReady = Boolean(process.env.DATABASE_URL);
  const videoReady =
    Boolean(process.env.VIDEO_PROVIDER && process.env.VIDEO_PROVIDER !== "mock") ||
    [path.resolve(process.cwd(), ".tools/ffmpeg/bin/ffmpeg.exe"), path.resolve(process.cwd(), "../../.tools/ffmpeg/bin/ffmpeg.exe")].some(
      existsSync
    );

  return (
    <ModulePage
      title="设置"
      description="只保留日常使用需要确认的连接与服务状态。密钥和数据库由服务端管理，不会显示在这里。"
      status="易捷售 MVP"
    >
      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="min-h-56">
          <div className="flex items-start justify-between gap-4">
            <div className="rounded-xl bg-emerald-400/10 p-3 text-emerald-300">
              <ShieldCheck size={24} weight="duotone" />
            </div>
            <Badge tone="success">安全</Badge>
          </div>
          <h2 className="mt-7 text-lg font-semibold">授权与安全</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            软件授权、生成记录和商品资料统一保存在云端。桌面端不保存 AI 密钥，也不直接连接数据库。
          </p>
        </Card>

        <Card className="min-h-56">
          <div className="flex items-start justify-between gap-4">
            <div className="rounded-xl bg-violet-400/10 p-3 text-violet-300">
              <CloudCheck size={24} weight="duotone" />
            </div>
            <Badge tone={isRealAi && databaseReady ? "success" : "warning"}>
              {isRealAi && databaseReady ? "可用" : "待配置"}
            </Badge>
          </div>
          <h2 className="mt-7 text-lg font-semibold">内容服务</h2>
          <div className="mt-3 space-y-2 text-sm text-slate-600">
            <StatusLine ready={isRealAi} label="DeepSeek 内容生成" />
            <StatusLine ready={databaseReady} label="云端数据保存" />
            <StatusLine ready={videoReady} label="30 秒视频成片" />
          </div>
        </Card>
      </div>
    </ModulePage>
  );
}

function StatusLine({ ready, label }: { ready: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <CheckCircle className={ready ? "text-emerald-400" : "text-slate-600"} size={18} weight={ready ? "fill" : "regular"} />
      <span>{label}</span>
      <span className="ml-auto text-xs text-slate-500">{ready ? "已就绪" : "未完成"}</span>
    </div>
  );
}

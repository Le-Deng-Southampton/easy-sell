import { Badge, Card } from "@content-growth/ui";
import { ModulePage } from "@/components/module-page";

export default function SettingsPage() {
  return (
    <ModulePage title="系统设置" description="集中配置 AI Provider、Video Provider、对象存储、桌面端地址、企业私有化边界和日志策略。">
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">云端服务配置</h2>
          <div className="mt-4 space-y-3 text-sm">
            {["AI_PROVIDER=mock", "VIDEO_PROVIDER=mock", "OBJECT_STORAGE_PROVIDER=local", "REDIS_URL=redis://localhost:6379"].map((item) => (
              <div key={item} className="rounded-md bg-slate-50 p-3 font-mono text-slate-700">
                {item}
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">桌面端策略</h2>
            <Badge tone="success">安全边界</Badge>
          </div>
          <ul className="mt-4 space-y-2 text-sm text-slate-600">
            <li>桌面端加载云端 Web App。</li>
            <li>桌面端不保存 AI Key、支付密钥、数据库连接串。</li>
            <li>桌面端不绕过云端权限、额度和合规检查。</li>
          </ul>
        </Card>
      </div>
    </ModulePage>
  );
}

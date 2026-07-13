import Link from "next/link";
import { Badge, Card } from "@content-growth/ui";
import { ModulePage } from "@/components/module-page";
import { AuthInputError, listCurrentOrganizationMembers } from "@/features/auth/auth-repository";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const teamResult = await loadTeamResult();

  return (
    <ModulePage title="团队空间与权限" description="商用版支持组织空间、成员、角色、资源隔离和套餐席位控制。">
      {!teamResult ? (
        <Card>
          <h2 className="text-lg font-semibold">需要登录</h2>
          <p className="mt-2 text-sm text-slate-600">登录后可查看当前组织的成员、角色和权限边界。</p>
          <Link className="mt-4 inline-flex rounded-md bg-slate-900 px-3 py-2 text-sm text-white" href="/login">
            去登录
          </Link>
        </Card>
      ) : null}

      {teamResult ? (
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">成员角色</h2>
              <p className="mt-1 text-sm text-slate-500">{teamResult.organization.name}</p>
            </div>
            <Badge tone={teamResult.dataSource === "database" ? "success" : "warning"}>
              {teamResult.dataSource === "database" ? "Database" : "Memory"}
            </Badge>
          </div>
          {teamResult.warning ? <div className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800">{teamResult.warning}</div> : null}
          <div className="mt-4 space-y-3">
            {teamResult.members.map((member) => (
              <div key={member.id} className="flex items-center justify-between gap-4 rounded-md border border-slate-200 p-3">
                <div>
                  <div className="font-medium">{member.name}</div>
                  <div className="text-sm text-slate-500">{member.email}</div>
                </div>
                <Badge tone={member.roleName === "Owner" ? "success" : "neutral"}>{member.roleName}</Badge>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">权限边界</h2>
          <ul className="mt-4 space-y-2 text-sm text-slate-600">
            <li>Owner：组织、套餐、后台配置全部权限。</li>
            <li>Admin：团队管理、内容管理、额度查看。</li>
            <li>Editor：商品、竞品、脚本、素材包操作。</li>
            <li>Viewer：只读查看。</li>
          </ul>
        </Card>
      </div>
      ) : null}
    </ModulePage>
  );
}

async function loadTeamResult() {
  try {
    return await listCurrentOrganizationMembers();
  } catch (error) {
    if (error instanceof AuthInputError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

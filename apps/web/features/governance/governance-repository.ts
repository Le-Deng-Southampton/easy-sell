import { prisma } from "@content-growth/database";
import {
  CONSTITUTION_MARKER,
  DAEMONKEY_ADAPTATION,
  PRODUCT_CONSTITUTION,
  readGovernanceMetadata,
  type GovernanceClosureStatus
} from "@content-growth/governance";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";

export interface GovernanceRunView {
  id: string;
  model: string;
  status: string;
  closureStatus: GovernanceClosureStatus | "legacy";
  fingerprint: string | null;
  sourceCount: number;
  feedbackChannel: string | null;
  createdAt: string;
}

export interface GovernanceOverview {
  constitution: string;
  constitutionMarker: string;
  upstream: typeof DAEMONKEY_ADAPTATION;
  metrics: {
    recentRuns: number;
    protectedRuns: number;
    closurePassedRuns: number;
    sourceTraceRefs: number;
    feedbackEvents: number;
    closedJobs: number;
  };
  runs: GovernanceRunView[];
  dataSource: "database" | "runtime";
  warning?: string;
}

export class GovernancePermissionError extends Error {
  constructor(message: string, public status = 403) {
    super(message);
  }
}

export async function getGovernanceOverview(): Promise<GovernanceOverview> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new GovernancePermissionError("请先登录后查看治理诊断。", 401);
  }
  const canRead = context.member.permissions.some((permission) =>
    permission === "admin:manage" || permission === "generation:read" || permission === "generation:write"
  );
  if (!canRead) {
    throw new GovernancePermissionError("当前角色不能查看治理诊断。");
  }

  if (!process.env.DATABASE_URL) {
    return emptyOverview("数据库未配置，当前只能验证运行时产品宪法，暂无集中生成记录。", "runtime");
  }

  try {
    const [generationRuns, feedbackReports, sourceTraceCount, jobs] = await Promise.all([
      prisma.generationRun.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
      prisma.dataReviewReport.findMany({ orderBy: { createdAt: "desc" }, take: 500 }),
      prisma.sourceTrace.count(),
      prisma.jobRun.findMany({ orderBy: { createdAt: "desc" }, take: 100 })
    ]);
    const runs = generationRuns.map((run): GovernanceRunView => {
      const metadata = readGovernanceMetadata(run.outputJson);
      return {
        id: run.id,
        model: run.model,
        status: run.status,
        closureStatus: metadata?.closure.status ?? "legacy",
        fingerprint: metadata?.provenance.fingerprint ?? null,
        sourceCount: metadata?.provenance.traceRefs.length ?? 0,
        feedbackChannel: metadata?.closure.feedbackChannel ?? null,
        createdAt: run.createdAt.toISOString()
      };
    });
    const feedbackEvents = feedbackReports.filter((report) => readRecord(report.metricsJson).kind === "content_direction_feedback").length;
    const metadataTraceRefs = runs.reduce((sum, run) => sum + run.sourceCount, 0);
    return {
      constitution: PRODUCT_CONSTITUTION,
      constitutionMarker: CONSTITUTION_MARKER,
      upstream: DAEMONKEY_ADAPTATION,
      metrics: {
        recentRuns: runs.length,
        protectedRuns: runs.filter((run) => run.closureStatus !== "legacy").length,
        closurePassedRuns: runs.filter((run) => run.closureStatus === "passed").length,
        sourceTraceRefs: sourceTraceCount + metadataTraceRefs,
        feedbackEvents,
        closedJobs: jobs.filter((job) => ["succeeded", "failed", "cancelled"].includes(job.status) && Boolean(job.finishedAt)).length
      },
      runs,
      dataSource: "database"
    };
  } catch (error) {
    console.warn("[governance] Database diagnostics unavailable.", error);
    return emptyOverview("数据库治理诊断读取失败，已降级为运行时宪法检查。", "runtime");
  }
}

function emptyOverview(warning: string, dataSource: "runtime"): GovernanceOverview {
  return {
    constitution: PRODUCT_CONSTITUTION,
    constitutionMarker: CONSTITUTION_MARKER,
    upstream: DAEMONKEY_ADAPTATION,
    metrics: {
      recentRuns: 0,
      protectedRuns: 0,
      closurePassedRuns: 0,
      sourceTraceRefs: 0,
      feedbackEvents: 0,
      closedJobs: 0
    },
    runs: [],
    dataSource,
    warning
  };
}

function readRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

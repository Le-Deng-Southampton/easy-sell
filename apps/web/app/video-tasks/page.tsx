import { ModulePage } from "@/components/module-page";
import { listAssetPackages } from "@/features/packages/package-repository";
import { listVideoScripts } from "@/features/scripts/script-repository";
import { listVideoTasks, type VideoTaskListResult } from "@/features/video-tasks/video-task-repository";
import { VideoTasksClient } from "./video-tasks-client";

export const dynamic = "force-dynamic";

export default async function VideoTasksPage() {
  const [scriptResult, packageResult] = await Promise.all([listVideoScripts(), listAssetPackages()]);
  const taskResult = await listVideoTasks().catch((error: unknown) => {
    const fallback: VideoTaskListResult = {
      tasks: [],
      dataSource: "memory",
      warning: error instanceof Error ? error.message : "视频任务历史读取失败。"
    };
    return fallback;
  });

  return (
    <ModulePage
      title="视频 Provider 任务"
      description="统一提交图文/脚本转视频、数字人口播和自动剪辑任务，保留云端 Provider Adapter 边界。"
    >
      <VideoTasksClient
        initialScripts={scriptResult.scripts}
        initialPackages={packageResult.packages}
        initialTasks={taskResult.tasks}
        initialDataSource={taskResult.dataSource}
        initialWarning={taskResult.warning ?? scriptResult.warning ?? packageResult.warning}
      />
    </ModulePage>
  );
}

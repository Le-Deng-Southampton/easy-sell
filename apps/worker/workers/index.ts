import { Worker } from "bullmq";
import { connection } from "../queues/index";
import { processAiGeneration } from "../processors/ai-generation";
import { processCompliance } from "../processors/compliance";
import { processVideoProvider } from "../processors/video-provider";

const workerOptions = { connection };

const workers = [
  new Worker("ai-generation", async (job) => processAiGeneration(job.data), workerOptions),
  new Worker("compliance", async (job) => processCompliance(job.data), workerOptions),
  new Worker("video-provider", async (job) => processVideoProvider(job.data), workerOptions),
  new Worker("batch-generation", async (job) => ({ status: "queued", batch: job.data }), workerOptions),
  new Worker("export", async (job) => ({ status: "exported", packageId: job.data.packageId }), workerOptions),
  new Worker("notification", async (job) => ({ status: "sent", payload: job.data }), workerOptions)
];

for (const worker of workers) {
  worker.on("completed", (job) => {
    console.log(`[worker] ${job.queueName}:${job.id} completed`);
  });
  worker.on("failed", (job, error) => {
    console.error(`[worker] ${job?.queueName}:${job?.id} failed`, error);
  });
}

console.log("[worker] BullMQ workers started");

import { Queue } from "bullmq";

const redisUrl = new URL(process.env.REDIS_URL ?? "redis://localhost:6379");

export const connection = {
  host: redisUrl.hostname,
  port: Number(redisUrl.port || 6379),
  username: redisUrl.username || undefined,
  password: redisUrl.password || undefined
};

export const queues = {
  aiGeneration: new Queue("ai-generation", { connection }),
  compliance: new Queue("compliance", { connection }),
  batchGeneration: new Queue("batch-generation", { connection }),
  export: new Queue("export", { connection }),
  videoProvider: new Queue("video-provider", { connection }),
  notification: new Queue("notification", { connection })
};

export type QueueName = keyof typeof queues;

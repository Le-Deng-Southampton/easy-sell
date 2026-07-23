import type {
  ProductFeedbackDirection,
  ProductFeedbackRecord,
  ProductFeedbackSignal,
  ProductFeedbackSnapshot,
  ProductFeedbackSummary
} from "@content-growth/types";

export interface NormalizedProductFeedbackInput {
  batchId: string;
  itemIndex: number;
  signal: ProductFeedbackSignal;
  note: string;
}

export function normalizeProductFeedbackInput(input: {
  batchId?: unknown;
  itemIndex?: unknown;
  signal?: unknown;
  note?: unknown;
}): NormalizedProductFeedbackInput {
  const batchId = readString(input.batchId);
  const itemIndex = Number(input.itemIndex);
  if (!batchId) {
    throw new Error("batchId is required.");
  }
  if (!Number.isInteger(itemIndex) || itemIndex < 0 || itemIndex > 99) {
    throw new Error("itemIndex must be an integer between 0 and 99.");
  }
  if (input.signal !== "prefer" && input.signal !== "avoid" && input.signal !== "clear") {
    throw new Error("signal must be prefer, avoid or clear.");
  }
  const note = readString(input.note);
  if (note.length > 200) {
    throw new Error("note must be at most 200 characters.");
  }
  return { batchId, itemIndex, signal: input.signal, note };
}

export function buildProductFeedbackRecord(input: {
  id: string;
  productId: string;
  signal: ProductFeedbackSignal;
  note: string;
  snapshot: ProductFeedbackSnapshot;
  createdAt: Date;
}): ProductFeedbackRecord {
  return {
    id: input.id,
    productId: input.productId,
    signal: input.signal,
    note: input.note,
    snapshot: input.snapshot,
    createdAt: input.createdAt.toISOString()
  };
}

export function summarizeProductFeedback(records: ProductFeedbackRecord[]): ProductFeedbackSummary {
  const latest = new Map<string, ProductFeedbackRecord>();
  for (const record of [...records].sort(sortNewestFirst)) {
    const key = `${record.snapshot.batchId}:${record.snapshot.itemIndex}`;
    if (!latest.has(key)) {
      latest.set(key, record);
    }
  }

  const preferredDirections: ProductFeedbackDirection[] = [];
  const avoidedDirections: ProductFeedbackDirection[] = [];
  for (const record of latest.values()) {
    const direction = { angle: record.snapshot.angle, note: record.note };
    if (record.signal === "prefer") {
      preferredDirections.push(direction);
    } else if (record.signal === "avoid") {
      avoidedDirections.push(direction);
    }
  }

  return {
    activeCount: preferredDirections.length + avoidedDirections.length,
    preferCount: preferredDirections.length,
    avoidCount: avoidedDirections.length,
    preferredDirections: dedupeDirections(preferredDirections).slice(0, 8),
    avoidedDirections: dedupeDirections(avoidedDirections).slice(0, 8)
  };
}

export function buildProductFeedbackPromptContext(summary: ProductFeedbackSummary): Record<string, unknown> {
  const priorityFeedback = [
    ...summary.avoidedDirections.map((direction) => ({ priority: "high", signal: "avoid", ...direction })),
    ...summary.preferredDirections.map((direction) => ({ priority: "normal", signal: "prefer", ...direction }))
  ].slice(0, 12);
  return {
    signals_used: summary.preferredDirections.length + summary.avoidedDirections.length,
    preferred_directions: summary.preferredDirections,
    avoided_directions: summary.avoidedDirections,
    priority_feedback: priorityFeedback,
    negative_signal_count: summary.avoidCount,
    guidance: [
      "优先延展用户明确偏好的内容方向，但必须生成新的原创表达。",
      "避免重复用户明确减少的方向；如无法避免，应改变切入角度并说明原因。",
      "反馈只影响创作偏好，不得覆盖商品事实、合规规则或授权数据边界。"
    ]
  };
}

function dedupeDirections(directions: ProductFeedbackDirection[]): ProductFeedbackDirection[] {
  const seen = new Set<string>();
  return directions.filter((direction) => {
    const key = direction.angle.trim().toLowerCase();
    if (!key || seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function sortNewestFirst(left: ProductFeedbackRecord, right: ProductFeedbackRecord): number {
  return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

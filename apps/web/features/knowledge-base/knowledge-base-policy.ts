import type { KnowledgeBaseStatus, PrivateKnowledgeBaseRecord } from "@content-growth/types";

export interface NormalizedKnowledgeBaseInput {
  name: string;
  indexRef: string | null;
  status: KnowledgeBaseStatus;
}

export interface BuildKnowledgeBaseRecordInput {
  id: string;
  orgId: string;
  name: string;
  indexRef: string | null;
  status: KnowledgeBaseStatus;
  createdAt: Date;
}

export function normalizeKnowledgeBaseInput(input: {
  name?: unknown;
  indexRef?: unknown;
  status?: unknown;
}): NormalizedKnowledgeBaseInput {
  const name = readString(input.name);
  if (!name) {
    throw new Error("Knowledge base name is required.");
  }
  return {
    name,
    indexRef: readString(input.indexRef) || null,
    status: normalizeStatus(input.status)
  };
}

export function buildKnowledgeBaseRecord(input: BuildKnowledgeBaseRecordInput): PrivateKnowledgeBaseRecord {
  return {
    id: input.id,
    orgId: input.orgId,
    name: input.name,
    indexRef: input.indexRef,
    status: input.status,
    createdAt: input.createdAt.toISOString()
  };
}

function normalizeStatus(value: unknown): KnowledgeBaseStatus {
  if (value === undefined || value === null || value === "") {
    return "inactive";
  }
  if (value === "inactive" || value === "indexing" || value === "ready" || value === "error") {
    return value;
  }
  throw new Error("Unsupported knowledge base status.");
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

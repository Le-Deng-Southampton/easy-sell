export type RoleName = "Owner" | "Admin" | "Editor" | "Viewer";

export type JobStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";

export type GenerationType =
  | "product_analysis"
  | "competitor_breakdown"
  | "content_angle_generation"
  | "script_generation"
  | "shot_plan_generation"
  | "compliance_check"
  | "similarity_check"
  | "rewrite_generation"
  | "batch_generation"
  | "platform_rewrite"
  | "video_generation"
  | "digital_human_generation"
  | "auto_editing";

export type VideoTaskKind = "video_generation" | "digital_human_generation" | "auto_editing";
export type VideoAspectRatio = "9:16" | "1:1" | "16:9";
export type VideoQualityMode = "economy" | "quality";

export interface VideoTaskConfiguration {
  aspectRatio: VideoAspectRatio;
  captions: boolean;
  language: string;
  qualityMode: VideoQualityMode;
  approvalConfirmed: boolean;
}

export type ProductStatus = "draft" | "ready" | "analyzing" | "completed";

export interface ProductSummary {
  id: string;
  name: string;
  category: string;
  price: string;
  audience: string;
  scenario: string;
  status: ProductStatus;
}

export interface ProductSellingPointRecord {
  id: string;
  title: string;
  description: string;
}

export interface ProductAudienceRecord {
  id: string;
  name: string;
  painPoints: string[];
}

export interface ProductScenarioRecord {
  id: string;
  name: string;
  description: string;
}

export interface ProductImageRecord {
  id: string;
  fileUrl: string;
  fileName: string;
  mimeType: string;
  isPrimary: boolean;
  createdAt: string;
}

export type ProductMediaKind = "image" | "video";
export type ProductMediaSource = "user_upload" | "ai_generated";

export interface ProductMediaRecord {
  id: string;
  fileUrl: string;
  fileName: string;
  mimeType: string;
  mediaType: ProductMediaKind;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  source: ProductMediaSource;
  authorizationConfirmed: boolean;
  createdAt: string;
}

export interface ProductDetail extends ProductSummary {
  brandTone: string;
  images: ProductImageRecord[];
  media: ProductMediaRecord[];
  sellingPoints: ProductSellingPointRecord[];
  audiences: ProductAudienceRecord[];
  scenarios: ProductScenarioRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface ProductSellingPointInput {
  title: string;
  description?: string;
}

export interface ProductAudienceInput {
  name: string;
  painPoints?: string[];
}

export interface ProductScenarioInput {
  name: string;
  description?: string;
}

export interface ProductMutationInput {
  name?: string;
  category?: string;
  price?: string;
  brandTone?: string;
  status?: ProductStatus;
  sellingPoints?: ProductSellingPointInput[];
  audiences?: ProductAudienceInput[];
  scenarios?: ProductScenarioInput[];
}

export interface CompetitorMetricRecord {
  likes: number | null;
  comments: number | null;
  shares: number | null;
  notes: string;
}

export interface CompetitorContentRecord {
  title: string;
  speech: string;
  subtitles: string;
  coverCopy: string;
}

export interface CompetitorStructureTagRecord {
  id: string;
  type: string;
  value: string;
  confidence: number | null;
}

export interface CompetitorReferenceRecord {
  id: string;
  productId: string;
  productName: string;
  platform: string;
  sourceUrl: string;
  notes: string;
  content: CompetitorContentRecord;
  metric: CompetitorMetricRecord;
  tags: CompetitorStructureTagRecord[];
  createdAt: string;
}

export interface CompetitorBreakdownRecord {
  id: string;
  referenceId: string;
  productId: string;
  productName: string;
  hookType: string;
  structureSteps: string[];
  sellingPointOrder: string[];
  conversionPattern: string;
  structureTags: string[];
  doNotCopyNotes: string[];
  generationRunId: string | null;
  model: string;
  createdAt: string;
}

export interface CompetitorReferenceInput {
  productId?: string;
  platform?: string;
  sourceUrl?: string;
  notes?: string;
  title?: string;
  speech?: string;
  subtitles?: string;
  coverCopy?: string;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  metricNotes?: string;
  tags?: Array<{
    type?: string;
    value?: string;
    confidence?: number | null;
  }>;
}

export interface ContentAngle {
  id: string;
  title: string;
  reason: string;
  riskNote: string;
  targetAudience?: string;
  shootingScene?: string;
  productId?: string;
  createdAt?: string;
}

export interface ProductAnalysisRecord {
  id: string;
  productId: string;
  productName: string;
  advantages: string[];
  weaknesses: string[];
  buyingReasons: string[];
  customerConcerns: string[];
  opportunities: string[];
  riskNotes: string[];
  angles: ContentAngle[];
  generationRunId: string | null;
  model: string;
  createdAt: string;
}

export interface VideoScriptDraft {
  id: string;
  title: string;
  durationSeconds: 30 | 60 | 90;
  hook: string;
  body: string[];
  cta: string;
}

export interface VideoScriptSectionRecord {
  name: string;
  voiceover: string;
  visualHint: string;
}

export interface VideoScriptRecord {
  id: string;
  productId: string;
  productName: string;
  angleId: string | null;
  angleTitle: string;
  durationSeconds: 30 | 60 | 90;
  title: string;
  hook: string;
  sections: VideoScriptSectionRecord[];
  cta: string;
  riskNotes: string[];
  scriptText: string;
  status: string;
  generationRunId: string | null;
  model: string;
  versionNo: number;
  createdAt: string;
  updatedAt: string;
}

export interface VideoScriptVersionRecord {
  id: string;
  scriptId: string;
  versionNo: number;
  title: string;
  hook: string;
  sections: VideoScriptSectionRecord[];
  cta: string;
  riskNotes: string[];
  generationRunId: string | null;
  model: string;
  createdAt: string;
}

export interface ScriptRewriteInput {
  sourceText?: string;
  rewriteGoal?: string;
}

export interface ScriptRewriteRecord {
  id: string;
  scriptId: string;
  sourceText: string;
  newText: string;
  reason: string;
  changes: string[];
  riskReductionNotes: string[];
  versionNo: number;
  createdAt: string;
}

export type PlatformRewriteTarget = "douyin" | "xhs" | "kuaishou" | "bilibili" | "video-account";

export interface PlatformRewriteVariantRecord {
  platform: PlatformRewriteTarget;
  title: string;
  hook: string;
  body: string[];
  cta: string;
  hashtags: string[];
  notes: string[];
}

export interface PlatformRewriteInput {
  targetPlatforms?: PlatformRewriteTarget[];
  rewriteGoal?: string;
}

export interface PlatformRewriteJobRecord {
  id: string;
  scriptId: string;
  targetPlatforms: PlatformRewriteTarget[];
  status: JobStatus;
  variants: PlatformRewriteVariantRecord[];
  generationRunId: string | null;
  model: string;
  error: string | null;
  createdAt: string;
}

export interface VideoTaskInput {
  type?: VideoTaskKind;
  scriptId?: string;
  packageId?: string;
  provider?: string;
  avatarId?: string;
  aspectRatio?: VideoAspectRatio;
  captions?: boolean;
  language?: string;
  qualityMode?: VideoQualityMode;
  approvalConfirmed?: boolean;
}

export interface VideoTaskRecord {
  id: string;
  type: VideoTaskKind;
  scriptId: string | null;
  packageId: string | null;
  provider: string;
  configuration: VideoTaskConfiguration;
  status: JobStatus;
  outputUrl: string | null;
  error: string | null;
  createdAt: string;
}

export interface VideoRenderQualityCheck {
  id:
    | "duration"
    | "dimensions"
    | "codecs"
    | "authorization"
    | "user_media"
    | "text_compliance"
    | "ai_fill"
    | "audio_track"
    | "subtitle_bounds"
    | "black_frames"
    | "freeze_frames"
    | "visual_diversity"
    | "aigc_metadata";
  label: string;
  passed: boolean;
  detail: string;
}

export interface VideoRenderResult {
  task: VideoTaskRecord;
  checks: VideoRenderQualityCheck[];
  audioMode: "windows_sapi" | "silent";
}

export type KnowledgeBaseStatus = "inactive" | "indexing" | "ready" | "error";

export interface PrivateKnowledgeBaseInput {
  name?: string;
  indexRef?: string | null;
  status?: KnowledgeBaseStatus;
}

export interface PrivateKnowledgeBaseRecord {
  id: string;
  orgId: string;
  name: string;
  indexRef: string | null;
  status: KnowledgeBaseStatus;
  createdAt: string;
}

export interface ShotPlanItemRecord {
  index: number;
  duration: string;
  visual: string;
  action: string;
  voiceover: string;
}

export interface SubtitleBlockRecord {
  id: string;
  startTime: number | null;
  endTime: number | null;
  text: string;
}

export interface CoverCopyRecord {
  id: string;
  text: string;
  style: string;
}

export interface ScriptProductionAssetsRecord {
  scriptId: string;
  shots: ShotPlanItemRecord[];
  subtitles: SubtitleBlockRecord[];
  coverCopies: CoverCopyRecord[];
  shootingChecklist: string[];
  generationRunId: string | null;
  model: string;
  createdAt: string;
}

export interface VideoScriptGenerationInput {
  productId?: string;
  angleId?: string | null;
  durationSeconds?: 30 | 60 | 90;
  platform?: string;
}

export interface ComplianceFinding {
  id: string;
  severity: "low" | "medium" | "high";
  riskType: string;
  matchedText: string;
  suggestion: string;
}

export interface SimilarityCheckRecord {
  id: string;
  sourceId: string;
  targetId: string;
  score: number;
  riskLevel: "low" | "medium" | "high";
  overlappingPhrases: string[];
  rewriteSuggestions: string[];
  createdAt: string;
}

export interface ScriptComplianceCheckRecord {
  scriptId: string;
  findings: ComplianceFinding[];
  similarityChecks: SimilarityCheckRecord[];
  maxSimilarityScore: number;
  status: "passed" | "warning" | "failed";
  createdAt: string;
}

export type CreationJobStatus = "queued" | "running" | "succeeded" | "failed";

export type CreationJobStage =
  | "queued"
  | "script"
  | "production_assets"
  | "compliance"
  | "awaiting_media"
  | "failed";

export interface CreationJobRecord {
  id: string;
  organizationId: string;
  productId: string;
  idempotencyKey: string;
  status: CreationJobStatus;
  stage: CreationJobStage;
  progress: number;
  attempt: number;
  script: VideoScriptRecord | null;
  assets: ScriptProductionAssetsRecord | null;
  compliance: ScriptComplianceCheckRecord | null;
  error: string | null;
  retryable: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AssetPackageItemType =
  | "product"
  | "analysis"
  | "script"
  | "shot_plan"
  | "subtitles"
  | "cover_copies"
  | "shooting_checklist"
  | "compliance";

export interface AssetPackageItemRecord {
  id: string;
  packageId: string;
  type: AssetPackageItemType;
  title: string;
  content: Record<string, unknown>;
  createdAt: string;
}

export interface ExportJobRecord {
  id: string;
  packageId: string;
  status: JobStatus;
  format: "markdown";
  fileUrl: string | null;
  error: string | null;
  createdAt: string;
}

export interface AssetPackageRecord {
  id: string;
  productId: string;
  productName: string;
  scriptId: string | null;
  scriptTitle: string | null;
  name: string;
  status: "draft" | "ready" | "exporting" | "exported" | "failed";
  itemCount: number;
  items: AssetPackageItemRecord[];
  exports: ExportJobRecord[];
  createdAt: string;
}

export interface AssetPackageCreateInput {
  scriptId?: string;
  name?: string;
}

export interface PromptVersionRecord {
  id: string;
  templateId: string;
  version: string;
  content: string;
  filePath: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface PromptTemplateRecord {
  id: string;
  name: string;
  title: string;
  description: string;
  isActive: boolean;
  source: "database" | "file" | "memory";
  latestVersion: string;
  activeVersionId: string | null;
  versions: PromptVersionRecord[];
  createdAt: string;
}

export interface PromptVersionCreateInput {
  version?: string;
  content?: string;
  isActive?: boolean;
}

export interface ModelUsageLogRecord {
  id: string;
  generationRunId: string;
  inputTokens: number;
  outputTokens: number;
  costCents: number;
  model: string;
  createdAt: string;
}

export interface GenerationRunRecord {
  id: string;
  userId: string | null;
  userEmail: string | null;
  promptVersionId: string | null;
  promptName: string | null;
  promptVersion: string | null;
  model: string;
  inputJson: Record<string, unknown>;
  outputJson: Record<string, unknown>;
  status: JobStatus;
  errorMessage: string | null;
  usage: ModelUsageLogRecord[];
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCostCents: number;
  createdAt: string;
}

export interface GenerationRunSummary {
  totalRuns: number;
  succeededRuns: number;
  failedRuns: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCostCents: number;
}

export type BillingActionType =
  | "product_analysis"
  | "competitor_breakdown"
  | "script_generation"
  | "shot_plan_generation"
  | "compliance_check"
  | "package_export"
  | "rewrite_generation"
  | "batch_generation"
  | "platform_rewrite"
  | "video_generation"
  | "digital_human_generation"
  | "auto_editing";

export interface PlanRecord {
  id: string;
  name: string;
  priceCents: number;
  quota: Record<BillingActionType, number>;
  features: Record<string, unknown>;
  isActive: boolean;
  createdAt: string;
}

export interface SubscriptionRecord {
  id: string;
  orgId: string;
  planId: string;
  status: string;
  period: string;
  currentPeriodStartsAt?: string;
  currentPeriodEndsAt?: string | null;
  cancelAtPeriodEnd?: boolean;
  createdAt: string;
}

export type ProductEdition = "commercial" | "free";

export interface QuotaBalanceRecord {
  actionType: BillingActionType;
  label: string;
  limit: number;
  used: number;
  remaining: number;
}

export interface UsageLedgerRecord {
  id: string;
  orgId: string;
  userId: string | null;
  actionType: BillingActionType;
  label: string;
  quantity: number;
  refId: string | null;
  createdAt: string;
}

export interface BillingOverviewRecord {
  edition: ProductEdition;
  organizationId: string;
  organizationName: string;
  currentPlan: PlanRecord;
  subscription: SubscriptionRecord | null;
  availablePlans: PlanRecord[];
  balances: QuotaBalanceRecord[];
  recentUsage: UsageLedgerRecord[];
}

export type CreditPackId = "credits_100" | "credits_500";

export interface CreditPackRecord {
  id: CreditPackId;
  name: string;
  credits: number;
  priceCents: number;
  description: string;
}

export interface CreditTransactionRecord {
  id: string;
  kind: "starter_grant" | "purchase" | "usage";
  credits: number;
  label: string;
  refId: string | null;
  createdAt: string;
}

export interface CreditWalletRecord {
  organizationId: string;
  organizationName: string;
  starterCredits: number;
  purchasedCredits: number;
  usedCredits: number;
  reservedCredits: number;
  remainingCredits: number;
  packs: CreditPackRecord[];
  recentTransactions: CreditTransactionRecord[];
}

export interface CreditOrderRecord {
  id: string;
  organizationId: string;
  packId: CreditPackId;
  credits: number;
  amountCents: number;
  status: "pending" | "paid" | "cancelled";
  provider: string;
  createdAt: string;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  name: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOrganizationRecord {
  id: string;
  name: string;
  ownerId: string;
  ownerEmail: string | null;
  planId: string | null;
  planName: string | null;
  status: string;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FeatureFlagRecord {
  id: string;
  key: string;
  enabled: boolean;
  scope: string;
  config: Record<string, unknown>;
  createdAt: string;
}

export interface SystemSettingRecord {
  id: string;
  key: string;
  value: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface AdminLogRecord {
  id: string;
  adminId: string;
  adminEmail: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  createdAt: string;
}

export interface AdminMetricsRecord {
  users: number;
  activeUsers: number;
  organizations: number;
  activeOrganizations: number;
  enabledFeatureFlags: number;
  systemSettings: number;
  adminLogs: number;
}

export interface AdminOverviewRecord {
  metrics: AdminMetricsRecord;
  users: AdminUserRecord[];
  organizations: AdminOrganizationRecord[];
  featureFlags: FeatureFlagRecord[];
  systemSettings: SystemSettingRecord[];
  adminLogs: AdminLogRecord[];
}

export type TemplateLibraryKind = "category" | "selling-point" | "audience" | "scenario" | "brand-voice";

export interface CategoryTemplateRecord {
  id: string;
  category: string;
  type: string;
  content: Record<string, unknown>;
  isActive: boolean;
  createdAt: string;
}

export interface SellingPointLibraryRecord {
  id: string;
  category: string;
  label: string;
  examples: string[];
  createdAt: string;
}

export interface AudienceLibraryRecord {
  id: string;
  category: string;
  name: string;
  painPoints: string[];
  createdAt: string;
}

export interface ScenarioLibraryRecord {
  id: string;
  category: string;
  name: string;
  examples: string[];
  createdAt: string;
}

export interface BrandVoiceTemplateRecord {
  id: string;
  orgId: string;
  name: string;
  rules: Record<string, unknown>;
  createdAt: string;
}

export interface TemplateLibraryOverview {
  categoryTemplates: CategoryTemplateRecord[];
  sellingPoints: SellingPointLibraryRecord[];
  audiences: AudienceLibraryRecord[];
  scenarios: ScenarioLibraryRecord[];
  brandVoices: BrandVoiceTemplateRecord[];
}

export interface TemplateLibraryMutationInput {
  kind?: TemplateLibraryKind;
  category?: string;
  type?: string;
  label?: string;
  name?: string;
  content?: Record<string, unknown>;
  rules?: Record<string, unknown>;
  examples?: string[] | string;
  painPoints?: string[] | string;
  isActive?: boolean;
}

export interface BatchGenerationInput {
  productId?: string;
  generationCount?: number;
  durationOptions?: Array<30 | 60 | 90>;
  platform?: string;
}

export interface BatchGenerationItemRecord {
  angle: string;
  durationSeconds: 30 | 60 | 90;
  scriptBrief: string;
  scriptId: string | null;
  scriptTitle: string | null;
  assetTaskStatus: JobStatus;
}

export interface BatchGenerationRunRecord {
  id: string;
  productId: string;
  productName: string;
  status: JobStatus;
  generationRunId: string | null;
  model: string;
  itemCount: number;
  items: BatchGenerationItemRecord[];
  feedbackSignalsUsed: number;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  error: string | null;
}

export type ProductFeedbackSignal = "prefer" | "avoid" | "clear";

export interface ProductFeedbackInput {
  batchId?: string;
  itemIndex?: number;
  signal?: ProductFeedbackSignal;
  note?: string;
}

export interface ProductFeedbackSnapshot {
  batchId: string;
  generationRunId: string | null;
  itemIndex: number;
  angle: string;
  scriptBrief: string;
  scriptId: string | null;
  scriptTitle: string | null;
}

export interface ProductFeedbackRecord {
  id: string;
  productId: string;
  signal: ProductFeedbackSignal;
  note: string;
  snapshot: ProductFeedbackSnapshot;
  createdAt: string;
}

export interface ProductFeedbackDirection {
  angle: string;
  note: string;
}

export interface ProductFeedbackSummary {
  activeCount: number;
  preferCount: number;
  avoidCount: number;
  preferredDirections: ProductFeedbackDirection[];
  avoidedDirections: ProductFeedbackDirection[];
}

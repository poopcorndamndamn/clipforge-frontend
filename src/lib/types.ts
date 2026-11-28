import type { components } from "./api-types";

type S = components["schemas"];

export type Me = S["MeOut"];
export type User = S["UserOut"];
export type Workspace = S["WorkspaceOut"];
export type WorkspaceContext = S["WorkspaceContextOut"];
export type Role = S["MeOut"]["memberships"][number]["role"];
export type Member = S["MemberOut"];
export type ApiKey = S["ApiKeyOut"];
export type ApiKeyCreated = S["ApiKeyCreated"];
export type Project = S["ProjectOut"];
export type Asset = S["AssetOut"];
export type Job = S["JobOut"];
export type Scene = S["SceneOut"];
export type Segment = S["SegmentOut"];
export type Transcript = S["TranscriptOut"];
export type Clip = S["ClipOut"];
export type Preset = S["PresetOut"];
export type Export = S["ExportOut"];
export type ApprovalEvent = S["ApprovalEventOut"];
export type RightsHolder = S["HolderOut"];
export type Distributor = S["DistributorOut"];
export type Licence = S["LicenceOut"];
export type LicenceDetail = S["LicenceDetailOut"];
export type Evidence = S["EvidenceOut"];
export type Decision = S["DecisionOut"];
export type DistributionRecord = S["DistributionRecordOut"];
export type Integration = S["IntegrationOut"];
export type Notification = S["NotificationOut"];
export type AuditEntry = S["AuditOut"];
export type UseCode = NonNullable<S["LicenceIn"]["permitted_uses"]>[number];
export type LicenceType = S["LicenceIn"]["licence_type"];
export type SourceType = S["AssetUpdate"]["source_type"];
export type Territory = S["TerritoryIn"];

export type Usage = {
  storage_bytes: number;
  storage_breakdown: { media: number; exports: number; evidence: number };
  storage_quota_gb: number;
  processing_minutes: number;
  processing_quota_minutes: number;
  exports_this_month: number;
  members: number;
  plan: string;
};

export type Dashboard = {
  counts: {
    projects: number;
    assets: number;
    clips: number;
    suggested_moments: number;
    exports_approved: number;
    pending_approvals: number;
    suspended_assets: number;
  };
  processing_activity: { date: string; succeeded: number; failed: number }[];
  recent_projects: { id: string; name: string; client_name: string; status: string; asset_count: number; clip_count: number; updated_at: string }[];
  pending_exports: Export[];
  pending_licences: { id: string; reference: string; title: string; created_at: string }[];
  rights_alerts: { severity: "critical" | "warning"; kind: string; title: string; detail: string; href: string; at: string | null }[];
  active_jobs: Job[];
  usage: Usage;
};

export type RightsOverview = {
  active: number;
  pending_review: number;
  draft: number;
  expiring_30d: number;
  expired: number;
  revoked: number;
  suspended_assets: number;
  assets_without_rights: number;
};

export type AnalyticsTotals = { views: number; completions: number; watch_seconds: number; avg_watch_seconds: number; completion_rate: number };
export type Analytics = {
  days: number;
  totals: AnalyticsTotals;
  previous: AnalyticsTotals;
  series: { date: string; views: number; completions: number; watch_hours: number }[];
  platforms: { platform: string; views: number }[];
  countries: { country: string; views: number }[];
  top_exports: { export_id: string; clip_title: string; project_name: string; views: number; avg_watch_seconds: number; completion_rate: number }[];
  projects: { project_id: string; name: string; views: number; watch_hours: number; completion_rate: number }[];
  contains_demo_data: boolean;
  total_events: number;
};

export type Engines = {
  ffmpeg: string;
  transcription: { id: string; label: string; available: boolean; reason: string | null; local: boolean }[];
  scene_detection: { id: string; available: boolean; version: string };
};

export type SearchHit = { type: string; id: string; title: string; subtitle: string; href: string };
export type Country = { code: string; name: string };
export type PipelineStep = { status: "running" | "done" | "skipped" | "failed"; detail: string };

export type Limits = { max_upload_bytes: number; max_video_minutes: number; chunk_size: number; allowed_extensions: string[]; simple_upload_max_bytes: number };
export type UploadSessionInfo = { id: string; project_id: string; filename: string; title: string; size_bytes: number; received_bytes: number; chunk_size: number; status: string; asset_id: string | null };
export type Cue = components["schemas"]["Cue"];
export type Captions = components["schemas"]["CaptionsOut"];
export type Invitation = S["InvitationOut"];
export type InvitationInfo = S["InvitationInfo"];
export type ActivityItem = S["ActivityItem"];

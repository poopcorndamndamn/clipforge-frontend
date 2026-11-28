import {
  BarChart3,
  Clapperboard,
  FolderKanban,
  Library,
  LayoutDashboard,
  Send,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { UseCode, LicenceType, SourceType } from "./types";

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger" | "blue";

export const NAV: { href: string; label: string; icon: LucideIcon; group: "Create" | "Release" | "Workspace"; permission?: string }[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, group: "Create" },
  { href: "/projects", label: "Projects", icon: FolderKanban, group: "Create" },
  { href: "/media", label: "Media Library", icon: Library, group: "Create" },
  { href: "/editor", label: "Clip Editor", icon: Clapperboard, group: "Create" },
  { href: "/rights", label: "Rights & Licences", icon: ShieldCheck, group: "Release" },
  { href: "/distribution", label: "Distribution", icon: Send, group: "Release" },
  { href: "/analytics", label: "Analytics", icon: BarChart3, group: "Release" },
  { href: "/team", label: "Team", icon: Users, group: "Workspace" },
  { href: "/settings", label: "Settings", icon: Settings, group: "Workspace" },
];

export const USE_CODES: { value: UseCode; label: string; hint: string }[] = [
  { value: "social_short_form", label: "Social short-form", hint: "Reels, Shorts, TikTok-style feeds" },
  { value: "promotional", label: "Promotional", hint: "Trailers, teasers, own-channel promotion" },
  { value: "educational", label: "Educational", hint: "Courses, classrooms, non-commercial teaching" },
  { value: "internal_review", label: "Internal review", hint: "Approvals and client review only" },
  { value: "broadcast", label: "Broadcast", hint: "Linear TV and streaming placement" },
  { value: "paid_advertising", label: "Paid advertising", hint: "Paid media placements" },
];
export const labelForUse = (v: string) => USE_CODES.find((u) => u.value === v)?.label ?? v.replace(/_/g, " ");

export const LICENCE_TYPES: { value: LicenceType; label: string }[] = [
  { value: "owned", label: "Owned (first-party)" },
  { value: "exclusive", label: "Exclusive licence" },
  { value: "non_exclusive", label: "Non-exclusive licence" },
  { value: "commissioned", label: "Commissioned work" },
  { value: "public_domain", label: "Public domain" },
  { value: "editorial", label: "Editorial licence" },
];

export const SOURCE_TYPES: { value: NonNullable<SourceType>; label: string }[] = [
  { value: "self_produced", label: "Self-produced" },
  { value: "commissioned", label: "Commissioned" },
  { value: "licensed", label: "Licensed from a third party" },
  { value: "client_supplied", label: "Client-supplied" },
  { value: "public_domain", label: "Public domain" },
];
export const sourceLabel = (v: string) => SOURCE_TYPES.find((s) => s.value === v)?.label ?? v;

export const ASPECTS = [
  { value: "9:16", label: "9:16", sub: "Vertical", ratio: 9 / 16 },
  { value: "4:5", label: "4:5", sub: "Portrait", ratio: 4 / 5 },
  { value: "1:1", label: "1:1", sub: "Square", ratio: 1 },
  { value: "16:9", label: "16:9", sub: "Landscape", ratio: 16 / 9 },
] as const;

export const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  rights_manager: "Rights manager",
  editor: "Editor",
  viewer: "Viewer",
};
export const ROLE_DESCRIPTIONS: Record<string, string> = {
  owner: "Full control including workspace deletion and ownership changes.",
  admin: "Manage team, integrations, API keys and settings. Can approve rights.",
  rights_manager: "Create and approve licences, revoke rights, approve exports and distribution.",
  editor: "Upload and process media, edit clips and request exports.",
  viewer: "Read-only access to projects, media and reports.",
};

export const PROJECT_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: "Active", tone: "success" },
  review: { label: "In review", tone: "blue" },
  archived: { label: "Archived", tone: "neutral" },
};

export const LICENCE_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  pending_review: { label: "Pending approval", tone: "warning" },
  active: { label: "Active", tone: "success" },
  expired: { label: "Expired", tone: "danger" },
  revoked: { label: "Revoked", tone: "danger" },
  rejected: { label: "Rejected", tone: "danger" },
};

export const EXPORT_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  queued: { label: "Queued", tone: "neutral" },
  rendering: { label: "Rendering", tone: "blue" },
  failed: { label: "Failed", tone: "danger" },
  pending_approval: { label: "Pending approval", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  invalidated: { label: "Invalidated", tone: "danger" },
};

export const ASSET_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  uploaded: { label: "Uploaded", tone: "neutral" },
  processing: { label: "Processing", tone: "blue" },
  ready: { label: "Ready", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
};

export const JOB_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  queued: { label: "Queued", tone: "neutral" },
  running: { label: "Running", tone: "blue" },
  succeeded: { label: "Done", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const DISTRIBUTION_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: "Pending", tone: "neutral" },
  delivered: { label: "Delivered", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  recall_required: { label: "Recall required", tone: "danger" },
};

export const STEP_LABELS: Record<string, string> = {
  probe: "Inspect metadata",
  proxy: "Preview proxy",
  thumbnails: "Thumbnails",
  audio: "Extract audio",
  transcribe: "Transcription",
  scenes: "Scene detection",
  suggest: "Suggest moments",
};
export const STEP_ORDER = ["probe", "proxy", "thumbnails", "audio", "transcribe", "scenes", "suggest"];

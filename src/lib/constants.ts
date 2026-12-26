import { CalendarClock, Clapperboard, Download, FolderKanban, KeyRound, LayoutDashboard, Library, Settings, type LucideIcon } from "lucide-react";

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger" | "blue";

export const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/media", label: "Media Library", icon: Library },
  { href: "/editor", label: "Clip Editor", icon: Clapperboard },
  { href: "/exports", label: "Exports", icon: Download },
  { href: "/planner", label: "Post planner", icon: CalendarClock },
  { href: "/agents", label: "Agents", icon: KeyRound },
  { href: "/settings", label: "Settings", icon: Settings },
];

export const ASPECTS = [
  { value: "9:16", label: "9:16", sub: "Vertical", ratio: 9 / 16 },
  { value: "4:5", label: "4:5", sub: "Portrait", ratio: 4 / 5 },
  { value: "1:1", label: "1:1", sub: "Square", ratio: 1 },
  { value: "16:9", label: "16:9", sub: "Landscape", ratio: 16 / 9 },
] as const;

export const PROJECT_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: "Active", tone: "success" },
  review: { label: "In review", tone: "blue" },
  archived: { label: "Archived", tone: "neutral" },
};

export const EXPORT_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  queued: { label: "Queued", tone: "neutral" },
  rendering: { label: "Rendering", tone: "blue" },
  ready: { label: "Ready", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
};

export const ASSET_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  uploaded: { label: "Uploaded", tone: "neutral" },
  importing: { label: "Downloading", tone: "blue" },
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

import type { components } from "./api-types";

type S = components["schemas"];

export type Me = S["MeOut"];
export type User = S["UserOut"];
export type Project = S["ProjectOut"];
export type Asset = S["AssetOut"];
export type Job = S["JobOut"];
export type ImportResult = S["ImportOut"];
export type Scene = S["SceneOut"];
export type Segment = S["SegmentOut"];
export type Transcript = S["TranscriptOut"];
export type Clip = S["ClipOut"];
export type Preset = S["PresetOut"];
export type Export = S["ExportOut"];
export type Notification = S["NotificationOut"];

export type Usage = {
  storage_bytes: number;
  storage_breakdown: { media: number; exports: number };
  processing_minutes: number;
  exports_this_month: number;
};

export type Dashboard = {
  counts: {
    projects: number;
    assets: number;
    clips: number;
    suggested_moments: number;
    exports_ready: number;
  };
  processing_activity: { date: string; succeeded: number; failed: number }[];
  recent_projects: { id: string; name: string; client_name: string; status: string; asset_count: number; clip_count: number; updated_at: string }[];
  recent_exports: Export[];
  active_jobs: Job[];
  usage: Usage;
};

export type Engines = {
  ffmpeg: string;
  transcription: { id: string; label: string; available: boolean; reason: string | null; local: boolean }[];
  scene_detection: { id: string; available: boolean; version: string };
  gpu: {
    probing: boolean;
    mode?: string;
    encoder?: string | null;
    encoder_note?: string;
    whisper_device?: string;
    whisper_compute?: string;
    whisper_note?: string;
    gpu_name?: string | null;
    vram_mb?: number | null;
  };
};

export type SearchHit = { type: string; id: string; title: string; subtitle: string; href: string };
export type PipelineStep = { status: "running" | "done" | "skipped" | "failed"; detail: string };

export type Limits = { max_upload_bytes: number; max_video_minutes: number; chunk_size: number; allowed_extensions: string[]; simple_upload_max_bytes: number };
export type UploadSessionInfo = { id: string; project_id: string; filename: string; title: string; size_bytes: number; received_bytes: number; chunk_size: number; status: string; asset_id: string | null };
export type Cue = components["schemas"]["Cue"];
export type Captions = components["schemas"]["CaptionsOut"];
export type ActivityItem = S["ActivityItem"];

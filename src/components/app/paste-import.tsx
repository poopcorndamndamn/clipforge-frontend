"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { UploadDialog } from "@/components/app/upload-dialog";
import { api, errorMessage } from "@/lib/api";
import { canonicalYoutubeUrl, detectImportLink, isEditable, startLinkImport } from "@/lib/import-link";
import { canImportOnDevice, importYoutubeOnDevice } from "@/lib/local/device-import";
import { useLocalWork } from "@/lib/local/work";
import { useSession } from "@/lib/session";
import type { Project } from "@/lib/types";

/** Where a pasted link should go: the project being viewed, else the most recently used active project. */
async function targetProject(): Promise<string | null> {
  const m = window.location.pathname.match(/^\/projects\/([^/]+)/);
  if (m) return m[1]!;
  const projects = await api.get<Project[]>("/projects");
  return projects.find((p) => p.status !== "archived")?.id ?? null;
}

/**
 * Paste a YouTube or Google Drive link anywhere in the app (not into a text box) and the video is downloaded and put to
 * work. A YouTube link goes through the helper on this computer when it is running (fast: nothing is uploaded, the video is
 * analysed right here). Without the helper a YouTube link opens the upload window, which offers to install it before anything
 * is sent to the server. A Google Drive link opens on its page while the server fetches it, then it is processed automatically.
 */
export function PasteImport() {
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useSession();
  const work = useLocalWork();
  const [inDialog, setInDialog] = useState<{ link: string; projectId?: string } | null>(null);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isEditable(e.target) || isEditable(document.activeElement)) return;
      if (document.querySelector('[role="dialog"]')) return; // never start something behind an open window
      const link = detectImportLink(e.clipboardData?.getData("text") ?? "");
      if (!link) return;
      e.preventDefault();
      void (async () => {
        if (canonicalYoutubeUrl(link.url) && !(await canImportOnDevice(link.url))) {
          setInDialog({ link: link.url, projectId: window.location.pathname.match(/^\/projects\/([^/]+)/)?.[1] });
          return;
        }
        const toastId = toast.loading(`Importing from ${link.label}…`);
        try {
          const projectId = await targetProject();
          if (!projectId) throw new Error("Create a project first, then paste the link again.");
          if (await canImportOnDevice(link.url)) {
            const video = await importYoutubeOnDevice(link.url, projectId, {
              onProgress: (fraction, message) => toast.loading(`${message} (${Math.round(fraction * 100)}%)`, { id: toastId }),
            });
            await qc.invalidateQueries({ queryKey: ["u", user.id] });
            work.startAnalysis(video.asset, video.src, video.probe);
            toast.success("Downloaded on this computer. Finding the best moments now.", { id: toastId });
            router.push(`/media/${video.asset.id}`);
            return;
          }
          const res = await startLinkImport(link.url, projectId);
          await qc.invalidateQueries({ queryKey: ["u", user.id] });
          toast.success(`Downloading from ${link.label}. It starts processing when it arrives.`, { id: toastId });
          router.push(`/media/${res.asset.id}`);
        } catch (err) {
          toast.error(errorMessage(err), { id: toastId });
        }
      })();
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [qc, router, user.id, work]);

  if (!inDialog) return null;
  return <UploadDialog open onOpenChange={(open) => !open && setInDialog(null)} initialLink={inDialog.link} projectId={inDialog.projectId} />;
}

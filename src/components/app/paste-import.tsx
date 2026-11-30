"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { detectImportLink, isEditable, startLinkImport } from "@/lib/import-link";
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
 * work: it opens on its page while the server fetches it, then it is processed automatically.
 */
export function PasteImport() {
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useSession();

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isEditable(e.target) || isEditable(document.activeElement)) return;
      const link = detectImportLink(e.clipboardData?.getData("text") ?? "");
      if (!link) return;
      e.preventDefault();
      void (async () => {
        const toastId = toast.loading(`Importing from ${link.label}…`);
        try {
          const projectId = await targetProject();
          if (!projectId) throw new Error("Create a project first, then paste the link again.");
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
  }, [qc, router, user.id]);

  return null;
}

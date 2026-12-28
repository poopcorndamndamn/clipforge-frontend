"use client";

import { CheckCircle2, Download, Loader2, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { HELPER_DOWNLOAD_URL, watchLocalAccess } from "@/lib/local/helper";
import { cn } from "@/lib/utils";

const NAME = "font-medium text-foreground";

/** How to set the helper up on a Windows PC. The one place this wording lives. */
export function HelperInstallSteps({ className }: { className?: string }) {
  return (
    <ol className={cn("list-decimal space-y-1.5 pl-5 text-left text-[13px] leading-relaxed text-muted", className)}>
      <li>
        Open the downloaded zip and choose <span className={NAME}>Extract all</span>.
      </li>
      <li>
        Double-click <span className={NAME}>Install Hilitr YouTube Helper</span>. If Windows says <span className={NAME}>Windows protected your PC</span>, click <span className={NAME}>More info</span>, then{" "}
        <span className={NAME}>Run anyway</span>.
      </li>
      <li>
        Wait a few minutes until the window says <span className={NAME}>Done</span>. If your browser asks to let this site reach devices on your network,
        click <span className={NAME}>Allow</span>.
      </li>
    </ol>
  );
}

/** The download button, the steps and the line that says whether the helper has shown up yet. */
export function HelperInstall({ status, foundMessage, onDownload }: { status: "idle" | "waiting" | "found"; foundMessage: string; onDownload: () => void }) {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => watchLocalAccess(setBlocked), []);
  const showBlocked = blocked && status !== "found";
  return (
    <div>
      {status !== "found" && (
        <>
          <Button asChild variant="primary">
            <a href={HELPER_DOWNLOAD_URL} download onClick={onDownload}>
              <Download aria-hidden /> Download the helper
            </a>
          </Button>
          <HelperInstallSteps className="mt-3" />
        </>
      )}
      {/* Always in the page, so screen readers hear the text when it changes. */}
      <p role="status" aria-live="polite" className={cn("flex items-start gap-2 text-left text-[12.5px] leading-relaxed", status === "waiting" && "mt-3 text-muted", showBlocked && "mt-3 text-warning", status === "found" && "mt-2 text-foreground")}>
        {showBlocked && (
          <>
            <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            Your browser is blocking this site from reaching the helper, even if it is installed. Click the icon at the left of the address bar, open Site settings, set &quot;Apps on device&quot; or
            &quot;Local network access&quot; to Allow, then reload this page.
          </>
        )}
        {status === "waiting" && !blocked && (
          <>
            <Loader2 aria-hidden className="mt-0.5 size-4 shrink-0 animate-spin motion-reduce:animate-none" />
            Waiting for the helper. Checking every few seconds, so keep this page open.
          </>
        )}
        {status === "found" && (
          <>
            <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
            {foundMessage}
          </>
        )}
      </p>
    </div>
  );
}

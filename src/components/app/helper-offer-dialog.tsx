"use client";

import { Cpu } from "lucide-react";
import Link from "next/link";
import { HelperInstall } from "@/components/app/helper-install";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Shown each time a video's page says YouTube refused our server, until the on-device helper answers on this computer. */
export function HelperOfferDialog({
  open,
  onOpenChange,
  status,
  onDownload,
  onImport,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  status: "idle" | "waiting" | "found";
  onDownload: () => void;
  onImport: () => void;
}) {
  const found = status === "found";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{found ? "The download helper is ready" : "Our server couldn't get this from YouTube"}</DialogTitle>
          <DialogDescription>
            {found ? "Import the same link again, this time on your own computer." : "A free, optional helper downloads it on your PC instead. You set it up once and can uninstall it at any time."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <HelperInstall status={status} foundMessage="Helper found on this computer." onDownload={onDownload} />
          {!found && <p className="text-[12.5px] leading-relaxed text-muted">Your own video? You can skip this: close this window, save the file from YouTube and add it here.</p>}
        </DialogBody>
        <DialogFooter className="flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/local-helper" target="_blank" className="text-[12.5px] text-muted underline hover:text-foreground">
            How it works
          </Link>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {found ? "Close" : "Not now"}
            </Button>
            {found && (
              <Button variant="primary" onClick={() => (onOpenChange(false), onImport())}>
                <Cpu aria-hidden /> Import on this computer
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

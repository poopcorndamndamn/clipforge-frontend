"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Shown once a YouTube import has actually failed because YouTube refused our server. Offers the opt-in on-device helper. */
export function HelperOfferDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>YouTube blocked this from our server</DialogTitle>
          <DialogDescription>A free, optional program fixes this for every future YouTube import on this computer.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-2.5">
          <ul className="space-y-2 text-[13.5px] leading-relaxed text-muted">
            <li>YouTube accepts downloads from a normal computer but refuses our server. This runs the download on your own connection instead, so it isn&apos;t blocked.</li>
            <li>Downloads go straight from YouTube to this computer, never through our server.</li>
            <li>Entirely optional, free, and removable anytime — nothing else about Hilitr changes.</li>
            <li>Your own video? You can skip this: close this window, download it from YouTube with the steps shown there, and add the file.</li>
          </ul>
        </DialogBody>
        <DialogFooter className="flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/local-helper" target="_blank" className="text-[12.5px] text-muted underline hover:text-foreground">
            How it works
          </Link>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Not now
            </Button>
            <Button asChild variant="primary" onClick={() => onOpenChange(false)}>
              <a href="/downloads/hilitr-youtube-helper.zip" download>
                <Download /> Download helper
              </a>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

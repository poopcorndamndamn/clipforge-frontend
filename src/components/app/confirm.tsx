"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/form";

type Options = {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  tone?: "default" | "danger";
  /** Ask for a written reason (e.g. before deleting something). Resolved value is the reason text. */
  reasonLabel?: string;
  reasonRequired?: boolean;
};
type Resolver = (v: { confirmed: boolean; reason: string }) => void;

const Ctx = createContext<(o: Options) => Promise<{ confirmed: boolean; reason: string }>>(async () => ({ confirmed: false, reason: "" }));
export const useConfirm = () => useContext(Ctx);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<Options | null>(null);
  const [reason, setReason] = useState("");
  const resolver = useRef<Resolver | null>(null);

  const confirm = useCallback((o: Options) => {
    setReason("");
    setOpts(o);
    return new Promise<{ confirmed: boolean; reason: string }>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (confirmed: boolean) => {
    resolver.current?.({ confirmed, reason: reason.trim() });
    resolver.current = null;
    setOpts(null);
  };
  const needsReason = !!opts?.reasonLabel;
  const blocked = needsReason && opts?.reasonRequired !== false && reason.trim().length < 5;

  return (
    <Ctx.Provider value={confirm}>
      {children}
      <Dialog open={!!opts} onOpenChange={(o) => !o && close(false)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{opts?.title}</DialogTitle>
            {opts?.description && <DialogDescription>{opts.description}</DialogDescription>}
          </DialogHeader>
          {needsReason && (
            <DialogBody>
              <label htmlFor="confirm-reason" className="mb-1.5 block text-[13px] font-medium">
                {opts?.reasonLabel}
              </label>
              <Textarea id="confirm-reason" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus placeholder="At least 5 characters" />
            </DialogBody>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button variant={opts?.tone === "danger" ? "danger" : "primary"} disabled={blocked} onClick={() => close(true)}>
              {opts?.confirmLabel ?? "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}

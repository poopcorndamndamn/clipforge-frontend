"use client";

import { ImageUp, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Panel, PanelHeader } from "@/components/app/page-bits";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { api } from "@/lib/api";
import { useApiMutation, useApiQuery } from "@/lib/session";

type Brand = { accent: string | null; has_logo: boolean; logo_corner: "tl" | "tr" | "bl" | "br"; logo_size: number };

/** One look for every clip: a caption highlight colour and a logo in a corner. Used by on-device and server renders alike. */
export function BrandSettings() {
  const q = useApiQuery<Brand>(["brand"], "/brand");
  const [accent, setAccent] = useState<string | null | undefined>(undefined);
  const [corner, setCorner] = useState<Brand["logo_corner"] | undefined>(undefined);
  const [size, setSize] = useState<number | undefined>(undefined);
  const file = useRef<HTMLInputElement>(null);
  const brand = q.data;
  const cur = { accent: accent === undefined ? (brand?.accent ?? null) : accent, corner: corner ?? brand?.logo_corner ?? "tr", size: size ?? brand?.logo_size ?? 0.16 };
  const save = useApiMutation<void, Brand>(() => api.put<Brand>("/brand", { accent: cur.accent, logo_corner: cur.corner, logo_size: cur.size }), { success: "Brand kit saved", invalidate: [["brand"]] });
  const upload = useApiMutation<File, Brand>(
    (f) => {
      const form = new FormData();
      form.append("file", f);
      return api.upload<Brand>("/brand/logo", form);
    },
    { success: "Logo saved", invalidate: [["brand"]] },
  );
  const remove = useApiMutation<void, Brand>(() => api.del<Brand>("/brand/logo"), { success: "Logo removed", invalidate: [["brand"]] });

  return (
    <Panel>
      <PanelHeader title="Brand kit" description="Applied to every clip you render: your colour on the highlighted caption word and your logo in a corner." />
      <div className="grid gap-5 p-5 sm:grid-cols-2">
        <Field label="Caption highlight colour" htmlFor="brand-accent" hint="Replaces the style's yellow or green. A colour you pick for a single clip still wins.">
          <div className="flex items-center gap-2">
            <input id="brand-accent" type="color" value={cur.accent ?? "#ffd60a"} onChange={(e) => setAccent(e.target.value)} className="h-9 w-14 cursor-pointer rounded-md border border-border bg-surface-2 p-1" />
            <Button variant="ghost" size="sm" onClick={() => setAccent(null)} disabled={!cur.accent}>
              Use the style colours
            </Button>
          </div>
        </Field>
        <Field label="Logo" htmlFor="brand-logo" hint="PNG, JPEG or WebP, up to 2 MB. A transparent PNG looks best.">
          <div className="flex items-center gap-3">
            {brand?.has_logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/brand/logo?v=${brand.logo_size}`} alt="Your logo" className="h-10 max-w-24 rounded border border-border bg-surface-3 object-contain p-1" />
            ) : (
              <span className="text-xs text-muted">No logo yet</span>
            )}
            <input
              ref={file}
              id="brand-logo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload.mutate(f);
                e.target.value = "";
              }}
            />
            <Button variant="secondary" size="sm" loading={upload.isPending} onClick={() => file.current?.click()}>
              <ImageUp /> {brand?.has_logo ? "Replace" : "Upload"}
            </Button>
            {brand?.has_logo && (
              <Button variant="ghost" size="sm" loading={remove.isPending} onClick={() => remove.mutate()} aria-label="Remove logo">
                <Trash2 />
              </Button>
            )}
          </div>
        </Field>
        <Field label="Logo corner" htmlFor="brand-corner">
          <Select value={cur.corner} onValueChange={(v) => setCorner(v as Brand["logo_corner"])}>
            <SelectTrigger id="brand-corner">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="tr">Top right</SelectItem>
              <SelectItem value="tl">Top left</SelectItem>
              <SelectItem value="br">Bottom right</SelectItem>
              <SelectItem value="bl">Bottom left</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label={`Logo size: ${Math.round(cur.size * 100)}% of the width`} htmlFor="brand-size">
          <input id="brand-size" type="range" min={6} max={40} value={Math.round(cur.size * 100)} onChange={(e) => setSize(Number(e.target.value) / 100)} className="w-full accent-[var(--accent)]" />
        </Field>
      </div>
      <div className="flex justify-end border-t border-border px-5 py-3">
        <Button variant="primary" loading={save.isPending} onClick={() => save.mutate()}>
          Save brand kit
        </Button>
      </div>
    </Panel>
  );
}

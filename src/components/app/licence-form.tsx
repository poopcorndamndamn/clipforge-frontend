"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { Globe2, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Checkbox, Switch } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { api } from "@/lib/api";
import { LICENCE_TYPES, USE_CODES } from "@/lib/constants";
import { useSession, useWsMutation, useWsQuery } from "@/lib/session";
import type { Asset, Country, Distributor, LicenceDetail, LicenceType, RightsHolder, UseCode } from "@/lib/types";
import { cn, dayToIso, isoToDay } from "@/lib/utils";

const NONE = "__none";

const schema = z
  .object({
    reference: z.string().trim().min(2, "Enter a reference, e.g. HF-LIC-2025-014").max(80),
    title: z.string().trim().min(2, "Give the licence a short title").max(300),
    licence_type: z.string(),
    rights_holder_id: z.string(),
    distributor_id: z.string(),
    valid_from: z.string(),
    valid_to: z.string(),
    perpetual: z.boolean(),
    derivative_rights: z.boolean(),
    worldwide: z.boolean(),
    territories: z.array(z.string()),
    permitted_uses: z.array(z.string()).min(1, "Allow at least one use"),
    limit_clip: z.boolean(),
    max_clip_duration_s: z.coerce.number().int().min(1).max(36000).optional(),
    attribution_required: z.boolean(),
    attribution_text: z.string().max(300),
    terms_notes: z.string().max(8000),
    asset_ids: z.array(z.string()),
    activate_now: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (!v.perpetual && !v.valid_to) ctx.addIssue({ code: "custom", path: ["valid_to"], message: "Set an expiry date or mark the licence perpetual" });
    if (v.valid_from && v.valid_to && v.valid_to < v.valid_from) ctx.addIssue({ code: "custom", path: ["valid_to"], message: "Expiry must be after the start date" });
    if (!v.worldwide && v.territories.length === 0) ctx.addIssue({ code: "custom", path: ["territories"], message: "Add at least one licensed territory, or mark it worldwide" });
    if (v.limit_clip && !v.max_clip_duration_s) ctx.addIssue({ code: "custom", path: ["max_clip_duration_s"], message: "Enter a duration in seconds" });
  });
type Values = z.infer<typeof schema>;

export function LicenceDialog({
  open,
  onOpenChange,
  licence,
  presetAssetId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  licence?: LicenceDetail;
  presetAssetId?: string;
  onSaved?: (id: string) => void;
}) {
  const { can } = useSession();
  const editing = !!licence;
  const holders = useWsQuery<RightsHolder[]>(["holders"], open ? "/rights-holders" : null);
  const distributors = useWsQuery<Distributor[]>(["distributors"], open ? "/distributors" : null);
  const assets = useWsQuery<Asset[]>(["media", "for-licence"], open ? "/media" : null);
  const countries = useQuery({ queryKey: ["countries"], queryFn: () => api.get<Country[]>("/reference/countries"), staleTime: Infinity });

  const form = useForm<Values>({ resolver: zodResolver(schema) as never, defaultValues: blank(presetAssetId) });
  useEffect(() => {
    if (!open) return;
    form.reset(
      licence
        ? {
            reference: licence.reference,
            title: licence.title,
            licence_type: licence.licence_type,
            rights_holder_id: licence.rights_holder_id ?? NONE,
            distributor_id: licence.distributor_id ?? NONE,
            valid_from: isoToDay(licence.valid_from),
            valid_to: isoToDay(licence.valid_to),
            perpetual: !licence.valid_to,
            derivative_rights: licence.derivative_rights,
            worldwide: licence.worldwide,
            territories: licence.territories.map((t) => t.country_code),
            permitted_uses: licence.permitted_uses,
            limit_clip: !!licence.max_clip_duration_s,
            max_clip_duration_s: licence.max_clip_duration_s ?? undefined,
            attribution_required: licence.attribution_required,
            attribution_text: licence.attribution_text,
            terms_notes: licence.terms_notes,
            asset_ids: licence.assets.map((a) => a.id),
            activate_now: false,
          }
        : blank(presetAssetId),
    );
  }, [open, licence, presetAssetId, form]);

  const v = useWatch({ control: form.control }) as Values;
  const errors = form.formState.errors;
  const [addCode, setAddCode] = useState("");

  const save = useWsMutation<Values, LicenceDetail>(
    (wid, f) => {
      const base = {
        title: f.title,
        licence_type: f.licence_type as LicenceType,
        rights_holder_id: f.rights_holder_id === NONE ? null : f.rights_holder_id,
        distributor_id: f.distributor_id === NONE ? null : f.distributor_id,
        valid_from: f.valid_from ? dayToIso(f.valid_from) : null,
        derivative_rights: f.derivative_rights,
        worldwide: f.worldwide,
        territories: f.territories.map((c) => ({ country_code: c, mode: f.worldwide ? "exclude" : "include" })),
        permitted_uses: f.permitted_uses as UseCode[],
        max_clip_duration_s: f.limit_clip ? (f.max_clip_duration_s ?? null) : null,
        attribution_required: f.attribution_required,
        attribution_text: f.attribution_required ? f.attribution_text : "",
        terms_notes: f.terms_notes,
      };
      const valid_to = f.perpetual ? null : dayToIso(f.valid_to, true);
      if (licence) return api.patch(`/workspaces/${wid}/licences/${licence.id}`, { ...base, valid_to: valid_to ?? undefined, clear_valid_to: f.perpetual });
      return api.post(`/workspaces/${wid}/licences`, { ...base, valid_to, reference: f.reference, asset_ids: f.asset_ids, activate_now: f.activate_now });
    },
    {
      success: (l) => (editing ? "Licence updated" : `Licence ${l.reference} created`),
      onSuccess: (l) => {
        onOpenChange(false);
        onSaved?.(l.id);
      },
    },
  );

  const toggleUse = (u: string, on: boolean) => form.setValue("permitted_uses", on ? [...v.permitted_uses, u] : v.permitted_uses.filter((x) => x !== u), { shouldValidate: true });
  const toggleAsset = (id: string, on: boolean) => form.setValue("asset_ids", on ? [...v.asset_ids, id] : v.asset_ids.filter((x) => x !== id));
  const names = new Map(countries.data?.map((c) => [c.code, c.name]));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <form onSubmit={form.handleSubmit((f) => save.mutate(f))} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${licence.reference}` : "New licence / rights record"}</DialogTitle>
            <DialogDescription>
              {editing && licence.status === "active" ? "This licence is in force. Changes are audited and take effect on the next rights check." : "Third-party licences need evidence and an approval before they can be used."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Reference" htmlFor="l-ref" error={errors.reference?.message}>
                <Input id="l-ref" disabled={editing} placeholder="HF-LIC-2025-014" {...form.register("reference")} aria-invalid={!!errors.reference} />
              </Field>
              <Field label="Type" htmlFor="l-type">
                <Select value={v.licence_type} onValueChange={(x) => form.setValue("licence_type", x)}>
                  <SelectTrigger id="l-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LICENCE_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Title" htmlFor="l-title" error={errors.title?.message} className="md:col-span-2">
                <Input id="l-title" placeholder="What does this licence cover?" {...form.register("title")} aria-invalid={!!errors.title} />
              </Field>
              <Field label="Rights holder (owner)" htmlFor="l-holder">
                <Select value={v.rights_holder_id} onValueChange={(x) => form.setValue("rights_holder_id", x)}>
                  <SelectTrigger id="l-holder">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Not specified</SelectItem>
                    {holders.data?.map((h) => (
                      <SelectItem key={h.id} value={h.id}>
                        {h.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Distributor / licensor" htmlFor="l-dist">
                <Select value={v.distributor_id} onValueChange={(x) => form.setValue("distributor_id", x)}>
                  <SelectTrigger id="l-dist">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>None</SelectItem>
                    {distributors.data?.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Section title="Term">
              <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto]">
                <Field label="Starts" htmlFor="l-from" optional>
                  <Input id="l-from" type="date" {...form.register("valid_from")} />
                </Field>
                <Field label="Expires" htmlFor="l-to" error={errors.valid_to?.message}>
                  <Input id="l-to" type="date" disabled={v.perpetual} {...form.register("valid_to")} aria-invalid={!!errors.valid_to} />
                </Field>
                <label className="flex items-center gap-2 self-end pb-2 text-[13px]">
                  <Checkbox checked={v.perpetual} onCheckedChange={(c) => form.setValue("perpetual", c === true, { shouldValidate: true })} aria-label="Perpetual" /> Perpetual
                </label>
              </div>
            </Section>

            <Section title="Scope" description="Exports are blocked unless every one of these allows the intended use.">
              <div className="space-y-4">
                <Row label="Derivative rights" hint="Required to cut clips, reframe, add captions or otherwise edit the footage.">
                  <Switch checked={v.derivative_rights} onCheckedChange={(c) => form.setValue("derivative_rights", c)} aria-label="Derivative rights" />
                </Row>
                <div>
                  <div className="mb-2 text-[13px] font-medium">Permitted uses</div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {USE_CODES.map((u) => (
                      <label key={u.value} className={cn("flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition-colors", v.permitted_uses.includes(u.value) ? "border-accent/40 bg-accent/[0.06]" : "border-border hover:border-border-strong")}>
                        <Checkbox checked={v.permitted_uses.includes(u.value)} onCheckedChange={(c) => toggleUse(u.value, c === true)} className="mt-0.5" aria-label={u.label} />
                        <span>
                          <span className="block text-[13px] font-medium">{u.label}</span>
                          <span className="block text-xs text-muted">{u.hint}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  {errors.permitted_uses && (
                    <p role="alert" className="mt-1.5 text-xs text-danger">
                      {errors.permitted_uses.message}
                    </p>
                  )}
                </div>
                <Row label="Worldwide" hint="Valid in every territory except those you exclude below.">
                  <Switch checked={v.worldwide} onCheckedChange={(c) => (form.setValue("worldwide", c), form.setValue("territories", []))} aria-label="Worldwide" />
                </Row>
                <div>
                  <div className="mb-2 flex items-center gap-2 text-[13px] font-medium">
                    <Globe2 className="size-4 text-muted" /> {v.worldwide ? "Excluded territories" : "Licensed territories"}
                  </div>
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {v.territories.length === 0 && <span className="text-xs text-subtle">{v.worldwide ? "None excluded" : "None added yet"}</span>}
                    {v.territories.map((c) => (
                      <span key={c} className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs", v.worldwide ? "border-danger/30 bg-danger/10 text-danger" : "border-border bg-surface-2")}>
                        {names.get(c) ?? c}
                        <button type="button" aria-label={`Remove ${names.get(c) ?? c}`} onClick={() => form.setValue("territories", v.territories.filter((x) => x !== c), { shouldValidate: true })}>
                          <X className="size-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Select value={addCode} onValueChange={(c) => (setAddCode(""), !v.territories.includes(c) && form.setValue("territories", [...v.territories, c], { shouldValidate: true }))}>
                      <SelectTrigger className="max-w-xs" aria-label="Add territory">
                        <SelectValue placeholder="Add a country…" />
                      </SelectTrigger>
                      <SelectContent className="max-h-64">
                        {countries.data?.filter((c) => !v.territories.includes(c.code)).map((c) => (
                          <SelectItem key={c.code} value={c.code}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Plus className="mt-2.5 size-4 text-subtle" aria-hidden />
                  </div>
                  {errors.territories && (
                    <p role="alert" className="mt-1.5 text-xs text-danger">
                      {errors.territories.message}
                    </p>
                  )}
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <Row label="Limit clip length" hint="Maximum duration of any derived clip.">
                      <Switch checked={v.limit_clip} onCheckedChange={(c) => form.setValue("limit_clip", c)} aria-label="Limit clip length" />
                    </Row>
                    {v.limit_clip && (
                      <Field label="Max seconds" htmlFor="l-max" error={errors.max_clip_duration_s?.message} className="mt-3">
                        <Input id="l-max" type="number" min={1} {...form.register("max_clip_duration_s")} />
                      </Field>
                    )}
                  </div>
                  <div>
                    <Row label="Attribution required" hint="Shown as a warning on exports and in packages.">
                      <Switch checked={v.attribution_required} onCheckedChange={(c) => form.setValue("attribution_required", c)} aria-label="Attribution required" />
                    </Row>
                    {v.attribution_required && (
                      <Field label="Credit line" htmlFor="l-attr" className="mt-3">
                        <Input id="l-attr" placeholder="Footage © Rights Holder" {...form.register("attribution_text")} />
                      </Field>
                    )}
                  </div>
                </div>
              </div>
            </Section>

            {!editing && (
              <Section title="Covered media" description="Link the assets this licence applies to. You can add more later.">
                <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-lg border border-border p-2">
                  {assets.data?.length ? (
                    assets.data.map((a) => (
                      <label key={a.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] hover:bg-surface-2">
                        <Checkbox checked={v.asset_ids.includes(a.id)} onCheckedChange={(c) => toggleAsset(a.id, c === true)} aria-label={a.title} />
                        <span className="min-w-0 flex-1 truncate">{a.title}</span>
                        <span className="truncate text-xs text-subtle">{a.project_name}</span>
                      </label>
                    ))
                  ) : (
                    <p className="p-3 text-center text-xs text-muted">No media uploaded yet.</p>
                  )}
                </div>
              </Section>
            )}

            <Field label="Terms & notes" htmlFor="l-notes" optional>
              <Textarea id="l-notes" rows={3} placeholder="Restrictions, holdbacks, approval requirements…" {...form.register("terms_notes")} />
            </Field>

            {!editing && can("rights:approve") && (
              <Row label="Activate immediately" hint="Skips review. Intended for content you own outright; third-party licences should go through approval.">
                <Switch checked={v.activate_now} onCheckedChange={(c) => form.setValue("activate_now", c)} aria-label="Activate immediately" />
              </Row>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={save.isPending}>
              {editing ? "Save changes" : v.activate_now ? "Create & activate" : "Create draft"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function blank(assetId?: string): Values {
  return {
    reference: "",
    title: "",
    licence_type: assetId ? "non_exclusive" : "owned",
    rights_holder_id: NONE,
    distributor_id: NONE,
    valid_from: "",
    valid_to: "",
    perpetual: false,
    derivative_rights: true,
    worldwide: false,
    territories: [],
    permitted_uses: ["social_short_form"],
    limit_clip: false,
    max_clip_duration_s: undefined,
    attribution_required: false,
    attribution_text: "",
    terms_notes: "",
    asset_ids: assetId ? [assetId] : [],
    activate_now: false,
  };
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-3 rounded-xl border border-border p-4">
      <legend className="px-2 text-[13px] font-semibold">{title}</legend>
      {description && <p className="-mt-1 text-xs text-muted">{description}</p>}
      {children}
    </fieldset>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="text-[13px] font-medium">{label}</div>
        {hint && <div className="text-xs text-muted">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

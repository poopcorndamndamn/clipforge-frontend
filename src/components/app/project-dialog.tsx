"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";
import { api } from "@/lib/api";
import { useWsMutation } from "@/lib/session";
import type { Project } from "@/lib/types";
import { dayToIso, isoToDay } from "@/lib/utils";

const schema = z.object({
  name: z.string().trim().min(2, "Use at least 2 characters").max(200),
  client_name: z.string().trim().max(200),
  description: z.string().trim().max(4000),
  due_day: z.string(),
});
type Values = z.infer<typeof schema>;

export function ProjectDialog({ open, onOpenChange, project, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; project?: Project; onSaved?: (p: Project) => void }) {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: "", client_name: "", description: "", due_day: "" } });
  useEffect(() => {
    if (open) form.reset({ name: project?.name ?? "", client_name: project?.client_name ?? "", description: project?.description ?? "", due_day: isoToDay(project?.due_date) });
  }, [open, project, form]);

  const save = useWsMutation<Values, Project>(
    (wid, v) => {
      const body = { name: v.name, client_name: v.client_name, description: v.description, due_date: v.due_day ? dayToIso(v.due_day, true) : null };
      return project ? api.patch(`/workspaces/${wid}/projects/${project.id}`, body) : api.post(`/workspaces/${wid}/projects`, body);
    },
    {
      success: (p) => (project ? "Project updated" : `Project “${p.name}” created`),
      onSuccess: (p) => {
        onOpenChange(false);
        onSaved?.(p);
      },
    },
  );
  const e = form.formState.errors;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <DialogHeader>
            <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
            <DialogDescription>Projects group source media, clips and exports for one client or campaign.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <Field label="Project name" htmlFor="p-name" error={e.name?.message}>
              <Input id="p-name" autoFocus placeholder="e.g. Founders Podcast · Season 3" aria-invalid={!!e.name} {...form.register("name")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Client" htmlFor="p-client" optional error={e.client_name?.message}>
                <Input id="p-client" placeholder="Client or brand" {...form.register("client_name")} />
              </Field>
              <Field label="Due date" htmlFor="p-due" optional>
                <Input id="p-due" type="date" {...form.register("due_day")} />
              </Field>
            </div>
            <Field label="Description" htmlFor="p-desc" optional error={e.description?.message}>
              <Textarea id="p-desc" rows={3} placeholder="What is this project for?" {...form.register("description")} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={save.isPending}>
              {project ? "Save changes" : "Create project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

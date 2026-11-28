"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { CONTACT_EMAIL } from "@/components/site/site-chrome";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { api, errorMessage } from "@/lib/api";

const schema = z.object({
  name: z.string().trim().min(1, "Tell us your name").max(200),
  email: z.string().trim().email("Enter a valid email"),
  company: z.string().trim().max(200),
  message: z.string().trim().min(10, "A sentence or two helps us help you").max(4000),
  website: z.string().max(200), // honeypot — real visitors never see or fill this
});
type Values = z.infer<typeof schema>;

export default function ContactPage() {
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: "", email: "", company: "", message: "", website: "" } });
  const e = form.formState.errors;

  const submit = form.handleSubmit(async (v) => {
    setError(null);
    try {
      const r = await api.post<{ message: string }>("/public/contact", v);
      setSent(r.message);
    } catch (err) {
      setError(errorMessage(err));
    }
  });

  return (
    <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 md:px-8 md:py-28 lg:grid-cols-[1fr_1.1fr]">
      <div>
        <p className="eyebrow text-accent">Contact</p>
        <h1 className="mt-4 font-display text-[clamp(36px,5.2vw,64px)] font-semibold leading-[1] tracking-[-0.04em]">Tell us about your catalogue</h1>
        <p className="mt-5 text-[15px] leading-relaxed text-muted">
          Interested in a pilot, a security questionnaire, or raising your workspace limits? Send a note and a person will reply within one business day.
        </p>
        <ul className="mt-8 space-y-3 text-[14px] text-muted">
          <li>• What kind of footage do you repurpose, and how long is it?</li>
          <li>• Which licences or territory rules do you need enforced?</li>
          <li>• Where would you want it deployed?</li>
        </ul>
        {CONTACT_EMAIL && (
          <p className="mt-8 text-[14px]">
            Prefer email?{" "}
            <a className="font-medium text-accent-strong hover:underline" href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
          </p>
        )}
      </div>
      <div className="rounded-3xl border border-border bg-surface p-6 shadow-pop md:p-8">
        {sent ? (
          <div role="status" className="space-y-3 py-8 text-center">
            <CheckCircle2 className="mx-auto size-8 text-success" />
            <p className="text-[16px] font-medium">{sent}</p>
            <p className="text-[13px] text-muted">We've received your message.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            {error && (
              <div role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger">
                {error}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" htmlFor="c-name" error={e.name?.message}>
                <Input id="c-name" autoComplete="name" {...form.register("name")} aria-invalid={!!e.name} />
              </Field>
              <Field label="Work email" htmlFor="c-email" error={e.email?.message}>
                <Input id="c-email" type="email" autoComplete="email" {...form.register("email")} aria-invalid={!!e.email} />
              </Field>
            </div>
            <Field label="Company" htmlFor="c-company" optional>
              <Input id="c-company" autoComplete="organization" {...form.register("company")} />
            </Field>
            <Field label="How can we help?" htmlFor="c-msg" error={e.message?.message}>
              <Textarea id="c-msg" rows={5} {...form.register("message")} aria-invalid={!!e.message} />
            </Field>
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label htmlFor="c-web">Website</label>
              <input id="c-web" tabIndex={-1} autoComplete="off" {...form.register("website")} />
            </div>
            <Button type="submit" variant="primary" size="lg" className="w-full" loading={form.formState.isSubmitting}>
              Send message
            </Button>
            <p className="text-xs text-subtle">We use your details only to reply to this message. See our privacy policy.</p>
          </form>
        )}
      </div>
    </div>
  );
}

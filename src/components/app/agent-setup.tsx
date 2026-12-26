"use client";

import { Check, Copy, ShieldCheck, Terminal } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Panel, PanelHeader } from "@/components/app/page-bits";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { apiUrlEnv, claudeAddCommand, cliExample, curlExample, envBash, envPowerShell, mcpConfigJson } from "@/lib/api-keys";
import { cn } from "@/lib/utils";

/** Copies text and says so. The button label flips to "Copied" for two seconds, and a screen reader hears it. */
export function CopyButton({ text, label = "Copy", className, onCopied, variant = "secondary" }: { text: string; label?: string; className?: string; onCopied?: () => void; variant?: "secondary" | "ghost" | "primary" }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast.error("Your browser blocked copying. Select the text and copy it by hand.");
      return;
    }
    setCopied(true);
    onCopied?.();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  }, [text, onCopied]);
  return (
    <Button type="button" variant={variant} size="sm" className={className} onClick={() => void copy()}>
      {copied ? <Check className="text-success" /> : <Copy />}
      {copied ? "Copied" : label}
      <span role="status" className="sr-only">
        {copied ? "Copied to the clipboard" : ""}
      </span>
    </Button>
  );
}

/** Monospace block with its own copy button. Scrolls sideways, and the scroll area is focusable so keyboard users can read long lines. */
function CodeBlock({ title, code, className }: { title: string; code: string; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-xl border border-border bg-background", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-1.5">
        <span className="text-xs text-muted">{title}</span>
        <CopyButton text={code} variant="ghost" label="Copy" />
      </div>
      <pre role="region" tabIndex={0} aria-label={title} className="overflow-x-auto px-4 py-3 font-mono text-[12.5px] leading-relaxed text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
        <code>{code}</code>
      </pre>
    </div>
  );
}

const subscribe = () => () => undefined;
/** The address the page is served from (empty on the server render), so copied examples match the site you are on. */
function useOrigin(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.origin,
    () => "",
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3">
      <span aria-hidden className="timecode mt-0.5 grid size-6 place-items-center rounded-full border border-border-strong text-[11px] text-muted">
        {n}
      </span>
      <div className="min-w-0 space-y-2.5">
        <h3 className="text-[13.5px] font-medium">{title}</h3>
        {children}
      </div>
    </li>
  );
}

const P = ({ children }: { children: React.ReactNode }) => <p className="text-[13px] leading-relaxed text-muted">{children}</p>;
const Mono = ({ children }: { children: React.ReactNode }) => <code className="rounded bg-surface-3 px-1 py-0.5 font-mono text-[12px] text-foreground">{children}</code>;

const TOOLS = [
  ["hilitr_list_projects", "See your projects"],
  ["hilitr_list_media", "See the videos in a project"],
  ["hilitr_list_clips", "See clips, best first"],
  ["hilitr_find_moments", "Find moments that match a goal (write key)"],
  ["hilitr_score_clip", "Score a clip and list fixes"],
  ["hilitr_export_clip", "Render a clip to a video file (write key)"],
  ["hilitr_download_export", "Save the finished video to one folder on your computer"],
] as const;

/** Copy-paste setup for Claude Code, other MCP clients, the command line and plain scripts. Strings match docs/AGENTS.md and tools/hilitr/README.md. */
export function AgentSetup() {
  const origin = useOrigin();
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <Panel>
        <PanelHeader title="Connect an agent" description="Pick where you will use it. The key goes in an environment variable, never in a chat or a repository." />
        <div className="p-5">
          <Tabs defaultValue="claude">
            <TabsList aria-label="Where you will use Hilitr">
              <TabsTrigger value="claude">Claude Code</TabsTrigger>
              <TabsTrigger value="mcp">Other MCP apps</TabsTrigger>
              <TabsTrigger value="cli">
                <Terminal className="size-4" /> Command line
              </TabsTrigger>
              <TabsTrigger value="script">Scripts</TabsTrigger>
            </TabsList>

            <TabsContent value="claude">
              <ol className="space-y-5">
                <Step n={1} title="Get the files">
                  <P>
                    Copy the <Mono>tools/hilitr</Mono> folder from the Hilitr repo onto your computer. You need Python 3.10 or newer and nothing else to install.
                  </P>
                </Step>
                <Step n={2} title="Add Hilitr to Claude Code">
                  <P>
                    Paste your key in place of <Mono>hlt_your_key_here</Mono> and use the full path to <Mono>hilitr_mcp.py</Mono>.
                  </P>
                  <CodeBlock title="Terminal" code={claudeAddCommand()} />
                </Step>
                <Step n={3} title="Ask for something">
                  <P>For example: &ldquo;List my Hilitr projects, find the three best moments in the newest video where they talk about money, and score each one.&rdquo;</P>
                </Step>
              </ol>
            </TabsContent>

            <TabsContent value="mcp">
              <ol className="space-y-5">
                <Step n={1} title="Add this to the app's MCP settings">
                  <P>Claude Desktop, Cursor and most other MCP apps read this shape. Use the full path to the file.</P>
                  <CodeBlock title="MCP config (JSON)" code={mcpConfigJson()} />
                </Step>
                <Step n={2} title="On Windows">
                  <P>
                    Use <Mono>py</Mono> or the full path of <Mono>python.exe</Mono> as the command, and write path backslashes as <Mono>\\</Mono> inside the JSON.
                  </P>
                </Step>
                <Step n={3} title="Already ran the login command?">
                  <P>
                    Then leave the <Mono>env</Mono> part out: the server reads the same saved file.
                  </P>
                </Step>
              </ol>
            </TabsContent>

            <TabsContent value="cli">
              <ol className="space-y-5">
                <Step n={1} title="Save your key">
                  <P>
                    <Mono>login</Mono> asks for the key at a hidden prompt, checks it and saves it. Or set it for this terminal only:
                  </P>
                  <CodeBlock title="macOS / Linux" code={envBash()} />
                  <CodeBlock title="Windows PowerShell" code={envPowerShell()} />
                </Step>
                <Step n={2} title="Use it">
                  <P>
                    Output is JSON. Add <Mono>--text</Mono> after a command for a readable version.
                  </P>
                  <CodeBlock title="Terminal" code={cliExample()} />
                </Step>
              </ol>
            </TabsContent>

            <TabsContent value="script">
              <ol className="space-y-5">
                <Step n={1} title="Send the key in a header">
                  <P>Either header works. There is no cookie and no sign-in.</P>
                  <CodeBlock title="curl" code={curlExample(origin)} />
                </Step>
                <Step n={2} title="Run your own Hilitr server?">
                  <P>The command line and MCP server point at the hosted Hilitr by default. Set this only if your key belongs to a different server:</P>
                  <CodeBlock title="Environment variable" code={apiUrlEnv(origin)} />
                </Step>
                <Step n={3} title="If something fails">
                  <P>
                    Errors look like <Mono>{`{"error": {"code": ..., "message": ...}}`}</Mono>. <Mono>invalid_api_key</Mono> means the key is wrong or revoked, <Mono>read_only_key</Mono> means a read-only key tried to change something.
                  </P>
                </Step>
              </ol>
            </TabsContent>
          </Tabs>
        </div>
      </Panel>

      <aside className="space-y-5" aria-label="Good to know">
        <Panel className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="size-4 text-success" aria-hidden /> Hilitr never posts
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            Nothing here can publish a clip, schedule a post, comment or message anyone. An agent ends with a video file on your computer, and you post it yourself.
          </p>
        </Panel>
        <Panel className="p-5">
          <h2 className="text-sm font-semibold">What an agent can do</h2>
          <ul className="mt-3 space-y-2.5">
            {TOOLS.map(([name, what]) => (
              <li key={name} className="text-[13px]">
                <code className="block break-all font-mono text-[11.5px] text-foreground">{name}</code>
                <span className="text-muted">{what}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel className="p-5">
          <h2 className="text-sm font-semibold">Keep keys safe</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[13px] leading-relaxed text-muted marker:text-subtle">
            <li>Give agents a read-only key unless they need to render.</li>
            <li>Hilitr stores only a fingerprint, so a lost key cannot be recovered. Revoke it and make a new one.</li>
            <li>A key acts as you and sees only your own data. Revoking works on the very next request.</li>
          </ul>
        </Panel>
      </aside>
    </div>
  );
}

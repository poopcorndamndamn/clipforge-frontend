"use client";

import { AgentSetup } from "@/components/app/agent-setup";
import { ApiKeysPanel } from "@/components/app/api-keys-panel";
import { PageHeader } from "@/components/app/page-bits";

export default function AgentsPage() {
  return (
    <>
      <PageHeader
        title="Agents"
        description="Let an AI agent, a script or your terminal use your Hilitr account to find moments, score clips, render them and download the files. Hilitr never posts anywhere for you: the end of the line is always a video file on your own computer."
      />
      <div className="max-w-6xl space-y-5">
        <ApiKeysPanel />
        <AgentSetup />
      </div>
    </>
  );
}

"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { ApiError } from "@/lib/api";
import { TooltipProvider } from "@/components/ui/menus";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      {/* reducedMotion="user": every framer-motion transform respects prefers-reduced-motion automatically. */}
      <MotionConfig reducedMotion="user">
        <TooltipProvider>
          {children}
          <Toaster
            theme="dark"
            position="bottom-right"
            closeButton
            gap={10}
            toastOptions={{
              classNames: {
                toast: "!bg-surface-2 !border-border-strong/70 !text-foreground !rounded-xl !shadow-pop !font-sans",
                title: "!font-medium",
                description: "!text-muted",
                closeButton: "!bg-surface-3 !border-border",
                success: "[&_[data-icon]]:!text-success",
                error: "[&_[data-icon]]:!text-danger",
                warning: "[&_[data-icon]]:!text-warning",
              },
            }}
          />
        </TooltipProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}

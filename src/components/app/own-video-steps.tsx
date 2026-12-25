import { cn } from "@/lib/utils";

/** Google's help page "Download YouTube videos that you've uploaded". The menu names below are the ones it uses. */
export const OWN_VIDEO_HELP_URL = "https://support.google.com/youtube/answer/56100?hl=en";

const PLATFORMS = [
  {
    where: "On a computer (YouTube Studio, studio.youtube.com)",
    steps: ["Sign in to YouTube Studio.", "In the left panel, select Content.", "Next to the video, select Menu, then Download."],
  },
  {
    where: "On Android, iPhone or iPad (YouTube app)",
    steps: ["Tap your profile picture in the lower menu.", "Tap Your Videos, then the Shorts or Videos tab.", "Next to the video, select Menu, then Save to device."],
  },
  {
    where: "On Android, iPhone or iPad (YouTube Studio app)",
    steps: ["Tap Content in the lower menu.", "Tap the Shorts or Videos tab.", "Next to the video, select Menu, then Save to device."],
  },
];

/** How a creator gets the file of a video they uploaded to YouTube themselves. */
export function OwnVideoSteps({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-3 text-left text-[13px] leading-relaxed text-muted", className)}>
      <p className="text-foreground">The original file from your camera or computer is best: a download from YouTube stops at 720p.</p>
      {PLATFORMS.map((p) => (
        <div key={p.where}>
          <p className="font-medium text-foreground">{p.where}</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            {p.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
      ))}
      <p>
        This works only for videos you uploaded. YouTube gives an MP4 in 720p or 360p, at most five times a day for each video, and not for a video with a preapproved audio track or a copyright or
        Community Guidelines strike.{" "}
        <a href={OWN_VIDEO_HELP_URL} target="_blank" rel="noreferrer" className="underline hover:text-foreground">
          YouTube&apos;s own instructions
        </a>
      </p>
    </div>
  );
}

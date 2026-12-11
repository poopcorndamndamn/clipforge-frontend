# Card caption style: server support

The editor offers a sixth caption style, **Card**. It's the look of the clip cards on the CLIPFORGE website: heavy capitals, tight tracking, and the key word or phrase set in a solid colour box.

## Where Card works today

| Path | Card? | Where it's drawn |
| --- | --- | --- |
| Editor preview | Yes | `CardPreview` in `src/components/app/caption-preview.tsx` |
| On-device render (WebCodecs, the user's GPU/CPU) | Yes | `drawCardLine` in `src/lib/local/render.ts` |
| Server render (FFmpeg + ASS) | **No.** It renders as Viral | The backend only accepts `classic`, `pop`, `bold`, `viral` and `neon` |

The server's clip settings reject unknown style names (`caption_style` is an enum and `CaptionOpts` is typed), so the frontend stores Card **per clip in the browser** (`src/lib/caption-look.ts`). It sets the server style to `viral` underneath, so server renders get the nearest existing look. The editor says so in the Export section before anyone renders.

## What the server needs

1. **Accept `card`** in `caption_style` (the `ClipPatch` and instructions enums, and the stored clip).
2. **Layout:** Card uses the same caption layout as Viral: 2–3 words per line, capitals, key words marked (`mode: "keywords"`, words with `c` set). When a clip's `chunk` or `animation` options are set, honour them as for any style.
3. **Draw Card in the ASS renderer:**
   - **Font:** Inter Tight, weight 800 (OFL licence; install the static Bold/ExtraBold TTF on the render hosts). Tracking −0.035 em: ASS `\fsp` in pixels = −0.035 × font size.
   - **Size:** 1.5 × `subtitle_size`, scaled to the output width (`size × 1.5 × W / 1080`), times the line's `scale`.
   - **Plain words:** white `#FFFFFF`, no outline, soft shadow (`\bord0\shad` ≈ 0.04 em, shadow colour black at about 55% opacity, `\blur` ≈ 2).
   - **Lit words:** consecutive lit words share **one** box. Box colour = the clip's `highlight` colour, or REC red `#FF3B1F` when it's `auto`. Text on the box is `#0B0B0B` or `#FFFFFF`, whichever has more contrast (red takes ink). Box padding 0.14 em left and right, height ≈ 0.98 em from 0.8 em above the baseline, corner radius 0.12 em.
     - **ASS route:** draw each box as its own `Dialogue` event on a lower layer with a vector drawing (`{\p1}` rounded rectangle), positioned from the measured word advance. Then draw the text on a higher layer. Per-event `BorderStyle=3` can't box single words inside a line, so it won't do.
     - The frontend's `drawCardLine` shows the exact geometry: rows wrap at 86% of the width, line height 1.08 em, and the block bottom sits at 80% of the height on vertical video and 91% otherwise.
   - **Entrance:** same as the other styles (pop 72% → 112% → 100% over 210 ms, or fade 140 ms).
4. **Once the server supports it,** the frontend can drop the browser-only storage. `useCaptionLook` becomes a plain read of `clip.caption_style === "card"`, and the Export note goes away.

## How it was checked in the frontend

An on-device render with Card selected produced a 1080×1920 H.264 MP4. Frames taken from it match the editor preview: three-word capitals, and the key phrase in one REC-red box with ink text (`EVERYTHING`, `LEAD`).

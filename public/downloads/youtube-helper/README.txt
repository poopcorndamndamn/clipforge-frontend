Hilitr local YouTube helper
============================

This is completely optional. Hilitr works without it -- YouTube links are
downloaded by our server instead, which works most of the time but is
sometimes refused by YouTube. Installing this on a computer makes YouTube
imports from THAT computer's browser instant and always reliable, because
the download then happens over your own internet connection instead of
our server's, the same as you downloading the video yourself.

What it does, and does not do:
  - Starts a small, invisible program that only listens on this computer
    (127.0.0.1:47831). It does nothing until this computer's browser, on
    the Hilitr website, asks it to fetch a YouTube link.
  - The video goes straight from YouTube to THIS computer. Only the title,
    length and file size are later sent to the server, same as for any
    other video you upload directly -- never the video itself.
  - It does not run in the background "for everyone" -- it only ever
    serves YouTube links pasted in this computer's own browser.
  - No account, password or server secret is involved anywhere in this.

To install:
  1. Make sure this whole folder (not just one file) is on the computer.
  2. Open PowerShell in this folder and run:
       powershell -ExecutionPolicy Bypass -File install-on-new-device.ps1
  3. It installs Python/Node/ffmpeg if missing (via winget), installs
     yt-dlp, starts the helper, and sets it to start automatically next
     time you log in.

To uninstall:
  1. Delete "Hilitr YouTube Helper.vbs" from the Startup folder
     (press Win+R, type shell:startup, delete it there).
  2. End the python.exe process for it in Task Manager (or just restart
     your computer).
  That's everything -- nothing else is installed or left running.

More detail: https://clipforge-frontend-woad.vercel.app/local-helper

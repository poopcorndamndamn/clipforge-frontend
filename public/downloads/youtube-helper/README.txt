Hilitr local YouTube helper
============================

This is completely optional. Hilitr works without it -- YouTube links are
downloaded by our server instead, which works most of the time but is
sometimes refused by YouTube. Installing this on a computer makes YouTube
imports from THAT computer's browser faster and much more reliable, because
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

What you need:
  Windows 10 or 11 and an internet connection. The installer looks for
  Python 3.11 or newer, Node.js 22 or newer and ffmpeg, and installs
  what is missing (using winget, Windows' own package installer).

To install:
  1. Right-click the downloaded ZIP and choose "Extract All". Running the
     installer from inside the ZIP does not work.
  2. Open the new folder and double-click
     "Install Hilitr YouTube Helper.cmd".
  3. Windows will likely show a blue "Windows protected your PC" screen,
     because this isn't a signed, store-distributed app. Click "More info",
     then "Run anyway". This is normal and expected for a small free tool
     like this one -- the source code in this folder is all it runs.
  4. Wait. It usually takes a few minutes, longer if Python, Node.js or
     ffmpeg have to be downloaded. Windows may ask for permission while
     installing them: click Yes.
  5. When it says "Done", the helper is running and will start by itself
     each time you log in. You can then delete the ZIP and the folder.
     If it says "NOT INSTALLED", it also says why and what to do.

The helper is installed in:
  %LOCALAPPDATA%\Hilitr\youtube-helper
(press Win+R, paste that line and press Enter to open it).

To update:
  Download the new ZIP, extract it and run the installer again. It stops
  the old helper and replaces it.

To uninstall:
  Run "Uninstall Hilitr YouTube Helper.cmd", from the extracted folder or
  from the helper folder above. It removes the start-at-login entry, stops
  the helper and deletes the helper folder, including any videos the helper
  still keeps there.
  Python, Node.js, ffmpeg and yt-dlp stay installed, because other programs
  may use them. Remove them from Windows Settings if you don't want them.

More detail: https://clipforge-frontend-woad.vercel.app/local-helper

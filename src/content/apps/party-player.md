---
name: Party Player
tagline: >-
  A local-first, democratic party music player — everyone at the party picks the music.
description: >-
  Party Player turns a room full of phones into a fair, democratic party jukebox. Guests scan a
  QR code to search and queue tracks from their phones, everyone votes to skip, and the host's
  Master app plays the music with fair rounds, automatic mixing and a read-only TV/party screen.
status: in-development
category: Music
order: 1
featured: true
icon: /images/apps/party-player/icon.png
license: AGPL-3.0-or-later
features:
  - title: Fair rounds
    description: >-
      Everyone gets a turn — each participant can have one pending pick per round, and the queue
      reorders fairly around the room.
  - title: Skip voting
    description: >-
      The room decides together. A skip needs a strict majority of eligible voters, with one vote
      per person and a short grace period on every track.
  - title: Guest web app
    description: >-
      Guests scan a QR code and join in the browser — no app install or account required — then
      search YouTube or SoundCloud and queue a song.
  - title: Master console
    description: >-
      The host searches and queues music, controls playback and volume, moderates the room and
      keeps the party moving from one dark, focused console.
  - title: Party / TV screen
    description: >-
      A read-only screen for the TV with big artwork, a live waveform, the up-next rounds with BPM
      and style tags, and the invite QR.
  - title: Smart Auto-DJ
    description: >-
      Choose Off, Smooth or Smart mixing. Smart uses beat and phrase analysis to plan cuts and
      transitions between tracks.
  - title: Local music analysis
    description: >-
      BPM, style tags and transition plans are analysed on the host device, so the queue stays
      fair and the mix stays in sync.
  - title: LAN or tunnel invites
    description: >-
      Share an invite on the local network, or use the optional tunnel route for guests who are
      not on the same Wi-Fi.
howItWorks:
  - title: Master (host)
    description: >-
      Run the Master app on the device connected to the speakers. It hosts the party, searches
      and queues tracks, plays the music with Auto-DJ and gives the host moderation controls.
  - title: Guests (web)
    description: >-
      Guests scan the QR code, enter a nickname and join from their phone's browser. They search
      for tracks, add them to the queue and vote together on skips.
  - title: Party / TV screen
    description: >-
      Open the read-only party screen on a TV or second display. It shows what is playing, the
      waveform and progress, upcoming rounds and the QR code for new guests.
roadmap:
  - title: Linux arm64 developer preview
    status: in-development
    description: >-
      A working desktop Master on Linux arm64 with the browser-based guest app and read-only
      party/TV screen. The core party flow is usable end-to-end on a local network.
  - title: First public release
    status: planned
    description: >-
      A tagged public release with AGPL-3.0-or-later licensing, third-party notices, install and
      run documentation, and versioned downloads produced by GitHub Actions.
  - title: Multi-platform builds
    status: planned
    description: >-
      Release automation for Linux x86_64 and arm64, Windows x86_64, macOS Intel and Apple
      Silicon, and Android APK/AAB, with checksums and SBOMs. iOS is left open to community
      contributors.
gallery:
  - src: /images/apps/party-player/01-master-console.webp
    width: 1600
    height: 1000
    caption: Master console — search, Now Playing, round-based Up next and invite QR
    alt: >-
      Dark Party Player Master desktop console showing search results for “royalty free lofi”
      with provider filters and Queue/Add buttons, the current track with artwork and waveform in
      Now Playing, an Up next queue split into rounds with BPM and style badges, and an invite QR
      code linking to the project page.
  - src: /images/apps/party-player/04-party-screen.webp
    width: 1600
    height: 900
    caption: Party screen — big artwork, live waveform, up-next rounds and invite QR
    alt: >-
      Party screen showing artwork and waveform for the current track, up-next rounds with BPM
      and style tags, and an invite QR code linking to the project page.
  - src: /images/apps/party-player/02-guest-search.webp
    src2x: /images/apps/party-player/02-guest-search@2x.webp
    width: 390
    height: 844
    portrait: true
    caption: Guest search on mobile
    alt: >-
      Mobile guest web app showing a search for free instrumental music with cover art, provider
      filters and Queue buttons, plus a fixed now-playing bar.
  - src: /images/apps/party-player/03-guest-now-playing.webp
    src2x: /images/apps/party-player/03-guest-now-playing@2x.webp
    width: 390
    height: 844
    portrait: true
    caption: Now playing and skip vote
    alt: >-
      Mobile guest now-playing sheet showing track artwork, waveform, playback progress and an
      open skip vote with vote counts and Skip/Keep controls.
links: {}
---

Party Player is an open-source, local-first party music player built with Tauri and Rust for
desktop and Android. Music plays from the host device, while everyone else joins from their
phone's browser.

It is currently in active development: the core party flow is usable end-to-end on a local
network in a Linux arm64 developer preview, and the first public release is on the way.

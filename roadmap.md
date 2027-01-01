# Streamy roadmap
- [x] Rename visible branding, add latest Android download links, and configure successful GitHub builds to publish Streamy.apk as the latest release
- [x] Verify Streamy desktop/mobile sign-in and feed branding, signed-in Fun/Chat settings download links, and Android release tests
- [ ] First downloadable Streamy.apk — GitHub currently returns 404; requires a successful GitHub workflow run to create the release asset, then publishing the website changes
- [x] Implemented Android 7 compatibility packaging from local TanStack SPA code: Capacitor 7/API 24, Chrome 51 legacy scripts/polyfills, CSS lowering, native bridge transpilation and guarded local packaging; four packaging tests pass
- [x] Rechecked authenticated profile access, login error feedback and public Google broker handoff (302); native Google now opens Android's external browser, existing email confirmation and account security retained
- [ ] Compile and verify the compatibility APK — requires the Android workflow and an Android 7 phone; no local Android SDK/device is available, and camera/live or real Google return cannot be guaranteed by transpilation or preview testing alone
- [x] Keep chat history offline and persist an account-scoped message outbox; offline history, pending send and receipt by a second account after reconnection verified
- [x] Separate Chat/Fun profile photos and settings; different uploaded photos persisted and verified, Fun post defaults wired to editor
- [ ] Final verification of Fun defaults, avatar viewers, and long-press actions — implemented; message options verified, remaining screen checks stopped when workspace credits ran out
- [ ] Published Chat offline cold reopening — public Chat shell caching added; requires publishing and installed-app verification
- [x] Refreshed Chat with status-ring profile/chat shortcuts (not story publishing), category filters, compact rows, pink unread/typing accents, reliable avatars and a floating new-chat button; signed-in phone/desktop checks and 10 targeted tests pass
- [x] Added the old-WebView update page, Android version guard, and visible transparent system bars
- [x] Fixed email confirmation/resend returns and native Google sign-in through the published callback and APK deep link
- [x] Rechecked one-time glowing splash and shared 1-second comet with 60% glow; Fun/Chat navigation stays splash-free
- [x] APK polish: restored player/CSS/chat, animated splash, shared 1-second comet with 60% glow, themed auth feedback, locked-dependency fullscreen workflow and native RPC transport; phone/desktop checks and 42 tests pass
- [ ] Installed APK and real inbox verification — requires publishing the updated app, running the Android build workflow, testing on a physical Android device and opening the recipient's actual email; local SDK and mailbox access are unavailable
- [x] Fire: durable private database signaling; two-account battles/random streams, spectator cameras, controls, Next, voting and outsider/duplicate-vote rejection verified
- [ ] Fire across restrictive mobile networks — requires device/network checks; a TURN relay may be needed where direct peer connections are blocked
- [x] Saved feeds per tab, bounded complete-video/poster caching and offline indicators; controlled MP4 offline playback/tab switching verified, 19 tests pass
- [ ] Published offline reopening and real Bunny cache verification — requires publishing; Bunny MP4 access remains blocked, controlled file playback verified instead
- [x] WhatsApp-style online, last-seen, and typing indicators; expiry tests and signed-in presence saving verified
- [x] Post page: full-screen recording/preview, small-screen layout, countdown timer, beauty/effects, music-file mixing and edited export verified; cancel/save-retry controls added
- [ ] Post page real Bunny upload/read-back verification — CDN access issue remains; edited export verified locally, not a published test post
- [x] Single-tap pause/resume and long-press video menu; phone gestures and controlled MP4 download verified
- [ ] Real video downloads — Bunny CDN currently blocks the MP4; menu shows an error until Bunny access is restored
- [x] Double-tap feed likes, avatar follow badges, and creator profile Follow button; signed-in like and follow/unfollow verified
- [x] Backend: profiles, videos, likes, follows, comments, views, trending
- [x] Fun Side feed and existing Bunny upload integration
- [x] Chat Side using Lovable Cloud
- [x] Profile + single video page
- [x] Fire tab: 1v1 Live Battles + Random Live
- [x] Post page redesign like TikTok screenshot (sound pill, camera tools, post card)

- [x] Camera recording with baked-in filters into the existing Bunny upload flow; recorded-file preview verified

- [x] Six-person live rooms, secure signaling, microphone/camera controls; single-user join/leave verified
- [ ] Six-device remote live verification — needs six participating devices/accounts; restrictive networks may need a TURN relay

- [x] Next-video buffering, poster layer, retained tabs, shared HLS loading; tab retention verified
- [ ] Real Bunny playback and camera-post verification — existing playlists and thumbnails return HTTP 403; Bunny CDN access must be restored

- [x] Native logo launch handoff configured; profile photo upload/reload and Chat photo verified; banners only on profile/sign-in; live/market ad consent and web market posting verified; 47 tests pass
- [ ] Production rewarded ads and native launch/device verification — need a real rewarded ad unit ID, publishing and a rebuilt APK on Android; Google test ads remain enabled

- [x] Direct camera-icon photo pickers on Fun profile and Chat; both uploads save immediately, persist after reload and show the same account photo; signed-in phone checks pass
- [ ] Remove published Lovable badge — platform refused; requires editor access on Pro or higher

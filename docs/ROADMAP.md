# Development roadmap

v0.9.9 adds [payment tracing, planning, company and plot accounts, risk warnings, auction analysis and awards](GAME_DESIGN.md#financial-reports-and-pipeline-tools--v099). It also adds 3D payment cues, reserve counting and credit/debit sounds. For v0.10.0, review existing friends, invitations and profile statistics before expanding the social features. Check the new route labels, motion and sounds on physical phones and TVs.

v0.9.8 adds [a personal recap after reconnecting](ARCHITECTURE.md#reconnecting-in-v098). Next, evaluate a direct route from a pipeline payment in History or Bank to its source and destination on the board. Check long absences and timer visibility on physical devices.

v0.9.7 adds one-tap review after skipping computer turns on Classic and expanded boards. Next, evaluate the same catch-up flow for human turns missed during a disconnect and give returning players a clear way to check pending decisions.

v0.9.6 adds [live catch-up](EXPANDED_BOARD.md#catching-up-during-play), optional following and larger shared-screen captions. Next, evaluate touch and remote controls on physical devices. Consider a one-tap move review after skipping computer turns that works from any tab and on the Classic board.

v0.9.5 adds [Recent moves](EXPANDED_BOARD.md#recent-moves) to both expanded board views. Next, test map controls from a TV viewing distance and on physical phones during fast computer turns. Evaluate whether a compact unread count would help players spot new changes while inspecting an earlier move.

v0.9.4 adds the expanded [field overview](EXPANDED_BOARD.md#field-overview) and fits the full outline when jumping to land. Next, evaluate touch accuracy on physical phones, legibility from a TV viewing distance and how often large tables use ownership filters. Check whether quick access to recent events would help people return to the action after inspecting their holdings.

v0.9.3 adds 3D purchase, pipeline, well and bankruptcy cues, grouped payments, optional computer camera tracking, lighter expanded maps and playback controls. Next, check the camera on a physical phone and TV, especially when watching consecutive computer moves on an 81-plot board.

v0.9.2 groups settings, orders experimental options and adds a five-track Western loop, a dry well air release and a full plunger stroke for all drilling outcomes. Check the mix in a shared room with both TV and companion devices.

v0.9.1 scatters sites throughout odd-shaped parcels, enlarges well targets and reduces music during important cues. Next, evaluate touch accuracy and the automatic fade on physical phones and TV speakers at a shared table.

v0.9.0 widens well spacing on rectangular and odd-shaped expansion boards and adds local volume controls and background music. Review touch accuracy on dense plots and check the mix during drilling and auctions on real phones and shared TVs.

v0.8.1 adds Google registration with custom usernames, explicit linking to an existing password account and private cross-device setup presets. Next, verify [operator configuration](PROVIDERS.md#enabling-google-on-the-hosted-game) with controlled Google accounts, including a mobile browser that separates the verification window from the game.

The [nine expansion milestones](../DEVELOPMENT_STATUS.md) follow the seven original milestones below. Next work includes human testing of 12-seat pacing, native phone performance, physical calibration and reviewing the [balance data](BALANCE.md). Portfolio purchases are available for experimental tables in v0.6.3. Pipeline agreements and regional refineries are experimental in v0.6.4. v0.6.5 adds team objectives, voluntary transfers and simultaneous preparation with sequential execution. Next, review shared victory and planning time with human teams. v0.6.8 adds regional suspension markers and team-aware bidding, pipeline construction and limited cash support. Review public versus private team finances in human playtests.

The v0.7.0 review adds optional computer-initiated private trades and independent release numbers in Settings. Next, assess negotiation frequency with real players at large tables, including the 45-second shared reply window and the two-round waiting period between approaches by the same opponent.

v0.7.1 adds host pacing, individual opt-out and private offer history. Compare the default with an interval of two rounds on a large human table. Check how often a negotiation interrupts another task and whether people can read and counter a proposal within the selected budget. Keep scripted timing separate from human feedback.

v0.7.2 extends History to cover a full circuit at a twelve-seat table. During live testing, check that players returning after Skip computers can identify which turns changed their cash and find the relevant company without missing a decision deadline.

v0.7.3 adds local plot and well inspection from History, change outlines and timed decision warnings. Next, check touch targets, frame pacing and visibility on physical phones with large fields.

v0.7.4 adds computer investment and reserve decisions. Follow up with human observations on negotiation pacing, plus larger simulation samples with varied decks, team sizes and bank reserves.

v0.8.0 adds [invite-only tables, friend availability, team signals and rematches](SOCIAL.md). Test friend discovery on physical phones.

v0.8.5 adds three persistent solo saves and a first-player admin for untimed multiplayer turns. Verify phone-to-desktop handoff and return to an older save after a real week. Playtest the skip confirmation with a disconnected company that owes pipeline bills.

v0.8.4 adds a timed return from the home screen for hosts and players. Playtest the 15-minute window with a group on physical phones. Check whether people have time to read the graphs, leave results and return to a team table before the group replaces an absentee.

1. **Local review complete.** Published the reviewed 3D table, two controllers, drill, recovery and survey as the separate [milestone-1 branch](https://github.com/B-Pack/King-Oil/tree/milestone-1).
2. **Full local game implemented.** Two to four seats, animated first pick, active-player confirmation, Wildcat deck, finite cash, multi-property drilling, fire, trading, pipelines, auctions, bank history, rulebook and postgame report. The supplied simulator remains provisional pending measurements on a physical copy. See [design decisions](GAME_DESIGN.md) for the assumptions.
3. **Solo play and mixed games.** The owner moved computer opponents forward. One person can play on one device with up to three computers. Hosted games can mix people and computers. Three levels use seat-visible information. Review on the matching web and server builds before release.
4. **Turn controls and account history.** Play on the 3D phone board, follow or skip computers, review turn summaries and finish positions, choose drilling odds and optionally time multiplayer turns. The account service supports email verification, recovery and private game history. Configure and test a verified sender before enabling public registration.
5. **Spectators and recovery.** Multiple read-only displays, separate TV invitations, synchronized action audio, active-seat recovery and an automated restore rehearsal are implemented. Continue hardware review on four phones and two displays across networks. Test Safari, lock and wake, keyboards, screen readers and real 4K performance.
6. **Accounts and friends.** [Profiles, logos, friend codes, invitations, presence and stats](SOCIAL.md) are implemented. [Google sign-in and Steam discovery](PROVIDERS.md) are optional. A verified sender, provider credentials, a live callback rehearsal and a personal-data retention policy remain operator tasks.
7. **Installable app and gameplay polish.** The v0.5.0 review build includes shared-device play, a local offline kit, postgame replay, computer personalities, expanded private stats and directional 3D shadows. Test real phone installation and shared-device ergonomics before public release. Physical disc calibration still requires measurements from an original copy.

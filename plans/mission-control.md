# Mission Control prototype

## Goal

Give Linux desktop users one place to see which local agents are active and open the existing chat, terminal, or browser for each agent. Reuse OpenBot's agent and activity state. Do not create a second agent runtime or duplicate terminal sessions.

## First version

- Desktop dialog in the main window, opened from the page rail on local servers.
- Responsive grid of agent cards. Each card shows avatar/name, provider/model, current state, and available quick actions.
- Quick actions navigate to the agent's existing conversation or open its existing terminal/browser pane.
- Empty state explains how to create an agent. Loading and remote-server compatibility are explicit.
- Keep initial scope read-only except for navigation and opening existing panes.

## Follow-up after prototype feedback

- User-selected/pinned agents and saved layouts.
- Multiple live conversation panes with independent composers.
- Resource monitoring only if the existing APIs provide trustworthy per-agent data.
- Linux/Wayland-specific polish after the basic desktop flow is validated.

## Out of scope for first version

- New orchestration protocol, agent-to-agent messaging, process manager, `tmux` integration, or parallel agent runtime.
- Mobile and web client parity.
- GPU/CPU telemetry not already exposed by OpenBot.

## Product research

OpenBot already has persistent per-agent terminal panes, embedded browser, shared desktop channels with delegation, and agent status. Upstream requests include split views (#3426, #7210), a multi-agent monitoring view (#22021), and a terminal sidebar (#8039). Mission Control should combine status and shortcuts, with panes considered as a later increment.

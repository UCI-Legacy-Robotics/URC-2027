<!--
Title: Conventional Commits, same as CONTRIBUTING.md: `type(scope): summary`, lowercase,
imperative, scope matching the branch's subsystem. Add `!` for breaking changes
(`feat(telemetry)!: ...`).

One rule for everything below: ONE LINE PER BULLET. Short bullets, never paragraphs. If a
bullet needs a second sentence, it's two changes: split it, or it belongs in the Summary.
Lead with the thing that changed, not the story of why. Rationale only when the change
looks wrong without it, and then one clause.

Name what changed: packages, nodes, topics, messages, widgets, files. Delete sections and
subsections that don't apply.
-->

## Summary

<!-- What this does and why, in 1-3 sentences. Plain language. If the PR has more than
one theme, one short numbered line each, no paragraphs. -->

Closes #

<!-- PR that must merge first, or delete. -->
Depends on #

## What changed

### Rover
<!-- One `####` per subsystem touched, named after its rover_ros2_ws/src/ folder: drive,
arm, embedded, rover_telemetry, interfaces, bringup, description, cv, science. Bullets
for nodes, topics, services, parameters, launch files and config. Lead any renamed or
removed topic, field or launch argument with **Breaking:**. -->

#### drive
-

### MAVLink
<!-- New messages or commands in mavlink/rover.xml, with their IDs (48000-48999).
Never change a message already in use; add a new one. -->
-

### Base station

#### Backend
<!-- gui/backend: MAVLink decoding, WebSocket events, routes, settings. -->
-

#### Frontend
<!-- gui/frontend: one bold lead-in per screen or widget past ~8 bullets. Note new shared
components others should now reuse. -->
-

### Docs
<!-- Pages in docs/content/ added or updated. -->
-

## Test plan

- [ ] `colcon test` passes for the changed packages
- [ ] Backend `pytest` and `ruff` pass
- [ ] Frontend typecheck, lint and build pass
- [ ] `rover.xml` changed: code regenerated on both sides, ID table in `docs/content/base-station/mavlink.mdx` updated
- [ ] Nothing downloads at runtime (no CDNs, web fonts, online map tiles)
- [ ] Tested on the rover

**Automated**
<!-- New and meaningfully extended test files, one line each. -->
-

**On the rover**
<!-- Which computer and hardware, what you ran, what you saw. One line per check. -->
-

**Not tested**
<!-- What you couldn't check, e.g. no hardware, only the browser viewer. -->
-

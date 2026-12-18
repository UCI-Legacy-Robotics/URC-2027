# Overview

All project docs live in this folder (`docs/content/`). READMEs next to the code only hold a one-line description, the commands you run there, and links back here.

Read them on the docs site at **https://docs.legacyuci.com**, with search and one-page guides, or here on GitHub.

## Start here

| I want to… | Read |
| ---------- | ---- |
| Set up and run the telemetry link (comms) | [Comms setup](setup/comms.md) |
| Set up and build the rover workspace | [Rover setup](setup/rover.md) |
| Set up and run the GUI | [GUI setup](setup/gui.md) |
| Understand how the system fits together | [System overview](system/overview.md) |
| Build a GUI widget | [Writing a widget](gui/widgets.md) |
| Open a PR | [CONTRIBUTING.md](../../CONTRIBUTING.md) |

## Contents

**Setup**

- [Comms](setup/comms.md): the rover computers, telempi and the radio link to the base station, top to bottom on one page
- [Rover](setup/rover.md): the rover's computers and network, Ubuntu/WSL, ROS 2 Jazzy, setting up a Pi, building and testing the workspace
- [GUI](setup/gui.md): Node, pnpm, uv, running and checking the frontend and backend

**System**

- [Overview](system/overview.md): rover computers, radio links and base station
- [Video](system/video.md): camera streams over 5 GHz
- [Science](system/science.md): science sequences and panoramas
- [MAVLink dialect](system/mavlink.md): message IDs, adding messages, regenerating code

**Rover**

- [Drive description](rover/drive-description.md): URDF frames, joints and known gaps
- [Jetson stats](rover/jetson-stats.md): `jetson_stats` node, jtop install, `JetsonStats` message
- [Pi stats](rover/pi-stats.md): `pi_stats` node on both Pis, vcgencmd install, throttle flags, `PiStats` message
- [rover_telemetry](rover/rover-telemetry.md): the ROS ↔ MAVLink bridge on telempi, its parameters, running over the radio and testing without it
- [Video stream manager](rover/video-stream-manager.md): camera topic to H.264 to MediaMTX, camera launch files, the arm OV9281 and `mjpeg_camera`

**GUI**

- [Architecture](gui/architecture.md): control model, failsafes, shell, tech stack
- [Writing a widget](gui/widgets.md)
- [Design direction](gui/design.md)
- [Video feed widget](gui/video-feed.md): reading the video tile and its stats graphs
- [Base log](gui/base-log.md): the 900 MHz and 5 GHz stats the backend records, `base-log` to list runs and export time ranges

## Writing docs

- Put new docs in the matching folder here and add them to the list above and to the folder's `meta.json`, which orders the site's sidebar.
- Start each doc with one `# heading`: it's the page's title on the site. Don't add frontmatter.
- Update docs in the same PR as the change.
- Draw diagrams as [Mermaid](https://mermaid.js.org/) code blocks inside the page. GitHub and the site both render them.
- Write each fact once and link to it from elsewhere.
- Use relative links between docs and to code. The site turns links to docs into its own pages and links to code into GitHub links.
- A how-to guide that should read top to bottom, like [Comms setup](setup/comms.md), pulls sections from the docs that own them with a line of its own: `::embed[../rover/rover-telemetry.md#run-over-the-radio]` puts that section, without its heading, in its place. GitHub shows the line as written, so only use it in such guides.

### Docs site

The [site app](../README.md) one level up in `docs/` builds the site from this folder with [Fumadocs](https://fumadocs.dev), and Vercel deploys it on every merge to `main`. To preview your changes, from `docs/`:

```bash
pnpm install
pnpm dev
```

Then open http://localhost:3000. CI builds the site on every PR that touches `docs/`, so a broken `::embed` fails the PR.

# System overview

How the rover and the base station fit together.

- **The rover runs ROS 2** (Jazzy) on three computers on one Ethernet switch: the Jetson, telempi and mainpi. ROS topics cross between them over the switch. See [Rover computers](../setup/rover.md#rover-computers) for addresses and setup.
- **telempi owns the 900 MHz link** and the drive commands, so the rover can still be driven and still reports to the base station when the Jetson throttles or crashes. Teleop goes base → 900 MHz → telempi → mainpi → CAN, never through the Jetson.
- **`rover_telemetry` bridges ROS and MAVLink**, on telempi.
- **The base station doesn't run ROS.** `gui/backend` decodes MAVLink from the radio and streams it to the GUI, which runs as an Electron app (the only control client) on the base laptop and as a read-only viewer in browsers on the base Wi-Fi. See [GUI architecture](../gui/architecture.md).
- **Two radio links:**
  - **900 MHz** carries MAVLink: all telemetry and every command. See [MAVLink dialect](mavlink.md).
  - **5 GHz** carries video streams and media files (panoramas, science photos). It's on the rover's switch, so the base station reaches the Jetson and telempi directly. See [Video](video.md).

| Computer | Runs |
| -------- | ---- |
| Jetson Orin Nano | ZED 2i and arm cameras, CV, Nav2, panoramas, its own MediaMTX and media file server |
| telempi (Pi 4) | `rover_telemetry` and the RFD900x, joystick to drive command, the drive command mux and link-loss failsafe, the science camera with its own MediaMTX and media file server |
| mainpi (Pi 4, CAN hat) | `ros2_control` and CAN: the only interface to the motor drivers and encoders |

Which computer runs the science sequencer and the science payload nodes isn't decided yet.

```mermaid
flowchart LR
    subgraph ROVER["Rover (ROS 2, one Ethernet switch)"]
        subgraph JETSON["Jetson: perception, video, autonomy"]
            subgraph CAMPROC["Camera processes (component_container_mt, intra-process)"]
                ZED["ZED 2i driver<br/>(zed-ros2-wrapper)"]
                ARMCAM["arm camera drivers<br/>2× OV9281 (arm mission)"]
                SM["stream managers<br/>(GStreamer, H.264)"]
            end
            CAP["camera capture node<br/>image + heading"]
            NAV["Nav2"]
            CV["ArUco + object detection"]
            STITCH["cv stitcher"]
            ANNOT["pano annotator<br/>cardinal direction + scale"]
            JMEDIA["media file server<br/>(panoramas)"]
            JMTX["MediaMTX (Jetson)"]
        end

        subgraph TELEMPI["telempi: link to the base"]
            TELEM["rover_telemetry<br/>(ROS ↔ MAVLink)"]
            TELEOP["joystick to<br/>drive command"]
            MUX["drive command mux<br/>+ link-loss failsafe"]
            subgraph SCIPROC["Science camera process (science mission)"]
                SCICAM["science camera node<br/>A219"]
                SMS["stream manager<br/>(Pi hardware H.264)"]
            end
            PMEDIA["media file server<br/>(science photos)"]
            PMTX["MediaMTX (telempi)"]
        end

        subgraph MAINPI["mainpi: motors"]
            CTRL["ros2_control"]
            CAN["CAN bus<br/>motor drivers + encoders"]
        end

        subgraph SCI["Science subsystem (computer not decided)"]
            SEQ["science sequencer<br/>state machine, ROS actions:<br/>bradford / npk / pano"]
            subgraph EMB["Embedded nodes"]
                DRILL["drill"]
                MIXER["mixer"]
                SPEC["spectrophotometer"]
                NPK["NPK sensor"]
            end
        end
    end

    subgraph LINKS["Radio links"]
        R900(["900 MHz<br/>MAVLink: telemetry + all commands"])
        R5G(["5 GHz<br/>video streams + media files"])
    end

    subgraph BASE["Base station laptop (no ROS)"]
        BACK["gui/backend<br/>(Python)"]
        BMTX["MediaMTX (base)"]
        APP["gui/frontend in Electron<br/>(control client)"]
    end

    VIEW["gui/frontend in a browser<br/>(read-only viewers on base Wi-Fi)"]

    %% Inside each camera process: no serialization
    ZED -->|"images (in-process)"| SM
    ARMCAM -->|"images (in-process)"| SM
    SCICAM -->|"live video frames"| SMS

    %% Camera data to other processes
    ZED -->|"image + mag topics"| CAP
    ZED -->|"depth / point cloud"| NAV
    ARMCAM -->|"image topics"| CV

    %% Drive commands: the Jetson is only one source
    TELEM -->|"joystick"| TELEOP
    TELEOP --> MUX
    NAV -->|"autonomy"| MUX
    TELEM -->|"mode, link state"| MUX
    MUX -->|"drive command"| CTRL
    CTRL --> CAN

    %% Science sequencer control and status
    TELEM -->|"action goal: start / cancel"| SEQ
    SEQ -->|"action feedback + result<br/>(status, absorbance, NPK, ready flags)"| TELEM

    %% Bradford sequence
    SEQ -->|"1. lower / raise"| DRILL
    SEQ -->|"2. run"| MIXER
    SEQ -->|"3. measure"| SPEC
    SPEC -->|"absorbance"| SEQ
    SEQ -->|"photo of drill site"| SCICAM
    SCICAM -->|"full-res photo"| PMEDIA

    %% NPK sequence
    SEQ -->|"lower + measure"| NPK
    NPK -->|"N, P, K readings"| SEQ

    %% Pano sequence
    SEQ -->|"rotate 45° (×8)"| MUX
    SEQ -->|"capture()"| CAP
    CAP -->|"CapturedFrame"| SEQ
    SEQ -->|"stitch(frames)"| STITCH
    STITCH -->|"panorama"| ANNOT
    ANNOT -->|"annotated panorama"| SEQ
    SEQ -->|"save file"| JMEDIA

    %% Video pipeline
    SM --> JMTX
    SMS --> PMTX

    %% 900 MHz: telemetry and commands
    TELEM <--> R900
    R900 <--> BACK
    TELEM -->|"bitrate / resolution"| SM
    TELEM -->|"bitrate / resolution"| SMS

    %% 5 GHz: video and media
    JMTX -->|"on-demand pull"| R5G
    PMTX -->|"on-demand pull"| R5G
    R5G --> BMTX
    JMEDIA -->|"HTTP download"| R5G
    PMEDIA -->|"HTTP download"| R5G
    R5G --> BACK

    %% Base station to the UI
    BACK <-->|"control WebSocket<br/>(localhost only)"| APP
    BACK -->|"panoramas + photos (HTTP)"| APP
    BMTX -->|"WebRTC"| APP
    BACK -->|"viewer WebSocket, UI files,<br/>panoramas + photos (2.4 GHz Wi-Fi)"| VIEW
    BMTX -->|"WebRTC"| VIEW
```

Subsystem views:

- [Video](video.md): cameras to the GUI over 5 GHz
- [Science](science.md): science sequences and panoramas

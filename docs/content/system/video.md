# Video

Rover cameras reach the GUI over the 5 GHz link; the 900 MHz link only carries the controls.

- Each camera runs in its own process (component container) with its own stream manager, so frames reach the encoder without serialization and one camera failing doesn't stop the others. Each stream manager encodes H.264 to its own MediaMTX path: `rover/front` (ZED 2i) and `rover/arm` (OV9281). See [Video stream manager](../rover/video-stream-manager.md).
- The Jetson runs the front and arm cameras and its own MediaMTX. The science camera runs on telempi, which has a hardware H.264 encoder, with its own MediaMTX (planned). The 5 GHz radio is on the rover's switch, so the base reaches each MediaMTX directly. See [Rover computers](../setup/rover.md#rover-computers).
- Each rover MediaMTX only sends a stream over 5 GHz while someone is watching it (on-demand pull).
- The base MediaMTX pulls each stream from the rover as RTSP over UDP, so a lost packet damages one frame instead of stalling the stream while TCP retransmits. It serves the streams over WebRTC (port 18889) to the Electron app and to browser viewers.
- `gui/backend` starts the base MediaMTX, restarts it if it exits and stops it on shutdown (see [GUI setup](../setup/gui.md#base-station-video)). Video itself doesn't go through the backend. The config is `gui/backend/mediamtx/mediamtx.yml`. It pulls every path from one host, `BASE_ROVER_HOST` (the Jetson); the science camera on telempi will need a second host setting.
- The GUI's [video feed widget](../gui/video-feed.md) plays the streams and graphs the link's health.
- Bitrate and resolution are commands, so only the Electron app can change them. They travel over 900 MHz as MAVLink commands (see [MAVLink dialect](mavlink.md)).

```mermaid
flowchart LR
    subgraph ROVER["Rover (ROS 2, one Ethernet switch)"]
        subgraph JETSON["Jetson"]
            subgraph FRONTPROC["Front camera process (intra-process)"]
                ZED["ZED 2i driver<br/>(zed-ros2-wrapper)"]
                SMF["stream manager<br/>(GStreamer, H.264)"]
            end
            subgraph ARMPROC["Arm camera process (intra-process)"]
                ARMCAM["OV9281 driver<br/>(mjpeg_camera, JPEG)<br/>second OV9281 planned"]
                SMA["stream manager<br/>(JPEG decode, H.264)"]
            end
            RMTX["MediaMTX (Jetson)"]
        end
        subgraph TELEMPI["telempi"]
            subgraph SCIPROC["Science camera process (planned)"]
                SCICAM["science camera node<br/>A219 (science mission)"]
                SMS["stream manager<br/>(Pi hardware H.264)"]
            end
            PMTX["MediaMTX (telempi)"]
            TELEM["rover_telemetry<br/>(ROS ↔ MAVLink)"]
        end
    end

    subgraph LINKS["Radio links"]
        R900(["900 MHz<br/>MAVLink: commands"])
        R5G(["5 GHz<br/>video streams"])
    end

    subgraph BASE["Base station laptop (no ROS)"]
        BACK["gui/backend<br/>(Python)"]
        BMTX["MediaMTX (base)"]
        APP["gui/frontend in Electron<br/>(control client)"]
    end

    VIEW["gui/frontend in a browser<br/>(read-only viewers)"]

    %% Frames into each stream manager (no serialization)
    ZED -->|"images (in-process)"| SMF
    ARMCAM -->|"JPEGs (in-process)"| SMA
    SCICAM -->|"live video frames"| SMS

    %% Video path
    SMF -->|"H.264 rover/front"| RMTX
    SMA -->|"H.264 rover/arm"| RMTX
    SMS -->|"H.264"| PMTX
    RMTX -->|"on-demand pull<br/>(only while watched)"| R5G
    PMTX -->|"on-demand pull"| R5G
    R5G --> BMTX
    BMTX -->|"WebRTC"| APP
    BMTX -->|"WebRTC (2.4 GHz Wi-Fi)"| VIEW

    %% Control path: only the Electron app sends commands
    APP -->|"bitrate / resolution"| BACK
    BACK <--> R900
    R900 <--> TELEM
    TELEM -->|"bitrate / resolution"| SMF
    TELEM -->|"bitrate / resolution"| SMA
    TELEM -->|"bitrate / resolution"| SMS
```

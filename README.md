# CanSat Ground Control Station (GCS)

A web-based **CanSat Ground Control Station (GCS)** designed to provide real-time monitoring and mission control for a CanSat during flight. The dashboard displays telemetry data, GPS tracking, flight parameters, system status, orientation, error conditions, and live camera information through a centralized mission-control interface.

## 🚀 Project Overview

The CanSat GCS acts as the ground-side monitoring system for a CanSat mission. It receives telemetry packets through a **UART serial connection**, processes the incoming data, and presents the information through an interactive dashboard.

The system can monitor important flight parameters such as:

* Altitude
* Temperature
* Atmospheric pressure
* Battery voltage
* GPS latitude and longitude
* GPS altitude
* Number of GPS satellites
* Descent rate
* Roll, pitch, and yaw
* Payload temperature, pressure, and voltage
* Payload separation status
* Parachute deployment status
* Error conditions

The dashboard also provides mission-control commands, telemetry logging, GPS path tracking, data visualization, CSV export, and a hardware simulation mode for testing without a physical CanSat.

## ✨ Features

### 📡 Real-Time Telemetry

The system parses CSV-formatted telemetry packets and updates the dashboard with the latest CanSat measurements. The telemetry packet contains information including mission time, altitude, temperature, pressure, voltage, GPS data, orientation, payload status, and error codes.

### 📊 Live Data Visualization

Telemetry parameters are displayed using real-time line charts for:

* Altitude
* Pressure
* Temperature
* Descent Rate
* Battery Voltage

The application maintains a rolling dataset of up to 80 points for the graphs to keep the visualization responsive.

### 🗺️ GPS Tracking

The GCS uses **Leaflet** to display the CanSat's GPS position on an interactive map. The current position is represented using a marker, while the previous GPS positions are connected to form a flight path.

The dashboard also calculates the distance travelled from the initial GPS position.

### 🧭 Flight Orientation

A 2D artificial-horizon-style visualization displays the CanSat's:

* Roll
* Pitch
* Yaw

The orientation display is updated whenever new telemetry data is received.

### 🚨 Error Monitoring

The system provides a four-digit error code representing important mission conditions:

* Descent
* GPS
* Payload Separation
* Parachute

Fault conditions are highlighted on the dashboard to make abnormal mission states easier to identify.

### 🎮 Mission Control

The dashboard includes mission-control commands for:

* Manual Separation
* Emergency Parachute
* Redundant Activation
* Mission Abort

Command execution is recorded in a command log for monitoring mission-control actions.

### 📷 Live Camera

The GCS supports a browser-based live camera interface where the operator can select an available camera and start or stop the video stream.

### 🔌 Serial Communication

The application provides a serial connection interface for receiving telemetry from the CanSat. The configured communication parameters are:

```text
Baud Rate : 9600
Format    : CSV
Protocol  : UART
```

The expected packet format contains 23 telemetry fields covering container, GPS, payload, flight orientation, deployment status, and error information.

### 🧪 Hardware Simulation

A built-in simulation system allows the GCS to be tested without connecting physical CanSat hardware.

The simulator generates changing values for altitude, temperature, pressure, voltage, GPS coordinates, descent rate, roll, pitch, yaw, separation, parachute status, and error conditions.

It supports:

* Manual simulated packet injection
* Automatic telemetry simulation
* Simulated ascent and descent
* Simulated GPS movement
* Simulated sensor variations
* Simulated mission states

## 🖥️ Dashboard

The interface is organized into multiple sections:

| Section             | Purpose                                    |
| ------------------- | ------------------------------------------ |
| Telemetry           | Displays container and payload sensor data |
| Graphs              | Visualizes flight parameters               |
| GPS Tracking        | Displays CanSat location and flight path   |
| Mission Control     | Provides mission-control commands          |
| Orientation         | Displays roll, pitch and yaw               |
| Live Camera         | Displays camera stream                     |
| Telemetry Log       | Records received telemetry packets         |
| Serial / Connection | Manages UART communication                 |
| Error Monitor       | Displays mission fault conditions          |

The dashboard uses a responsive grid layout that adapts to smaller screen sizes.

## 🛠️ Technologies Used

* **HTML5** — Dashboard structure
* **CSS3** — Interface styling and responsive layout
* **JavaScript** — Telemetry processing and application logic
* **Chart.js** — Real-time telemetry graphs
* **Leaflet.js** — GPS mapping and tracking
* **Web APIs** — Serial communication and camera access
* **Canvas API** — Flight orientation visualization

## 📁 Project Structure

```text
CanSat-GCS/
│
├── index.html      # Main dashboard interface
├── styles.css      # Dashboard styling and responsive layout
├── script.js       # Telemetry processing and application logic
└── README.md       # Project documentation
```

## ⚙️ How It Works

```text
CanSat Sensors
      │
      ▼
Telemetry Packet
      │
      │ UART / CSV
      ▼
Ground Control Station
      │
      ├── Packet Parsing
      │
      ├── Telemetry Processing
      │
      ├── Error Detection
      │
      ├── GPS Tracking
      │
      └── Data Logging
      │
      ▼
Mission Control Dashboard
      │
      ├── Live Graphs
      ├── GPS Map
      ├── Orientation
      ├── Mission Status
      ├── Camera Feed
      └── Mission Commands
```



Each packet is parsed and converted into structured telemetry data before being displayed on the dashboard.

## 🎯 Objective

The main objective of this project is to develop a centralized and user-friendly **Ground Control Station for CanSat missions**, allowing mission operators to monitor flight conditions, track the CanSat's location, visualize telemetry, identify potential faults, and issue mission-control commands from a single interface.

## 🔮 Future Improvements

Potential future improvements include:

* Integration with actual CanSat flight hardware
* Cloud-based telemetry storage
* Remote GCS access
* Database integration for mission history
* Advanced telemetry analytics
* Automated anomaly detection
* Multiple CanSat support
* Authentication and operator access control
* Post-flight mission report generation
* More advanced 3D attitude visualization

## 👨‍💻 Project Status

**Status:** Development / Prototype

The current version includes a complete web-based GCS interface with telemetry visualization, GPS tracking, orientation monitoring, serial communication support, camera streaming interface, mission controls, telemetry logging, and hardware simulation.

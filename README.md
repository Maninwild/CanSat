# CanSat Ground Control Station

A browser-based ground control station for monitoring CanSat telemetry during development and flight testing. It supports validated CSV telemetry packets Web Serial input live charts GPS tracking a 2D attitude display camera preview mission logging and hardware-free simulation.

## Features

- Parses a documented 23-field telemetry packet
- Rejects malformed packets invalid GPS coordinates and invalid error codes
- Displays altitude pressure temperature descent rate and battery charts
- Tracks the current GPS position and travelled path with Leaflet
- Draws roll pitch and yaw on a Canvas-based artificial horizon
- Receives UART telemetry through the Web Serial API at 9600 baud
- Sends newline-terminated mission commands only when a serial device is connected
- Exports spreadsheet-safe telemetry CSV files
- Provides manual and automatic simulation modes
- Supports browser camera preview for a ground-station video source

## Quick start

The application is static and requires no build step.

```bash
python -m http.server 8000
```

Open `http://localhost:8000` in a Chromium-based browser. Use **Auto Sim** to test the dashboard without hardware.

Web Serial and camera access require a supported browser and a secure context. Localhost is accepted for development. Hardware commands require firmware that implements the command protocol below.

## Telemetry packet

Packets must contain exactly 23 comma-separated fields followed by a newline.

| Position | Field |
| ---: | --- |
| 1–5 | Team ID mission time packet number mode state |
| 6–14 | Altitude temperature pressure voltage GPS coordinates GPS altitude satellites descent rate |
| 15–20 | Roll pitch yaw payload temperature payload pressure payload voltage |
| 21–23 | Separation parachute four-bit error code |

Example:

```text
1234,00:15,15,FLIGHT,ASCENT,42.3,24.7,100.8,3.69,28.613900,77.209000,42.3,8,-3.2,1.0,2.0,30.0,25.0,100.7,3.64,0,0,0000
```

## Serial command protocol

The dashboard writes UTF-8 commands terminated by `\n`:

```text
CMD,SEPARATE
CMD,PARACHUTE
CMD,REDUNDANT
CMD,ABORT
```

The interface never reports a command as sent when no writable serial connection exists. Firmware acknowledgement and retry handling remain future work.

## Error code

The four bits represent descent GPS payload separation and parachute conditions in that order. `0` means nominal and `1` means a fault or active alert.

## Project structure

```text
CanSat/
├── index.html
├── styles.css
├── telemetry.js
├── script.js
├── test/telemetry.test.js
├── package.json
└── README.md
```

## Validation

```bash
npm run check
npm test
```

## Current limitations

- Serial commands use a simple text protocol and do not yet wait for hardware acknowledgements
- Camera preview uses the computer's available video devices and is not a remote RF video receiver
- Map tiles and chart libraries require internet access
- This prototype should be tested with a hardware-in-the-loop setup before flight use

## License

MIT

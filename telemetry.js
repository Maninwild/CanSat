'use strict';

(function exposeTelemetryUtils(root) {
  function numberField(value, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function integerField(value, fallback) {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function parsePacket(raw) {
    if (typeof raw !== 'string') return null;
    const fields = raw.trim().split(',').map((field) => field.trim());
    if (fields.length !== 23) return null;

    const latitude = numberField(fields[9], NaN);
    const longitude = numberField(fields[10], NaN);
    const errorCode = fields[22] || '0000';
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
    if (!/^[01]{4}$/.test(errorCode)) return null;

    return {
      teamid: fields[0],
      mtime: fields[1],
      alt: numberField(fields[5], 0),
      temp: numberField(fields[6], 25),
      pres: numberField(fields[7], 101.3),
      volt: numberField(fields[8], 3.7),
      lat: latitude,
      lon: longitude,
      galt: numberField(fields[11], 0),
      sats: integerField(fields[12], 0),
      drate: numberField(fields[13], 0),
      roll: numberField(fields[14], 0),
      pitch: numberField(fields[15], 0),
      yaw: numberField(fields[16], 0),
      p_temp: numberField(fields[17], 25),
      p_pres: numberField(fields[18], 101.3),
      p_volt: numberField(fields[19], 3.7),
      sep: fields[20] === '1',
      chute: fields[21] === '1',
      err: errorCode,
      mode: fields[3] || 'IDLE',
      state: fields[4] || 'PRE-LAUNCH'
    };
  }

  function csvCell(value) {
    let text = String(value ?? '');
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  }

  const api = Object.freeze({ csvCell, parsePacket });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.TelemetryUtils = api;
})(typeof window !== 'undefined' ? window : null);

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { csvCell, parsePacket } = require('../telemetry');

const validPacket = '1234,00:15,15,FLIGHT,ASCENT,42.3,0,100.8,0,28.6139,77.2090,42.3,8,-3.2,1,2,30,0,100.7,0,0,0,0000';

test('parses a valid 23-field telemetry packet', () => {
  const packet = parsePacket(validPacket);
  assert.equal(packet.teamid, '1234');
  assert.equal(packet.alt, 42.3);
  assert.equal(packet.err, '0000');
});

test('preserves valid zero sensor readings', () => {
  const packet = parsePacket(validPacket);
  assert.equal(packet.temp, 0);
  assert.equal(packet.volt, 0);
  assert.equal(packet.p_temp, 0);
  assert.equal(packet.p_volt, 0);
});

test('rejects malformed coordinates and error codes', () => {
  assert.equal(parsePacket(validPacket.replace('28.6139', '128.6139')), null);
  assert.equal(parsePacket(validPacket.replace('0000', '<bad>')), null);
});

test('neutralizes spreadsheet formulas in CSV cells', () => {
  assert.equal(csvCell('=HYPERLINK("bad")'), '"\'=HYPERLINK(""bad"")"');
});

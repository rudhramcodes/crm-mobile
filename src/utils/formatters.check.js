// Self-check for formatSpan: `node src/utils/formatters.check.js`
import assert from 'node:assert/strict';
import { formatSpan } from './formatters.js';

assert.equal(formatSpan(45), '45 min');
assert.equal(formatSpan(65), '1h 5m');
assert.equal(formatSpan(120), '2h');
assert.equal(formatSpan(1439), '23h 59m');
assert.equal(formatSpan(1440), '1 day');
assert.equal(formatSpan(214 * 60), '8 days');

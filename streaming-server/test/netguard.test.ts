import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPrivateAddress } from '../src/netguard.ts';

test('private and local addresses are refused', () => {
  for (const a of [
    '127.0.0.1',
    '10.1.2.3',
    '192.168.1.5',
    '172.16.0.1',
    '169.254.169.254',
    '0.0.0.0',
    '::1',
    'fd00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
  ])
    assert.equal(isPrivateAddress(a), true, a);
});
test('public addresses are allowed', () => {
  for (const a of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '2606:4700::1111'])
    assert.equal(isPrivateAddress(a), false, a);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {networkPrefix} from '../backend/network-guard.mjs';
import {eligibleBand} from '../src/release-consent.js';
test('guest release normalizes IPv6 privacy addresses to one network and mapped IPv4 to same key',()=>{
 assert.equal(networkPrefix('2001:db8:1:2::1'),networkPrefix('2001:db8:1:2:abcd:abcd:abcd:ffff'));
 assert.notEqual(networkPrefix('2001:db8:1:2::1'),networkPrefix('2001:db8:1:3::1'));
 assert.equal(networkPrefix('::ffff:192.0.2.1'),networkPrefix('192.0.2.1'));
 for(const ip of ['',null,'bad','999.1.1.1',':::', '2001:db8::1::2'])assert.throws(()=>networkPrefix(ip));
 assert.equal(eligibleBand('under13'),false);assert.equal(eligibleBand('unknown'),false);assert.equal(eligibleBand('teen-no-permission'),false);assert.equal(eligibleBand('adult'),true);assert.equal(eligibleBand('teen-with-guardian-permission'),true);
});

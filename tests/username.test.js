import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeUsername,needsUsername} from '../src/username.js';
test('usernames canonicalize ASCII and enforce boundaries',()=>{
  assert.equal(normalizeUsername('  Cool_Player9  '),'cool_player9');
  assert.equal(normalizeUsername('abc'),'abc');
  assert.equal(normalizeUsername('a'.repeat(20)),'a'.repeat(20));
  for(const v of [null,12,'ab','a'.repeat(21),'bad name','élan','name-123','<script>','Ａbc','admin','ADMIN_2','_a_d_m_i_n_','mod1','support_foo','official','HotCometGames','OneShotPrompt']) {
    assert.throws(()=>normalizeUsername(v));assert.equal(needsUsername(v),true);
  }
  assert.equal(needsUsername('player_'+'a'.repeat(32)),true);
  assert.equal(needsUsername('cool_player9'),false);
});

import { expect, test } from 'vitest';
import { OneLine, oneLine } from '../src/game/oneline.ts';

function fake(ext = false) {
  const log: string[] = []; let asked = 0;
  const gl = { SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3, LINK_STATUS: 4, getExtension: () => (ext ? {} : null), isContextLost: () => false,
    compileShader: (s: object) => { log.push(`compile ${s}`); }, linkProgram: (p: { n: string }) => { log.push(`link ${p.n}`); }, getAttachedShaders: (p: { s: object[] }) => p.s,
    getProgramParameter: (p: { n: string }) => { log.push(`ask ${p.n}`); return true; }, getShaderParameter: () => true, deleteProgram: () => {}, flush: () => {}, fenceSync: () => { asked = 0; return {}; }, getSyncParameter: () => (++asked > 2 ? 3 : 0), deleteSync: () => { log.push('through'); },
    getProgramInfoLog: () => '', useProgram: (p: { n: string }) => { log.push(`use ${p?.n}`); }, getUniformLocation: () => 0, getAttribLocation: () => 0, getActiveUniform: () => 0, getActiveAttrib: () => 0, getUniformBlockIndex: () => 0, validateProgram: () => {} };
  const add = (n: string) => { const s = ['v', 'f'].map((k) => ({ toString: () => n + k })), p = { n, s }; for (const x of s) gl.compileShader(x); gl.linkProgram(p); return p; };
  return { gl: gl as unknown as WebGL2RenderingContext, raw: gl, log, add };
}

test('programs are built one after the other, and asked about only when the card is through', async () => {
  const f = fake(), one = new OneLine(f.gl); f.add('a'); f.add('b'); expect(f.log).toEqual([]); expect(one.left).toBe(2);
  await one.drain(); expect(f.log).toEqual(['compile av', 'compile af', 'link a', 'through', 'ask a', 'compile bv', 'compile bf', 'link b', 'through', 'ask b']); expect(one.left).toBe(0); expect(one.forced).toBe(0);
});
test('a picture that cannot wait gets its own program and no other', () => {
  const f = fake(), one = new OneLine(f.gl); f.add('a'); const b = f.add('b'); f.raw.useProgram(b); expect(f.log).toEqual(['compile bv', 'compile bf', 'link b', 'use b']); expect(one.left).toBe(1); expect(one.forced).toBe(1);
});
test('nothing is changed in a browser that builds them side by side', () => { const f = fake(true); expect(oneLine(f.gl)).toBeNull(); f.add('a'); expect(f.log).toEqual(['compile av', 'compile af', 'link a']); });

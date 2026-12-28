import * as THREE from 'three';
import type { BuiltRoom, RoomCtx } from './index.ts';

/** Placeholder: bare table and chairs until the real room lands. */
export async function build(ctx: RoomCtx): Promise<BuiltRoom> {
  const { root, kit } = ctx;
  root.add(await kit.tableSet());
  root.add(kit.keyLight());
  return { environment: kit.plainEnvironment(), background: new THREE.Color(0x15110e), exposure: 1, gags: [] };
}

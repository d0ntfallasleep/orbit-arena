import {
  type EntityState,
  type Input,
  type Seq,
  dt,
} from "@orbit/shared/protocol.ts";
import { integrate } from "@orbit/shared/sim/ship.ts";
export function reconcile(
  base: EntityState,
  commands: readonly Input[],
  ack: Seq,
) {
  let state = base;
  for (const cmd of commands)
    if (cmd.seq > ack) state = { ...state, ...integrate(state, cmd, dt) };
  return state;
}

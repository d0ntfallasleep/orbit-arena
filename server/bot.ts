import { type Input, sequence } from "@orbit/shared/protocol.ts";
import { offset } from "@orbit/shared/sim/behaviors.ts";
import type { World } from "@orbit/shared/sim/world.ts";
export class Bot {
  constructor(readonlySlot: number) {
    this.slot = readonlySlot;
  }
  readonly slot: number;
  input(world: World, tick: number): Input {
    const ships = [...world.ofKind("ship")];
    const own = ships.find((s) => s.slot === this.slot);
    let turn: Input["turn"] = 0;
    if (own) {
      let closest = Number.POSITIVE_INFINITY;
      for (const ship of ships) {
        if (ship === own) continue;
        const d = offset(own.pos, ship.pos);
        if (d.length() >= closest) continue;
        closest = d.length();
        const aim = Math.atan2(d.y, d.x) + (closest < 75 ? Math.PI / 2 : 0);
        const error = Math.atan2(
          Math.sin(aim - own.angle),
          Math.cos(aim - own.angle),
        );
        turn = Math.abs(error) < 0.08 ? 0 : error > 0 ? 1 : -1;
      }
    }
    return {
      type: "input",
      v: 1,
      seq: sequence.parse(tick),
      turn,
      thrust: true,
      fire: true,
    };
  }
}

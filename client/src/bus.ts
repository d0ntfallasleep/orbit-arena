export class Bus<Events extends object> extends EventTarget {
  on<K extends keyof Events & string>(type: K, fn: (value: Events[K]) => void) {
    this.addEventListener(type, (event) => {
      // emit нижче створює CustomEvent саме з payload цієї події.
      fn((event as CustomEvent<Events[K]>).detail);
    });
  }
  emit<K extends keyof Events & string>(type: K, value: Events[K]) {
    this.dispatchEvent(new CustomEvent(type, { detail: value }));
  }
}
export type GameEvents = {
  fired: undefined;
  hit: undefined;
  exploded: undefined;
};

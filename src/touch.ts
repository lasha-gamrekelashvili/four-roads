type Point = { x: number; y: number };
export type Pair = Point & { span: number };

const tapSlop = 10;

// Track only contacts that began on the board. After a multi-touch gesture
// the remaining finger is inert until all contacts have lifted.
export class BoardTouch {
  private contacts = new Map<number, Point>();
  private origin: Point | null = null;
  private turning = false;

  get pending() {
    return this.origin && !this.turning ? this.origin : null;
  }

  begin(id: number, x: number, y: number, skipTap = false) {
    this.contacts.set(id, { x, y });
    this.origin = this.contacts.size === 1 && !skipTap ? { x, y } : null;
    this.turning = this.contacts.size === 1 && skipTap;
  }

  private pair(): Pair {
    const [a, b] = this.contacts.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)) };
  }

  move(id: number, x: number, y: number) {
    const last = this.contacts.get(id);
    if (!last) return;
    const before = this.contacts.size === 2 ? this.pair() : null;
    this.contacts.set(id, { x, y });
    if (before) return { before, after: this.pair() };
    if (this.contacts.size !== 1) return;
    if (this.pending && Math.hypot(x - this.pending.x, y - this.pending.y) >= tapSlop) this.turning = true;
    if (this.turning) return { turn: last.x - x };
  }

  end(id: number, x: number, y: number) {
    if (!this.contacts.delete(id)) return false;
    const tap = this.pending;
    this.origin = null;
    this.turning = false;
    return !!tap && Math.hypot(x - tap.x, y - tap.y) < tapSlop;
  }

  clear() {
    this.contacts.clear();
    this.origin = null;
    this.turning = false;
  }
}

// Horizontal and vertical offsets from the camera target to a contact on
// the ground plane. Account for perspective toward the far side of the map.
export function fingerOffset(p: Point, distance: number, width: number, height: number, fov: number, tilt: number) {
  const focal = height / (2 * Math.tan((fov * Math.PI) / 360));
  const y = p.y - height / 2;
  const scale = distance / (focal + y / Math.tan(tilt));
  return { x: (p.x - width / 2) * scale, y: y * scale };
}

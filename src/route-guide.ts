import { Vector3, type Camera } from 'three';
import type { Stop } from './streets.ts';

type Destination = 'keep' | 'stockhouse' | 'street' | 'preview';
type Point = { x: number; y: number };

// Follow the courier's actual ground heights. Draw in screen space so even
// at the widest zoom the line stays fine and the direction is legible.
export class RouteGuide {
  private world = new Vector3();
  private points: Point[] = [];
  private curve: Point[] = [];

  draw(c: CanvasRenderingContext2D, camera: Camera, route: Stop[], end: Destination, time: number) {
    const points = this.points;
    let n = 0;
    for (const stop of route) {
      const p = this.world.set(stop.x, stop.y + .115, stop.z).project(camera);
      if (p.z < -1 || p.z > 1) {
        // A long road can go behind the camera. Never connect across that gap.
        if (n) this.trace(c, n, end, time, false);
        n = 0;
        continue;
      }
      const point = points[n++] ??= {x: 0, y: 0};
      point.x = (1 + p.x) * innerWidth / 2;
      point.y = (1 - p.y) * innerHeight / 2;
    }
    if (n) this.trace(c, n, end, time, true);
  }

  private trace(c: CanvasRenderingContext2D, n: number, end: Destination, time: number, finish: boolean) {
    const stops = this.points, first = stops[0], last = stops[n - 1];
    const delivery = end === 'keep' || end === 'stockhouse';
    if (!delivery && n < 2) return;
    // Sample the same gentle curve for the ink and the moving arrowheads.
    // At a right-angle turn this keeps them on the line and rotates them gradually.
    const points = this.curve;
    let count = 0;
    const add = (x: number, y: number) => {
      const p = points[count++] ??= {x: 0, y: 0};
      p.x = x;
      p.y = y;
    };
    add(first.x, first.y);
    for (let i = 1; i < n - 1; i++) {
      const a = stops[i-1], b = stops[i], d = stops[i+1];
      const ax = (a.x - b.x) / 2, ay = (a.y - b.y) / 2;
      const dx = (d.x - b.x) / 2, dy = (d.y - b.y) / 2;
      if (Math.abs(ax * dy - ay * dx) < .5) continue;
      for (let j = 0; j <= 6; j++) {
        const u = j / 6;
        add(b.x + (1-u)**2 * ax + u*u * dx, b.y + (1-u)**2 * ay + u*u * dy);
      }
    }
    add(last.x, last.y);
    c.save();
    c.lineJoin = c.lineCap = 'round';
    c.beginPath();
    c.moveTo(first.x, first.y);
    for (let i = 1; i < count; i++) c.lineTo(points[i].x, points[i].y);
    if (end === 'preview') c.setLineDash([5, 6]);
    c.lineWidth = delivery ? 5 : 4;
    c.strokeStyle = '#633c23b0';
    c.stroke();
    c.lineWidth = delivery ? 2.6 : 2;
    c.strokeStyle = delivery ? '#ffce60' : '#ffeaab';
    c.stroke();
    c.setLineDash([]);
    if (delivery) {
      // The bright tips move towards the destination, including on a still
      // frame where their shape alone should say which way the load travels.
      let next = (12 + time * 27) % 54;
      for (let i = 1; i < count; i++) {
        const a = points[i - 1], b = points[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const length = Math.hypot(dx, dy);
        // Skip long projected segments that are entirely outside the viewport.
        if (Math.max(a.x,b.x) < -10 || Math.min(a.x,b.x) > innerWidth + 10 ||
            Math.max(a.y,b.y) < -10 || Math.min(a.y,b.y) > innerHeight + 10) {
          next = (next - length % 54 + 54) % 54;
          continue;
        }
        while (next < length) {
          const x = a.x + dx * next / length, y = a.y + dy * next / length;
          if (!finish || Math.hypot(last.x - x, last.y - y) > 17) {
            c.save();
            c.translate(x, y);
            c.rotate(Math.atan2(dy, dx));
            c.beginPath();
            c.moveTo(-2.5, -3.5);
            c.lineTo(2.5, 0);
            c.lineTo(-2.5, 3.5);
            c.lineWidth = 4.6;
            c.strokeStyle = '#794722';
            c.stroke();
            c.lineWidth = 2.4;
            c.strokeStyle = '#fff9ce';
            c.stroke();
            c.restore();
          }
          next += 54;
        }
        next -= length;
      }
      if (finish) {
        c.translate(last.x, last.y);
        c.beginPath();
        c.arc(0, 0, 9, 0, Math.PI * 2);
        c.fillStyle = '#354832';
        c.fill();
        c.lineWidth = 1.6;
        c.strokeStyle = '#ffe4a3';
        c.stroke();
        c.fillStyle = '#fff2bd';
        c.fillRect(-4, -1.5, 8, 6);
        if (end === 'keep') {
          for (const x of [-5, -1.2, 2.6]) c.fillRect(x, -4.5, 2.4, 3.5);
        } else {
          c.beginPath();
          c.moveTo(-6, -1);
          c.lineTo(0, -5.5);
          c.lineTo(6, -1);
          c.fill();
        }
        c.fillStyle = '#354832';
        c.fillRect(-1.3, 1, 2.6, 4);
      }
    }
    c.restore();
  }
}

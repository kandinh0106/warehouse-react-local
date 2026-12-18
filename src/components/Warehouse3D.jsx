import { useEffect, useRef, useState } from 'react';

const RACKS = ['A', 'B', 'C', 'D'];
const BAYS = Array.from({ length: 10 }, (_, index) => index + 1);
const LEVELS = Array.from({ length: 4 }, (_, index) => index + 1);
const slotName = (rack, bay, level) => `${rack}-${String(bay).padStart(2, '0')}-T${level}`;

function project(point, view) {
  const [x, y, z] = point;
  const cosY = Math.cos(view.yaw), sinY = Math.sin(view.yaw);
  const cosX = Math.cos(view.pitch), sinX = Math.sin(view.pitch);
  const turnedX = x * cosY - z * sinY;
  const turnedZ = x * sinY + z * cosY;
  return [turnedX, y * cosX - turnedZ * sinX, y * sinX + turnedZ * cosX];
}

function drawWarehouse(canvas, products, selected, view) {
  const bounds = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, bounds.width * ratio);
  canvas.height = Math.max(1, bounds.height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, bounds.width, bounds.height);
  ctx.fillStyle = '#f7f9fc';
  ctx.fillRect(0, 0, bounds.width, bounds.height);

  const rackSpacing = 2.25;
  const center = [4.5, 1.5, rackSpacing * 1.5];
  const scale = Math.min(bounds.width / 17, bounds.height / 12) * view.zoom;
  const origin = [bounds.width * 0.5, bounds.height * 0.56];
  const transform = point => {
    const p = project([point[0] - center[0], point[1] - center[1], point[2] - center[2]], view);
    return [origin[0] + p[0] * scale, origin[1] - p[1] * scale, p[2]];
  };
  const drawFloorArea = (z1, z2, color) => {
    const corners = [[-0.35,-0.12,z1],[9.25,-0.12,z1],[9.25,-0.12,z2],[-0.35,-0.12,z2]].map(transform);
    ctx.beginPath();
    corners.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };

  // Floor and marked aisles between each pair of rack rows.
  drawFloorArea(-0.8, rackSpacing * 3 + 0.8, '#edf1f5');
  for (let aisle = 0; aisle < 3; aisle += 1) {
    const aisleStart = aisle * rackSpacing + 0.72;
    const aisleEnd = (aisle + 1) * rackSpacing;
    drawFloorArea(aisleStart, aisleEnd, '#e4f0e9');
    const centerZ = (aisleStart + aisleEnd) / 2;
    const left = transform([-0.35, -0.1, centerZ]);
    const right = transform([9.25, -0.1, centerZ]);
    ctx.beginPath();
    ctx.moveTo(left[0], left[1]);
    ctx.lineTo(right[0], right[1]);
    ctx.strokeStyle = '#78a78d';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const inventory = new Map(products.filter(p => p.location && p.quantity > 0).map(p => [p.location, p]));
  const cubes = [];

  RACKS.forEach((rack, rackIndex) => BAYS.forEach(bay => LEVELS.forEach(level => {
    const name = slotName(rack, bay, level);
    const x = bay - 1, y = level - 1, z = rackIndex * rackSpacing;
    const corners = [[x,y,z],[x+0.88,y,z],[x+0.88,y+0.82,z],[x,y+0.82,z],[x,y,z+0.72],[x+0.88,y,z+0.72],[x+0.88,y+0.82,z+0.72],[x,y+0.82,z+0.72]];
    const points = corners.map(transform);
    cubes.push({ name, points, depth: points.reduce((sum, p) => sum + p[2], 0) / 8, product: inventory.get(name) });
  })));

  cubes.sort((a, b) => a.depth - b.depth);
  for (const cube of cubes) {
    const { points, product, name } = cube;
    const active = name === selected;
    const fill = product ? '#f3a45f' : '#dce4ed';
    const faces = [[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
    faces.forEach((face, faceIndex) => {
      ctx.beginPath();
      face.forEach((index, i) => i ? ctx.lineTo(points[index][0], points[index][1]) : ctx.moveTo(points[index][0], points[index][1]));
      ctx.closePath();
      ctx.fillStyle = faceIndex === 1 ? fill : faceIndex === 3 ? (product ? '#dc8741' : '#c3cfdd') : (product ? '#e89a53' : '#d1dbe6');
      ctx.fill();
      ctx.strokeStyle = active ? '#1767c2' : '#91a1b3';
      ctx.lineWidth = active ? 1.5 : 0.55;
      ctx.stroke();
    });
  }

  ctx.fillStyle = '#52667d';
  ctx.font = '12px Arial';
  RACKS.forEach((rack, index) => {
    const p = transform([4.5, 4.35, index * rackSpacing + 0.3]);
    ctx.fillText(`Dãy ${rack}`, p[0] - 18, p[1]);
  });
  for (let aisle = 0; aisle < 3; aisle += 1) {
    const p = transform([4.5, -0.05, aisle * rackSpacing + 1.48]);
    ctx.fillStyle = '#547361';
    ctx.font = '10px Arial';
    ctx.fillText(`LỐI ĐI ${aisle + 1}`, p[0] - 22, p[1]);
  }
  return cubes;
}

export default function Warehouse3D({ products, selected, onSelect }) {
  const canvasRef = useRef(null);
  const cubesRef = useRef([]);
  const dragRef = useRef(null);
  const [view, setView] = useState({ yaw: -0.48, pitch: 0.62, zoom: 1 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const render = () => { cubesRef.current = drawWarehouse(canvas, products, selected, view); };
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    render();
    return () => observer.disconnect();
  }, [products, selected, view]);

  function pointerDown(event) {
    dragRef.current = { x: event.clientX, y: event.clientY, yaw: view.yaw, pitch: view.pitch, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function pointerMove(event) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    setView(v => ({ ...v, yaw: drag.yaw + dx * 0.008, pitch: Math.max(-0.3, Math.min(1.35, drag.pitch + dy * 0.006)) }));
  }
  function pointerUp(event) {
    const drag = dragRef.current;
    if (drag && !drag.moved) {
      const rect = event.currentTarget.getBoundingClientRect();
      let closest = null, distance = 20;
      for (const cube of cubesRef.current) {
        const p = cube.points.reduce((sum, point) => [sum[0] + point[0] / 8, sum[1] + point[1] / 8], [0, 0]);
        const d = Math.hypot(p[0] - (event.clientX - rect.left), p[1] - (event.clientY - rect.top));
        if (d < distance) { closest = cube.name; distance = d; }
      }
      if (closest) onSelect(closest);
    }
    dragRef.current = null;
  }
  function zoom(event) { event.preventDefault(); setView(v => ({ ...v, zoom: Math.max(0.55, Math.min(1.8, v.zoom * (event.deltaY < 0 ? 1.1 : 0.9))) })); }

  return <div className="warehouse3d-wrap">
    <div className="warehouse3d-tools"><span>Kéo để xoay · Cuộn để phóng to/thu nhỏ · Chọn ô để xem hàng</span><div><button onClick={() => setView(v => ({ ...v, zoom: Math.min(1.8, v.zoom * 1.15) }))}>＋</button><button onClick={() => setView(v => ({ ...v, zoom: Math.max(0.55, v.zoom / 1.15) }))}>−</button><button onClick={() => setView({ yaw: -0.48, pitch: 0.62, zoom: 1 })}>Đặt lại</button></div></div>
    <canvas ref={canvasRef} className="warehouse3d-canvas" aria-label="Sơ đồ kho 3D tương tác" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={() => { dragRef.current = null }} onWheel={zoom}/>
  </div>;
}

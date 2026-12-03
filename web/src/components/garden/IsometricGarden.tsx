"use client";

import { useEffect, useRef, useState } from "react";
import {
  AmbientLight, BoxGeometry, Color, CylinderGeometry, DataTexture, DirectionalLight,
  Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, OrthographicCamera,
  PCFShadowMap, PlaneGeometry, RepeatWrapping, Scene, ShadowMaterial, Shape, ShapeGeometry, SphereGeometry,
  WebGLRenderer, ExtrudeGeometry,
} from "three";
import type { BufferGeometry, Material, Texture } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { bounds } from "@/lib/garden/geometry";
import type { Polygon } from "@/lib/garden/geometry";
import type { Material as SurfaceMaterial } from "@/lib/garden/model";
import type { QuantifiedZone } from "@/lib/garden/quantities";

const surfaceColours: Record<SurfaceMaterial, number> = {
  turf: 0x83a655, meadow: 0x9fac63, mulch: 0x795944, compost: 0x635347,
  slabs: 0xbcc4b7, stone: 0xd6b996, gravel: 0xd8c59b, play: 0xaa784b,
};
const canopyColours = [0x476f47, 0x5d874a, 0x718f47, 0x3e764f].map((value) => new Color(value));

function pavingTexture() {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const joint = row % 32 < 2 || (column + (row >= 32 ? 16 : 0)) % 32 < 2;
      const shade = joint ? 166 : 239 + ((row * 11 + column * 7) % 11);
      pixels.set([shade, shade, shade, 255], 4 * (row * size + column));
    }
  }
  const texture = new DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(0.8, 0.8);
  texture.needsUpdate = true;
  return texture;
}

function surface(outline: Polygon, height: number, depth: number, colour: number, map?: Texture) {
  const shape = new Shape();
  outline.forEach(({ x, y }, index) => index ? shape.lineTo(x, -y) : shape.moveTo(x, -y));
  shape.closePath();
  const geometry = depth > 0 ? new ExtrudeGeometry(shape, { depth, bevelEnabled: false }) : new ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ color: colour, roughness: 0.86, map: map ?? null }));
  mesh.position.y = height;
  mesh.receiveShadow = true;
  mesh.castShadow = depth > 0;
  return mesh;
}

type Instance = { x: number; y: number; z: number; scale?: number; colour?: Color };
function instances(model: Group, geometry: BufferGeometry, colour: number, parts: Instance[]) {
  if (!parts.length) {
    geometry.dispose();
    return;
  }
  const mesh = new InstancedMesh(geometry, new MeshStandardMaterial({ color: colour, roughness: 0.9 }), parts.length);
  const matrix = new Matrix4();
  parts.forEach(({ x, y, z, scale = 1, colour }, index) => {
    mesh.setMatrixAt(index, matrix.makeScale(scale, scale, scale).setPosition(x, y, z));
    if (colour) mesh.setColorAt(index, colour);
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  model.add(mesh);
}

function populate(model: Group, site: Polygon, zones: readonly QuantifiedZone[], exclusions: readonly Polygon[]) {
  model.add(surface(site, -0.55, 0.55, 0x637055));
  let pavers: Texture | undefined;
  zones.forEach(({ zone }) => {
    const hardscape = zone.type === "path" || zone.type === "patio";
    const paved = zone.material === "slabs" || zone.material === "stone";
    const texture = paved ? (pavers ??= pavingTexture()) : undefined;
    model.add(surface(zone.outline, 0.012, hardscape ? 0.065 : 0.018,
      zone.material ? surfaceColours[zone.material] : 0x819078, texture));
  });
  exclusions.forEach((outline) => model.add(surface(outline, 0, 0.23, 0x8d8d83)));

  const trunks: Instance[] = [];
  const crowns: Instance[] = [];
  const shrubs: Instance[] = [];
  const seats: Instance[] = [];
  const frames: Instance[] = [];
  let index = 0;
  for (const { elements } of zones) {
    for (const { kind, point: { x, y: z } } of elements) {
      const colour = canopyColours[index % canopyColours.length];
      const scale = 0.8 + (index++ % 7) * 0.055;
      if (kind === "tree") {
        trunks.push({ x, y: 1.05 * scale, z, scale });
        crowns.push(
          { x, y: 2.55 * scale, z, scale, colour },
          { x: x - 0.55 * scale, y: 2.15 * scale, z, scale: scale * 0.73, colour },
          { x: x + 0.48 * scale, y: 2.1 * scale, z: z + 0.25 * scale, scale: scale * 0.71, colour },
        );
      } else if (kind === "shrub") {
        shrubs.push({ x, y: 0.38 * scale, z, scale, colour });
      } else {
        frames.push({ x: x - 0.45, y: 0.25, z }, { x: x + 0.45, y: 0.25, z });
        seats.push({ x, y: 0.49, z });
      }
    }
  }
  instances(model, new CylinderGeometry(0.07, 0.12, 2, 7), 0x74553e, trunks);
  instances(model, new SphereGeometry(1.02, 8, 6), 0xffffff, crowns);
  instances(model, new SphereGeometry(0.46, 8, 5), 0xffffff, shrubs);
  instances(model, new BoxGeometry(1.35, 0.09, 0.51), 0xa77b50, seats);
  instances(model, new BoxGeometry(0.1, 0.44, 0.35), 0x414944, frames);
}

function clearModel(model: Group) {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  model.traverse((object) => {
    if (object instanceof Mesh) {
      geometries.add(object.geometry);
      if (object.material instanceof MeshStandardMaterial) {
        materials.add(object.material);
        if (object.material.map) textures.add(object.material.map);
      }
    }
    if (object instanceof InstancedMesh) object.dispose();
  });
  model.clear();
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  textures.forEach((texture) => texture.dispose());
}

export function IsometricGarden({ site, exclusions, zones, onFallback }: {
  site: Polygon;
  exclusions: readonly Polygon[];
  zones: readonly QuantifiedZone[];
  onFallback: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<{ model: Group; fit: (site: Polygon) => void; turn: (angle: number) => void; draw: () => void }>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const element = host.current!;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true });
    } catch {
      setUnavailable(true);
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.domElement.setAttribute("aria-hidden", "true");
    element.appendChild(renderer.domElement);
    const scene = new Scene();
    scene.background = new Color(0xe1e7db);
    const model = new Group();
    scene.add(model);
    const ground = new Mesh(new PlaneGeometry(2, 2), new ShadowMaterial({ opacity: 0.22 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.57;
    ground.receiveShadow = true;
    scene.add(ground, new AmbientLight(0xf2f5e3, 1.65));
    const sun = new DirectionalLight(0xffeed5, 2.1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.045;
    scene.add(sun, sun.target);
    const camera = new OrthographicCamera();
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minPolarAngle = 0.32;
    controls.maxPolarAngle = 1.34;
    controls.minZoom = 0.5;
    controls.maxZoom = 3.5;
    let radius = 30;
    const draw = () => renderer.render(scene, camera);
    const resize = () => {
      const width = Math.max(1, element.clientWidth);
      const height = Math.max(1, element.clientHeight);
      const aspect = width / height;
      const halfHeight = radius * 0.51 / Math.min(1, aspect);
      camera.left = -halfHeight * aspect;
      camera.right = halfHeight * aspect;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      draw();
    };
    world.current = {
      model, draw,
      fit(outline) {
        const { minX, minY, width, depth } = bounds(outline);
        radius = Math.max(6, Math.hypot(width, depth));
        controls.target.set(minX + width / 2, 0.9, minY + depth / 2);
        camera.position.set(radius, radius * 0.82, radius).add(controls.target);
        camera.zoom = 1;
        camera.near = 0.1;
        camera.far = radius * 8;
        sun.target.position.copy(controls.target);
        sun.position.set(-radius * 0.55, radius, -radius * 0.35).add(controls.target);
        Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, far: radius * 4 });
        sun.shadow.camera.updateProjectionMatrix();
        ground.position.x = controls.target.x;
        ground.position.z = controls.target.z;
        ground.scale.setScalar(radius * 0.68);
        controls.update();
        resize();
      },
      turn(angle) {
        const offset = camera.position.clone().sub(controls.target);
        const x = offset.x * Math.cos(angle) - offset.z * Math.sin(angle);
        const z = offset.x * Math.sin(angle) + offset.z * Math.cos(angle);
        camera.position.set(x, offset.y, z).add(controls.target);
        controls.update();
        draw();
      },
    };
    controls.addEventListener("change", draw);
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => {
      world.current = null;
      observer.disconnect();
      controls.dispose();
      clearModel(model);
      ground.geometry.dispose();
      ground.material.dispose();
      sun.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => { world.current?.fit(site); }, [site]);
  useEffect(() => {
    const current = world.current;
    if (!current) return;
    clearModel(current.model);
    populate(current.model, site, zones, exclusions);
    current.draw();
  }, [site, zones, exclusions]);

  if (unavailable) return <div className="garden-canvas-message">
    <p>3D preview needs WebGL.</p>
    <button className="garden-button" type="button" onClick={onFallback}>Show the plan</button>
  </div>;
  return <div className="garden-orbit">
    <div className="garden-three" ref={host} role="img" aria-label="Isometric view of the generated garden" />
    <div className="garden-orbit-controls">
      <button className="garden-button" type="button" aria-label="Rotate garden left" onClick={() => world.current?.turn(-Math.PI / 4)}>↶</button>
      <button className="garden-button" type="button" onClick={() => world.current?.fit(site)}>Reset view</button>
      <button className="garden-button" type="button" aria-label="Rotate garden right" onClick={() => world.current?.turn(Math.PI / 4)}>↷</button>
    </div>
    <span className="garden-orbit-hint">Drag to orbit · Scroll to zoom</span>
  </div>;
}

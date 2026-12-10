"use client";

import { useEffect, useRef } from "react";

/**
 * The hero scene. Nova is a star that goes off: points leave the centre in a burst and settle into
 * three orbits, one per thing the platform joins (developers, projects, teams). A few thin lines
 * then link a developer to a project. Decoration only (aria-hidden): it carries no data.
 *
 * - three.js is loaded on demand, so it never weighs on pages that do not show the scene.
 * - Reduced motion: a single settled frame, no burst, no rotation, no pointer tracking.
 * - No WebGL (or any failure): the canvas is simply not added and the static backdrop remains.
 * - Rendering pauses while the page is hidden or the scene is off screen.
 */

// Brand colours (CLAUDE.md): purple, blue, green.
const ORBITS = [
  { color: 0x8b73ff, radius: 1.0, tilt: 0.0, count: 420 }, // developers
  { color: 0x3995ff, radius: 1.55, tilt: 0.55, count: 320 }, // projects
  { color: 0x32c98a, radius: 2.1, tilt: -0.4, count: 220 }, // teams
] as const;

const BURST_SECONDS = 2.6;
const easeOutBack = (t: number) => {
  const c1 = 1.2;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export function NovaBurst({ className }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;

    let disposed = false;
    let cleanup: (() => void) | undefined;

    (async () => {
      const THREE = await import("three");
      if (disposed) return;

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
      } catch {
        return; // No WebGL: the static backdrop stays.
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setClearColor(0x000000, 0);
      const canvas = renderer.domElement;
      canvas.setAttribute("aria-hidden", "true");
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
      element.appendChild(canvas);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
      camera.position.set(0, 0.2, 4.9);

      // Soft round sprite shared by every point.
      const sprite = (() => {
        const size = 64;
        const c = document.createElement("canvas");
        c.width = c.height = size;
        const g = c.getContext("2d")!;
        const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        grad.addColorStop(0, "rgba(255,255,255,1)");
        grad.addColorStop(0.35, "rgba(255,255,255,0.55)");
        grad.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = grad;
        g.fillRect(0, 0, size, size);
        return new THREE.CanvasTexture(c);
      })();

      const root = new THREE.Group();
      scene.add(root);

      type Orbit = {
        points: InstanceType<typeof THREE.Points>;
        positions: Float32Array;
        targets: Float32Array;
        origins: Float32Array;
        delays: Float32Array;
      };

      const orbits: Orbit[] = ORBITS.map((orbit, index) => {
        const positions = new Float32Array(orbit.count * 3);
        const targets = new Float32Array(orbit.count * 3);
        const origins = new Float32Array(orbit.count * 3);
        const delays = new Float32Array(orbit.count);
        for (let i = 0; i < orbit.count; i++) {
          const angle = Math.random() * Math.PI * 2;
          // A ring with some thickness, so it reads as an orbit and not as a wire.
          const spread = (Math.random() - 0.5) * 0.16 * (1 + index * 0.5);
          const r = orbit.radius + spread;
          const lift = (Math.random() - 0.5) * 0.09 * (1 + index);
          targets.set([Math.cos(angle) * r, lift, Math.sin(angle) * r], i * 3);
          // The burst: every point starts near the centre and is flung outwards.
          const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
          origins.set([dir.x * 0.08, dir.y * 0.08, dir.z * 0.08], i * 3);
          delays[i] = Math.random() * 0.35;
        }
        positions.set(reduced ? targets : origins);

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        const material = new THREE.PointsMaterial({
          color: orbit.color,
          size: 0.075 - index * 0.008,
          map: sprite,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          sizeAttenuation: true,
        });
        const points = new THREE.Points(geometry, material);
        points.rotation.x = orbit.tilt;
        root.add(points);
        return { points, positions, targets, origins, delays };
      });

      // The star at the centre.
      const core = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: sprite, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      core.scale.setScalar(reduced ? 0.7 : 2.6);
      root.add(core);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: sprite, color: 0x7657f6, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      halo.scale.setScalar(reduced ? 2.2 : 6);
      root.add(halo);

      // Matches: thin lines from a developer to a project, drawn once the points have settled.
      const linkGeometry = new THREE.BufferGeometry();
      const linkPositions: number[] = [];
      const developers = orbits[0];
      const projects = orbits[1];
      const toWorld = (orbit: Orbit, index: number) =>
        new THREE.Vector3(orbit.targets[index], orbit.targets[index + 1], orbit.targets[index + 2]).applyEuler(orbit.points.rotation);
      for (let k = 0; k < 14; k++) {
        const a = Math.floor((Math.random() * developers.targets.length) / 3) * 3;
        const from = toWorld(developers, a);
        // The closest project among a handful of candidates: a short, believable match.
        let best: InstanceType<typeof THREE.Vector3> | null = null;
        for (let n = 0; n < 40; n++) {
          const to = toWorld(projects, Math.floor((Math.random() * projects.targets.length) / 3) * 3);
          if (!best || to.distanceTo(from) < best.distanceTo(from)) best = to;
        }
        if (best) linkPositions.push(from.x, from.y, from.z, best.x, best.y, best.z);
      }
      linkGeometry.setAttribute("position", new THREE.Float32BufferAttribute(linkPositions, 3));
      const linkMaterial = new THREE.LineBasicMaterial({ color: 0xf4f5fa, transparent: true, opacity: reduced ? 0.22 : 0, depthWrite: false });
      root.add(new THREE.LineSegments(linkGeometry, linkMaterial));

      const resize = () => {
        const { clientWidth: w, clientHeight: h } = element;
        if (w === 0 || h === 0) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // Keep the whole system in view on narrow screens.
        camera.position.z = w / h < 1 ? (4.9 / Math.max(w / h, 0.55)) * 0.85 : 4.9;
        camera.updateProjectionMatrix();
      };
      const observer = new ResizeObserver(resize);
      observer.observe(element);
      resize();

      const pointer = { x: 0, y: 0 };
      const onPointer = (event: PointerEvent) => {
        const rect = element.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
        pointer.y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      };
      if (!reduced) window.addEventListener("pointermove", onPointer, { passive: true });

      let visible = true;
      const intersection = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
      });
      intersection.observe(element);

      const startedAt = performance.now();
      let frame = 0;
      const tick = () => {
        frame = requestAnimationFrame(tick);
        if (!visible || document.hidden) return;
        const t = (performance.now() - startedAt) / 1000;

        if (!reduced) {
          for (const orbit of orbits) {
            const count = orbit.delays.length;
            for (let i = 0; i < count; i++) {
              const progress = Math.min(1, Math.max(0, (t - orbit.delays[i]) / BURST_SECONDS));
              const e = easeOutBack(progress);
              const j = i * 3;
              orbit.positions[j] = orbit.origins[j] + (orbit.targets[j] - orbit.origins[j]) * e;
              orbit.positions[j + 1] = orbit.origins[j + 1] + (orbit.targets[j + 1] - orbit.origins[j + 1]) * e;
              orbit.positions[j + 2] = orbit.origins[j + 2] + (orbit.targets[j + 2] - orbit.origins[j + 2]) * e;
            }
            orbit.points.geometry.attributes.position.needsUpdate = true;
          }
          const settle = Math.min(1, t / BURST_SECONDS);
          // The core flashes at ignition and calms down to a steady star.
          core.scale.setScalar(0.7 + 2.2 * Math.max(0, 1 - settle) ** 2);
          halo.scale.setScalar(2.2 + 4 * Math.max(0, 1 - settle) ** 2 + Math.sin(t * 1.4) * 0.08);
          linkMaterial.opacity = 0.24 * Math.min(1, Math.max(0, (t - BURST_SECONDS) / 1.5));

          root.rotation.y = t * 0.06 + pointer.x * 0.35;
          root.rotation.x = 0.85 + pointer.y * 0.2;
        } else {
          root.rotation.set(0.85, 0.6, 0);
        }
        renderer.render(scene, camera);
      };
      if (reduced) {
        root.rotation.set(0.85, 0.6, 0);
        renderer.render(scene, camera);
        const rerender = () => renderer.render(scene, camera);
        window.addEventListener("resize", rerender);
        cleanup = () => {
          window.removeEventListener("resize", rerender);
          teardown();
        };
      } else {
        tick();
        cleanup = () => {
          cancelAnimationFrame(frame);
          window.removeEventListener("pointermove", onPointer);
          teardown();
        };
      }

      function teardown() {
        observer.disconnect();
        intersection.disconnect();
        for (const orbit of orbits) {
          orbit.points.geometry.dispose();
          (orbit.points.material as InstanceType<typeof THREE.PointsMaterial>).dispose();
        }
        linkGeometry.dispose();
        linkMaterial.dispose();
        core.material.dispose();
        halo.material.dispose();
        sprite.dispose();
        renderer.dispose();
        canvas.remove();
      }
    })();

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, []);

  return <div ref={host} aria-hidden="true" className={className} />;
}

import * as THREE from 'three';

import type { Figure } from './figure.js';
import { handle, type Held } from './handling.js';
import { timeIn, type Clip, type Motion } from './motion.js';
import { ANGLED, FOV, NO_PAN, fitAround, type Look } from './view.js';

/**
 * A figure in 3D, turned by dragging: mosaicary.com's window stage (`ModelStage` on the site) for a
 * page of anybody's, without the site's page around it.
 *
 * Drawn when something changes, not every frame: a figure standing still is the same picture until
 * somebody turns it, and a page that redraws an unchanged picture sixty times a second is a laptop
 * fan for nothing. The loop draws only while a clip plays; otherwise one frame for each turn, zoom
 * or resize.
 *
 * The camera stands as far back as the ball around the figure needs, not its box seen from this
 * angle, so turning it does not slide the camera in and out under the hand doing the turning.
 *
 * The canvas is transparent: what is behind the figure is the page's (the site's backdrop, in the
 * viewers of this package).
 */
export class Stage {
  readonly held: Held;
  #renderer: THREE.WebGLRenderer;
  #scene = new THREE.Scene();
  #camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1000);
  #clip: Clip | null = null;
  #playing = false;
  #seconds = 0;
  #last = performance.now();
  #wanted = true;
  #frame = 0;
  #alive = true;
  #stopHands: () => void;
  #resize: ResizeObserver;

  /** Throws when the browser has no WebGL: the caller says so in words. */
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly figure: Figure,
    readonly motion: Motion | null,
    { home = ANGLED }: { home?: Look } = {},
  ) {
    this.#renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.#renderer.setClearColor(0x000000, 0);
    this.#renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
    this.#scene.add(figure.root);
    this.held = { look: { spin: home.spin, tilt: home.tilt }, closer: home.closer ?? 1, pan: home.pan ?? NO_PAN };
    // Dragging right brings the figure's right side round to the front, the way Blockbench's own view turns.
    this.#stopHands = handle(canvas, this.held, () => this.redraw(), { way: -1, nearest: 6, mostTilt: 1.4, home });
    this.#resize = new ResizeObserver(() => this.redraw());
    this.#resize.observe(canvas);
    this.#frame = requestAnimationFrame((at) => this.#tick(at));
  }

  /** The clip shown, from its start; null for the figure at rest. */
  set clip(clip: Clip | null) {
    this.#clip = clip;
    this.#seconds = 0;
    this.redraw();
  }

  get clip(): Clip | null {
    return this.#clip;
  }

  set playing(playing: boolean) {
    this.#playing = playing;
    this.redraw();
  }

  get playing(): boolean {
    return this.#playing;
  }

  /** Asks for one more frame. */
  redraw(): void {
    this.#wanted = true;
  }

  dispose(): void {
    this.#alive = false;
    cancelAnimationFrame(this.#frame);
    this.#stopHands();
    this.#resize.disconnect();
    this.#scene.remove(this.figure.root);
    this.figure.rest();
    this.#renderer.dispose();
  }

  #tick(at: number): void {
    if (!this.#alive) return;
    const step = Math.min(0.1, (at - this.#last) / 1000);
    this.#last = at;
    if (this.#playing && this.#clip) {
      this.#seconds += step;
      this.#wanted = true;
    }
    if (this.#wanted) {
      this.#wanted = false;
      this.#draw();
    }
    this.#frame = requestAnimationFrame((next) => this.#tick(next));
  }

  #draw(): void {
    const canvas = this.canvas;
    const wide = canvas.clientWidth;
    const tall = canvas.clientHeight;
    if (wide < 8 || tall < 8) return;
    if (canvas.width !== Math.floor(wide * this.#renderer.getPixelRatio())) this.#renderer.setSize(wide, tall, false);
    if (this.motion && this.#clip) this.motion.pose(this.#clip, timeIn(this.#clip, this.#seconds));
    else this.figure.rest();
    this.#camera.fov = FOV;
    this.#camera.aspect = wide / tall;
    fitAround(this.#camera, this.figure.box, this.held.look, this.held.closer, this.held.pan);
    this.#camera.updateProjectionMatrix();
    this.#renderer.render(this.#scene, this.#camera);
  }
}

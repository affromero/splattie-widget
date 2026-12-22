/**
 * @vitest-environment jsdom
 */
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SplatWidget } from '../src/SplatWidget';

const { createSparkInstanceMock } = vi.hoisted(() => ({
  createSparkInstanceMock: vi.fn(),
}));

vi.mock('@sparkjsdev/spark', () => ({
  SplatEdit: class {
    isObject3D = true;
    parent = null;
    constructor(options: unknown) {
      Object.assign(this, options);
    }

    dispatchEvent() {}
    removeFromParent() {}
  },
  SplatEditSdf: class {
    opacity = 1;
    position = { set() {} };

    constructor(options: unknown) {
      Object.assign(this, options);
    }
  },
  SplatEditSdfType: { SPHERE: 'sphere' },
}));

vi.mock('../src/renderer/SparkSetup', () => ({
  createSparkInstance: createSparkInstanceMock,
}));

describe('SplatWidget', () => {
  const tagName = 'splattie-widget-test';
  let render: ReturnType<typeof vi.fn>;
  let setAnimationLoop: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    render = vi.fn();
    setAnimationLoop = vi.fn();

    if (!customElements.get(tagName)) {
      customElements.define(tagName, SplatWidget);
    }

    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })));

    createSparkInstanceMock.mockResolvedValue({
      renderer: {
        render,
        setAnimationLoop,
        dispose: vi.fn(),
        setClearColor: vi.fn(),
      },
      scene: new THREE.Scene(),
      camera: new THREE.PerspectiveCamera(60, 1, 0.001, 100),
      splatMesh: new THREE.Object3D(),
      skinning: null,
      bones: [],
      canvas: document.createElement('canvas'),
      baselinePositions: null,
      packedArray: null,
      packedSplatsRef: null,
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    createSparkInstanceMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('keeps cursor tracking live for reduced-motion users', async () => {
    const setBoneQuatPos = vi.fn();
    const updateBones = vi.fn();
    createSparkInstanceMock.mockResolvedValueOnce({
      renderer: {
        render,
        setAnimationLoop,
        dispose: vi.fn(),
        setClearColor: vi.fn(),
      },
      scene: new THREE.Scene(),
      camera: new THREE.PerspectiveCamera(60, 1, 0.001, 100),
      splatMesh: new THREE.Object3D(),
      skinning: { setBoneQuatPos, updateBones },
      bones: [
        { name: 'neck', pos: [0, 0, 0], idx: 0, parentIdx: -1 },
        { name: 'leftEye', pos: [-0.03, 0.04, 0.08], idx: 1, parentIdx: 0 },
        { name: 'rightEye', pos: [0.03, 0.04, 0.08], idx: 2, parentIdx: 0 },
        { name: 'jaw', pos: [0, -0.04, 0.04], idx: 3, parentIdx: 0 },
      ],
      canvas: document.createElement('canvas'),
      baselinePositions: null,
      packedArray: null,
      packedSplatsRef: null,
    });

    const widget = document.createElement(tagName) as SplatWidget;
    vi.spyOn(widget, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    widget.setAttribute('src', 'avatar.ply');

    await widget.connectedCallback();
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 200, clientY: 50 }));
    const loop = setAnimationLoop.mock.calls[0][0] as (timeMs: number) => void;
    loop(16);

    const leftEyeCall = setBoneQuatPos.mock.calls.find(([idx]) => idx === 1);
    expect(leftEyeCall).toBeTruthy();
    expect((leftEyeCall![1] as THREE.Quaternion).y).toBeGreaterThan(0);
    expect(render).toHaveBeenCalledTimes(1);
    expect(setAnimationLoop).toHaveBeenCalledTimes(1);
    expect(createSparkInstanceMock).toHaveBeenCalledWith(
      widget,
      'avatar.ply',
      0x0e0e14,
      undefined,
      undefined,
      'head',
    );
  });

  it('exposes loaded rig joints for category-specific editor controls', async () => {
    createSparkInstanceMock.mockResolvedValueOnce({
      renderer: {
        render,
        setAnimationLoop,
        dispose: vi.fn(),
        setClearColor: vi.fn(),
      },
      scene: new THREE.Scene(),
      camera: new THREE.PerspectiveCamera(60, 1, 0.001, 100),
      splatMesh: new THREE.Object3D(),
      skinning: null,
      bones: [
        { name: 'root', pos: [0, 0, 0], idx: 0, parentIdx: -1 },
        { name: 'arm', pos: [0, 1, 0], idx: 1, parentIdx: 0 },
        { name: 'virtualSmile', pos: [0, 0, 1], idx: 2, parentIdx: 0, virtual: true },
      ],
      canvas: document.createElement('canvas'),
      baselinePositions: null,
      packedArray: null,
      packedSplatsRef: null,
    });

    const widget = document.createElement(tagName) as SplatWidget;
    widget.setAttribute('src', 'object.ply');

    await widget.connectedCallback();

    expect(widget.rigJoints()).toEqual([
      { name: 'root', index: 0, parentIndex: -1 },
      { name: 'arm', index: 1, parentIndex: 0 },
    ]);
  });

  it('uses the object skeleton for generic cursor follow', async () => {
    const setBoneQuatPos = vi.fn();
    const updateBones = vi.fn();
    createSparkInstanceMock.mockResolvedValueOnce({
      renderer: {
        render,
        setAnimationLoop,
        dispose: vi.fn(),
        setClearColor: vi.fn(),
      },
      scene: new THREE.Scene(),
      camera: new THREE.PerspectiveCamera(60, 1, 0.001, 100),
      splatMesh: new THREE.Object3D(),
      skinning: { setBoneQuatPos, updateBones },
      bones: [
        { name: 'root', pos: [0, 0, 0], idx: 0, parentIdx: -1 },
        { name: 'branch', pos: [0, 1, 0], idx: 1, parentIdx: 0 },
        { name: 'leaf', pos: [0, 2, 0], idx: 2, parentIdx: 1 },
      ],
      canvas: document.createElement('canvas'),
      baselinePositions: null,
      packedArray: null,
      packedSplatsRef: null,
    });

    const widget = document.createElement(tagName) as SplatWidget;
    vi.spyOn(widget, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    widget.setAttribute('src', 'object.ply');

    await widget.connectedCallback();
    (widget as unknown as { _assetType: string })._assetType = 'object';
    widget._stateMachine?.updateStates({
      idle: {
        ghost: { amplitude: 0, frequency: 0, wobble: 0 },
        expression: {},
        camera: { theta: 0, phi: 80, radius: 2 },
        rotation: [0, 0, 0],
        tracking: { head: 1, torso: 1 },
        pose: {},
      },
    });
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 200, clientY: 50 }));
    const loop = setAnimationLoop.mock.calls[0][0] as (timeMs: number) => void;
    loop(16);

    const rootCall = setBoneQuatPos.mock.calls.find(([idx]) => idx === 0);
    const branchCall = setBoneQuatPos.mock.calls.find(([idx]) => idx === 1);
    expect((rootCall![1] as THREE.Quaternion).y).toBeGreaterThan(0);
    expect((branchCall![1] as THREE.Quaternion).y).toBeGreaterThan(0);
    expect(updateBones).toHaveBeenCalled();
  });

  it('pivots off-origin head eyes and jaw in place under Spark dual-quaternion skinning', async () => {
    const setBoneQuatPos = vi.fn();
    const updateBones = vi.fn();
    const neckRest = new THREE.Vector3(0, -0.05, -0.02);
    const leftEyeRest = new THREE.Vector3(-0.032, 0.012, 0.031);
    const jawRest = new THREE.Vector3(0, -0.045, 0.015);
    createSparkInstanceMock.mockResolvedValueOnce({
      renderer: {
        render,
        setAnimationLoop,
        dispose: vi.fn(),
        setClearColor: vi.fn(),
      },
      scene: new THREE.Scene(),
      camera: new THREE.PerspectiveCamera(60, 1, 0.001, 100),
      splatMesh: new THREE.Object3D(),
      skinning: { setBoneQuatPos, updateBones },
      bones: [
        { name: 'neck', pos: neckRest.toArray() as [number, number, number], idx: 0, parentIdx: -1 },
        { name: 'leftEye', pos: leftEyeRest.toArray() as [number, number, number], idx: 1, parentIdx: 0 },
        { name: 'jaw', pos: jawRest.toArray() as [number, number, number], idx: 2, parentIdx: 0 },
      ],
      canvas: document.createElement('canvas'),
      baselinePositions: null,
      packedArray: null,
      packedSplatsRef: null,
    });

    const widget = document.createElement(tagName) as SplatWidget;
    widget.setAttribute('src', 'avatar.ply');
    await widget.connectedCallback();
    widget._stateMachine?.updateStates({
      idle: {
        ghost: { amplitude: 0, frequency: 0, wobble: 0 },
        expression: { neckYaw: 0.25, gazeX: 0.22, jawOpen: 0.3 },
        camera: { theta: 0, phi: 88, radius: 0.72 },
        rotation: [0, 0, 0],
        tracking: { eyes: 0, head: 0 },
      },
    });
    const loop = setAnimationLoop.mock.calls[0][0] as (timeMs: number) => void;
    loop(16);

    const neckCall = setBoneQuatPos.mock.calls.find(([idx]) => idx === 0)!;
    const eyeCall = setBoneQuatPos.mock.calls.find(([idx]) => idx === 1)!;
    const jawCall = setBoneQuatPos.mock.calls.find(([idx]) => idx === 2)!;

    // Spark computes x' = q * x + (p - rest). Verify each joint center lands at its
    // true hierarchical world position rather than swinging around the origin.
    const applySpark = (x: THREE.Vector3, q: THREE.Quaternion, p: THREE.Vector3, rest: THREE.Vector3): THREE.Vector3 =>
      x.clone().applyQuaternion(q).add(p).sub(rest);

    const neckQ = neckCall[1] as THREE.Quaternion;
    const neckP = neckCall[2] as THREE.Vector3;
    expect(applySpark(neckRest, neckQ, neckP, neckRest).distanceTo(neckRest)).toBeLessThan(1e-6);

    const expectedEyeWorld = neckRest.clone().add(leftEyeRest.clone().sub(neckRest).applyQuaternion(neckQ));
    const eyeCenterAfter = applySpark(leftEyeRest, eyeCall[1] as THREE.Quaternion, eyeCall[2] as THREE.Vector3, leftEyeRest);
    expect(eyeCenterAfter.distanceTo(expectedEyeWorld)).toBeLessThan(1e-6);

    const expectedJawWorld = neckRest.clone().add(jawRest.clone().sub(neckRest).applyQuaternion(neckQ));
    const jawHingeAfter = applySpark(jawRest, jawCall[1] as THREE.Quaternion, jawCall[2] as THREE.Vector3, jawRest);
    expect(jawHingeAfter.distanceTo(expectedJawWorld)).toBeLessThan(1e-6);
  });
});

import { useEffect, useRef, useState } from 'react';

type CatPosture = 'stand' | 'sit';
type CatMotion = 'idle' | 'walk' | 'sit';

const CAT_WIDTH = 68;
const CAT_HEIGHT = 55;
const PAW_TOP_OFFSET = 52; // Aligns stubby paws flush with top edge of parent box border
const EDGE_MARGIN = 58; // Keeps paws inside rounded-[26px] corners
const WALK_SPEED = 80; // px/sec along top of box
const CURSOR_NEAR_RADIUS = 240; // px distance for head-tracking reaction

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function randomIntervalMs(): number {
  return 5000 + Math.random() * 5000;
}

export function CatCompanion() {
  const [posture, setPosture] = useState<CatPosture>('stand');
  const [motionState, setMotionState] = useState<CatMotion>('idle');
  const [facing, setFacing] = useState<1 | -1>(1);
  const [blinking, setBlinking] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  // Direct SVG refs for 60fps leg, tail & head tracking without per-frame React re-renders
  const headGroupRef = useRef<SVGGElement | null>(null);
  const pupilLeftRef = useRef<SVGGElement | null>(null);
  const pupilRightRef = useRef<SVGGElement | null>(null);
  const tailGroupRef = useRef<SVGGElement | null>(null);
  const backFarLegRef = useRef<SVGGElement | null>(null);
  const frontFarLegRef = useRef<SVGGElement | null>(null);
  const backNearLegRef = useRef<SVGGElement | null>(null);
  const frontNearLegRef = useRef<SVGGElement | null>(null);

  const simRef = useRef({
    x: 120,
    targetX: 120,
    facing: 1 as 1 | -1,
    walkPhase: 0,
    hasInitialized: false,
    cursorClientX: -9999,
    cursorClientY: -9999,
    hasCursor: false,
    headAngle: 0,
    headOffsetX: 0,
    headOffsetY: 0,
    pupilX: 0,
    pupilY: 0,
    nextMoveAt: performance.now() + randomIntervalMs(),
    nextPostureAt: performance.now() + randomIntervalMs(),
    motion: 'idle' as CatMotion,
  });

  const postureRef = useRef<CatPosture>(posture);
  postureRef.current = posture;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Natural eye blinking
  useEffect(() => {
    let timeoutId: number;
    let blinkCloseId: number;
    const scheduleBlink = () => {
      const delay = 2400 + Math.random() * 3200;
      timeoutId = window.setTimeout(() => {
        setBlinking(true);
        blinkCloseId = window.setTimeout(() => {
          setBlinking(false);
          scheduleBlink();
        }, 140);
      }, delay);
    };
    scheduleBlink();
    return () => {
      window.clearTimeout(timeoutId);
      window.clearTimeout(blinkCloseId);
    };
  }, []);

  // Track cursor coordinates in viewport space for near-cursor head movement
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      simRef.current.cursorClientX = e.clientX;
      simRef.current.cursorClientY = e.clientY;
      simRef.current.hasCursor = true;
    };

    const handlePointerLeave = () => {
      simRef.current.hasCursor = false;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
    };
  }, []);

  // Main animation loop strictly restricted to the top edge of the parent box
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const applyVisuals = (
      x: number,
      bobOffset: number,
      phase: number,
      timeSec: number,
      isMoving: boolean,
      headAngle: number,
      headOx: number,
      headOy: number,
      pupilOx: number,
      pupilOy: number,
      isSittingPose: boolean
    ) => {
      const btn = buttonRef.current;
      if (btn) {
        const leftPx = Math.round(x - CAT_WIDTH / 2);
        const topPx = Math.round(-PAW_TOP_OFFSET - bobOffset);
        btn.style.transform = `translate3d(${leftPx}px, ${topPx}px, 0)`;
      }

      const angleA = isMoving && !reducedMotion ? Math.sin(phase) * 22 : 0;
      const angleB = isMoving && !reducedMotion ? -Math.sin(phase) * 22 : 0;

      backFarLegRef.current?.setAttribute('transform', `rotate(${angleB} 26 42)`);
      frontFarLegRef.current?.setAttribute('transform', `rotate(${angleA} 44 42)`);
      backNearLegRef.current?.setAttribute('transform', `rotate(${angleA} 29 41)`);
      frontNearLegRef.current?.setAttribute('transform', `rotate(${angleB} 47 41)`);

      // Gentle fluffy tail sway
      const tailWag = reducedMotion
        ? 0
        : isMoving
        ? Math.sin(phase * 1.1) * 9
        : Math.sin(timeSec * 2.4) * 6;
      const tailPivotX = isSittingPose ? 21 : 19;
      const tailPivotY = isSittingPose ? 46 : 34;
      tailGroupRef.current?.setAttribute(
        'transform',
        `rotate(${tailWag.toFixed(2)} ${tailPivotX} ${tailPivotY})`
      );

      const pivotX = isSittingPose ? 47 : 50;
      const pivotY = isSittingPose ? 26 : 24;
      headGroupRef.current?.setAttribute(
        'transform',
        `translate(${headOx.toFixed(2)} ${headOy.toFixed(2)}) rotate(${headAngle.toFixed(2)} ${pivotX} ${pivotY})`
      );

      pupilLeftRef.current?.setAttribute(
        'transform',
        `translate(${pupilOx.toFixed(2)} ${pupilOy.toFixed(2)})`
      );
      pupilRightRef.current?.setAttribute(
        'transform',
        `translate(${pupilOx.toFixed(2)} ${pupilOy.toFixed(2)})`
      );
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const trackEl = trackRef.current;
      const sim = simRef.current;
      if (!trackEl) {
        rafId = window.requestAnimationFrame(step);
        return;
      }

      const trackRect = trackEl.getBoundingClientRect();
      const trackWidth = trackRect.width;
      const minX = Math.min(trackWidth / 2, EDGE_MARGIN);
      const maxX = Math.max(minX, trackWidth - EDGE_MARGIN);

      if (!sim.hasInitialized && trackWidth > 0) {
        sim.x = clamp(trackWidth * 0.28, minX, maxX);
        sim.targetX = sim.x;
        sim.hasInitialized = true;
      } else {
        sim.x = clamp(sim.x, minX, maxX);
        sim.targetX = clamp(sim.targetX, minX, maxX);
      }

      // 1. Auto sit / stand every 5-10 seconds
      if (now >= sim.nextPostureAt) {
        sim.nextPostureAt = now + randomIntervalMs();
        const isCurrentlyWalking = Math.abs(sim.targetX - sim.x) > 4;
        if (!isCurrentlyWalking) {
          const nextPosture: CatPosture =
            postureRef.current === 'stand' ? 'sit' : 'stand';
          postureRef.current = nextPosture;
          setPosture(nextPosture);
        }
      }

      // 2. Auto move along top edge of box every 5-10 seconds
      if (now >= sim.nextMoveAt) {
        sim.nextMoveAt = now + randomIntervalMs();
        const span = maxX - minX;
        if (span > 20) {
          let candidate = minX + Math.random() * span;
          if (Math.abs(candidate - sim.x) < 60 && span > 120) {
            candidate =
              sim.x - minX < span / 2
                ? maxX - Math.random() * (span * 0.35)
                : minX + Math.random() * (span * 0.35);
          }
          sim.targetX = clamp(candidate, minX, maxX);
          if (postureRef.current === 'sit') {
            postureRef.current = 'stand';
            setPosture('stand');
            sim.nextPostureAt = now + randomIntervalMs();
          }
        }
      }

      // 3. Horizontal movement strictly along the box top edge
      const dx = sim.targetX - sim.x;
      const isMoving = postureRef.current === 'stand' && Math.abs(dx) > 3;

      if (isMoving) {
        const stepX = Math.sign(dx) * Math.min(Math.abs(dx), WALK_SPEED * dt);
        sim.x += stepX;

        const nextFacing: 1 | -1 = dx > 0 ? 1 : -1;
        if (nextFacing !== sim.facing) {
          sim.facing = nextFacing;
          setFacing(nextFacing);
        }

        sim.walkPhase = (sim.walkPhase + Math.abs(stepX) * 0.14) % (Math.PI * 2);
        if (sim.motion !== 'walk') {
          sim.motion = 'walk';
          setMotionState('walk');
        }
      } else {
        const restingMotion: CatMotion =
          postureRef.current === 'sit' ? 'sit' : 'idle';
        if (sim.motion !== restingMotion) {
          sim.motion = restingMotion;
          setMotionState(restingMotion);
        }
      }

      // 4. Cursor proximity -> turn facing (when idle/sitting) & tilt head accordingly
      let targetHeadAngle = 0;
      let targetHeadOx = 0;
      let targetHeadOy = 0;
      let targetPupilOx = 0;
      let targetPupilOy = 0;

      if (sim.hasCursor) {
        const catHeadScreenX = trackRect.left + sim.x + sim.facing * 14;
        const catHeadScreenY = trackRect.top - 26;
        const cDx = sim.cursorClientX - catHeadScreenX;
        const cDy = sim.cursorClientY - catHeadScreenY;
        const cDist = Math.hypot(cDx, cDy);

        if (cDist <= CURSOR_NEAR_RADIUS) {
          if (!isMoving && Math.abs(cDx) > 16) {
            const lookFacing: 1 | -1 = cDx >= 0 ? 1 : -1;
            if (lookFacing !== sim.facing) {
              sim.facing = lookFacing;
              setFacing(lookFacing);
            }
          }

          const localDx = cDx * sim.facing;
          const rawAngle =
            (Math.atan2(cDy, Math.max(36, Math.abs(localDx))) * 180) / Math.PI;
          targetHeadAngle = clamp(rawAngle * 0.48, -18, 22);

          const proxFactor = 1 - cDist / CURSOR_NEAR_RADIUS;
          targetHeadOx = clamp(localDx / 90, -1.2, 2.2) * (0.4 + proxFactor * 0.6);
          targetHeadOy = clamp(cDy / 90, -1.6, 1.8) * (0.4 + proxFactor * 0.6);

          targetPupilOx = clamp(localDx / 68, -1.1, 1.3);
          targetPupilOy = clamp(cDy / 68, -1.1, 1.1);
        }
      }

      const smooth = reducedMotion ? 1 : Math.min(1, dt * 11);
      sim.headAngle += (targetHeadAngle - sim.headAngle) * smooth;
      sim.headOffsetX += (targetHeadOx - sim.headOffsetX) * smooth;
      sim.headOffsetY += (targetHeadOy - sim.headOffsetY) * smooth;
      sim.pupilX += (targetPupilOx - sim.pupilX) * smooth;
      sim.pupilY += (targetPupilOy - sim.pupilY) * smooth;

      const bobOffset =
        isMoving && !reducedMotion ? Math.abs(Math.sin(sim.walkPhase)) * 2.2 : 0;

      applyVisuals(
        sim.x,
        bobOffset,
        sim.walkPhase,
        now / 1000,
        isMoving,
        sim.headAngle,
        sim.headOffsetX,
        sim.headOffsetY,
        sim.pupilX,
        sim.pupilY,
        postureRef.current === 'sit'
      );

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  const handleTogglePosture = () => {
    const now = performance.now();
    const next: CatPosture = posture === 'stand' ? 'sit' : 'stand';
    postureRef.current = next;
    simRef.current.nextPostureAt = now + randomIntervalMs();
    if (next === 'sit') {
      simRef.current.targetX = simRef.current.x;
      simRef.current.nextMoveAt = now + randomIntervalMs();
    }
    setPosture(next);
  };

  const isSitting = posture === 'sit' || motionState === 'sit';

  return (
    <div
      ref={trackRef}
      className="pointer-events-none absolute top-0 right-0 left-0 z-30 h-0"
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={handleTogglePosture}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        aria-pressed={isSitting}
        aria-label={
          isSitting
            ? 'Fluffy Kanso cat companion is sitting on the frame. Click to make it stand.'
            : 'Fluffy Kanso cat companion is standing on the frame. Click to make it sit.'
        }
        style={{
          width: CAT_WIDTH,
          height: CAT_HEIGHT,
          transform: 'translate3d(90px, -52px, 0)',
          willChange: 'transform',
        }}
        className="pointer-events-auto absolute top-0 left-0 flex items-end justify-center bg-transparent p-0 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-[#111111]"
      >
        {hovered ? (
          <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 border border-[#111111] bg-[#111111] px-1.5 py-0.5 font-dm-mono text-[9px] leading-none tracking-[0.08em] text-[#F6F4EE] uppercase whitespace-nowrap">
            {isSitting ? 'stand' : 'sit'}
          </span>
        ) : null}

        <svg
          viewBox="0 0 72 58"
          fill="none"
          aria-hidden="true"
          className="h-full w-full overflow-visible"
          style={{
            transform: `scaleX(${facing})`,
            transition: reducedMotion ? undefined : 'transform 140ms ease-out',
          }}
        >
          {isSitting ? (
            /* CUTE FLUFFY MOCHI SITTING POSE */
            <g>
              {/* Big fluffy plumed tail */}
              <g ref={tailGroupRef}>
                <path
                  d="M21 47 C12 49, 6 43, 8 36 C7 31, 11 26, 16 28 C19 29, 20 33, 17 37 C15 40, 17 44, 22 44 Z"
                  fill="#111111"
                  stroke="#111111"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                {/* Fluffy cream tail tip */}
                <path
                  d="M10 35 C8 30, 12 26, 16 28 C18 30, 17 33, 14 34 Z"
                  fill="#F6F4EE"
                />
              </g>

              {/* Plump, fluffy loaf torso with scalloped chest fluff */}
              <path
                d="M19 52 C14 43, 16 29, 27 25 C34 22, 43 23, 50 28 C55 32, 57 38, 55 44 C56 48, 53 52, 47 52 L44 52 C42 52, 40 52, 38 52 Z"
                fill="#F6F4EE"
                stroke="#111111"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              {/* Soft back tuxedo fur patch */}
              <path
                d="M18 37 C21 29, 31 28, 34 36 C35 42, 29 47, 21 45 C18 44, 17 40, 18 37 Z"
                fill="#111111"
              />
              {/* Fluffy chest ruff tufts */}
              <path
                d="M42 29 Q45 33 48 31 Q50 35 53 33"
                stroke="#BEB8AD"
                strokeWidth="1.5"
                strokeLinecap="round"
                fill="none"
              />
              {/* Chubby stubby tucked front paws */}
              <path
                d="M38 45 C37 49, 39 52, 42 52 C44 52, 45 49, 44 45"
                fill="#F6F4EE"
                stroke="#111111"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
              <path
                d="M45 45 C45 49, 47 52, 50 52 C52 52, 53 49, 52 45"
                fill="#F6F4EE"
                stroke="#111111"
                strokeWidth="1.7"
                strokeLinecap="round"
              />

              {/* Articulated Cute Fluffy Head */}
              <g ref={headGroupRef}>
                {/* Round mochi head with fluffy cheek tufts */}
                <path
                  d="M37 22 C35 19, 37 15, 40 13 L42 6 L48 11 C50 10.5, 53 10.5, 55 11 L60 6 L61 14 C65 17, 66 21, 64 24 C66 26, 64 29, 60 30 C55 32, 46 32, 41 29 C37 28, 36 25, 37 22 Z"
                  fill="#F6F4EE"
                  stroke="#111111"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                {/* Soft inner ears */}
                <path d="M43 8.5 L47 12 L43 13 Z" fill="#BEB8AD" />
                <path d="M59 8.5 L59 13 L55 12 Z" fill="#BEB8AD" />
                {/* Fluffy ink cap on top of head */}
                <path
                  d="M42 13 C45 10, 56 10, 60 13 L58 17 C54 15, 47 15, 43 17 Z"
                  fill="#111111"
                />
                {/* Rosy monochrome cheek puffs */}
                <ellipse cx="44" cy="25.2" rx="2.4" ry="1.4" fill="#E6E1D7" />
                <ellipse cx="60" cy="25.2" rx="2.4" ry="1.4" fill="#E6E1D7" />
                {/* Whiskers */}
                <line x1="35" y1="22.5" x2="39.5" y2="23.2" stroke="#777777" strokeWidth="1.1" strokeLinecap="round" />
                <line x1="35.5" y1="25.5" x2="39.5" y2="25.2" stroke="#777777" strokeWidth="1.1" strokeLinecap="round" />
                <line x1="63" y1="23.2" x2="67" y2="22.5" stroke="#777777" strokeWidth="1.1" strokeLinecap="round" />
                <line x1="63" y1="25.2" x2="66.5" y2="25.5" stroke="#777777" strokeWidth="1.1" strokeLinecap="round" />

                {/* Big sparkly eyes */}
                {blinking ? (
                  <>
                    <path d="M45.5 21.5 Q47.5 23 49.5 21.5" stroke="#111111" strokeWidth="1.6" strokeLinecap="round" fill="none" />
                    <path d="M54.5 21.5 Q56.5 23 58.5 21.5" stroke="#111111" strokeWidth="1.6" strokeLinecap="round" fill="none" />
                  </>
                ) : (
                  <>
                    <circle cx="47.5" cy="21" r="2.7" fill="#F6F4EE" stroke="#111111" strokeWidth="1.1" />
                    <g ref={pupilLeftRef}>
                      <circle cx="47.8" cy="21" r="1.85" fill="#111111" />
                      <circle cx="47.2" cy="20.2" r="0.7" fill="#F6F4EE" />
                    </g>
                    <circle cx="56.5" cy="21" r="2.7" fill="#F6F4EE" stroke="#111111" strokeWidth="1.1" />
                    <g ref={pupilRightRef}>
                      <circle cx="56.8" cy="21" r="1.85" fill="#111111" />
                      <circle cx="56.2" cy="20.2" r="0.7" fill="#F6F4EE" />
                    </g>
                  </>
                )}

                {/* Tiny cute :3 kitty nose & mouth */}
                <circle cx="52" cy="23.6" r="0.9" fill="#333333" />
                <path
                  d="M49.6 25.2 Q50.8 26.6 52 25 Q53.2 26.6 54.4 25.2"
                  stroke="#111111"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            </g>
          ) : (
            /* CUTE FLUFFY STANDING / WALKING POSE */
            <g>
              {/* Back-far fluffy stubby leg */}
              <g ref={backFarLegRef}>
                <rect
                  x="23"
                  y="40"
                  width="5.6"
                  height="12"
                  rx="2.8"
                  fill="#333333"
                  stroke="#111111"
                  strokeWidth="1.5"
                />
              </g>
              {/* Front-far fluffy stubby leg */}
              <g ref={frontFarLegRef}>
                <rect
                  x="41"
                  y="40"
                  width="5.6"
                  height="12"
                  rx="2.8"
                  fill="#333333"
                  stroke="#111111"
                  strokeWidth="1.5"
                />
              </g>

              {/* Big fluffy plumed tail */}
              <g ref={tailGroupRef}>
                <path
                  d="M18 34 C10 34, 5 26, 8 19 C9 14, 15 13, 17 17 C19 21, 16 27, 21 30 Z"
                  fill="#111111"
                  stroke="#111111"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <path
                  d="M9 20 C9 15, 14 14, 16 18 C17 20, 14 23, 11 22 Z"
                  fill="#F6F4EE"
                />
              </g>

              {/* Fluffy chubby body with scalloped belly/chest puff */}
              <path
                d="M17 34 C15 24, 24 20, 36 21 C44 21, 51 24, 53 31 C55 36, 52 41, 47 42 Q43 44 39 42 Q34 44 29 42 C22 42, 18 39, 17 34 Z"
                fill="#F6F4EE"
                stroke="#111111"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              {/* Tuxedo back patch */}
              <path
                d="M23 22 C30 20, 38 24, 36 31 C30 34, 22 31, 23 22 Z"
                fill="#111111"
              />
              {/* Soft chest fluff accent */}
              <path
                d="M46 33 Q49 36 52 34"
                stroke="#BEB8AD"
                strokeWidth="1.4"
                strokeLinecap="round"
                fill="none"
              />

              {/* Back-near fluffy stubby leg */}
              <g ref={backNearLegRef}>
                <rect
                  x="26"
                  y="40"
                  width="6"
                  height="12.5"
                  rx="3"
                  fill="#F6F4EE"
                  stroke="#111111"
                  strokeWidth="1.8"
                />
              </g>
              {/* Front-near fluffy stubby leg */}
              <g ref={frontNearLegRef}>
                <rect
                  x="44"
                  y="40"
                  width="6"
                  height="12.5"
                  rx="3"
                  fill="#F6F4EE"
                  stroke="#111111"
                  strokeWidth="1.8"
                />
              </g>

              {/* Articulated Cute Fluffy Head */}
              <g ref={headGroupRef}>
                <path
                  d="M39 21 C37 18, 39 14, 42 12 L44 5 L50 10 C52 9.5, 55 9.5, 57 10 L62 5 L63 13 C67 16, 68 20, 66 23 C68 25, 66 28, 62 29 C57 31, 48 31, 43 28 C39 27, 38 24, 39 21 Z"
                  fill="#F6F4EE"
                  stroke="#111111"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                {/* Soft inner ears */}
                <path d="M45 7.5 L49 11 L45 12 Z" fill="#BEB8AD" />
                <path d="M61 7.5 L61 12 L57 11 Z" fill="#BEB8AD" />
                {/* Fluffy ink cap */}
                <path
                  d="M44 12 C47 9, 58 9, 62 12 L60 16 C56 14, 49 14, 45 16 Z"
                  fill="#111111"
                />
                {/* Rosy monochrome cheek puffs */}
                <ellipse cx="46" cy="24.2" rx="2.4" ry="1.4" fill="#E6E1D7" />
                <ellipse cx="62" cy="24.2" rx="2.4" ry="1.4" fill="#E6E1D7" />
                {/* Whiskers */}
                <line x1="37" y1="21.5" x2="41.5" y2="22.2" stroke="#777777" strokeWidth="1.1" strokeLinecap="round" />
                <line x1="37.5" y1="24.5" x2="41.5" y2="24.2" stroke="#777777" strokeWidth="1.1" strokeLinecap="round" />
                <line x1="65" y1="22.2" x2="69" y2="21.5" stroke="#777777" strokeWidth="1.1" strokeLinecap="round" />
                <line x1="65" y1="24.2" x2="68.5" y2="24.5" stroke="#777777" strokeWidth="1.1" strokeLinecap="round" />

                {/* Big sparkly eyes */}
                {blinking ? (
                  <>
                    <path d="M47.5 20.5 Q49.5 22 51.5 20.5" stroke="#111111" strokeWidth="1.6" strokeLinecap="round" fill="none" />
                    <path d="M56.5 20.5 Q58.5 22 60.5 20.5" stroke="#111111" strokeWidth="1.6" strokeLinecap="round" fill="none" />
                  </>
                ) : (
                  <>
                    <circle cx="49.5" cy="20" r="2.7" fill="#F6F4EE" stroke="#111111" strokeWidth="1.1" />
                    <g ref={pupilLeftRef}>
                      <circle cx="49.8" cy="20" r="1.85" fill="#111111" />
                      <circle cx="49.2" cy="19.2" r="0.7" fill="#F6F4EE" />
                    </g>
                    <circle cx="58.5" cy="20" r="2.7" fill="#F6F4EE" stroke="#111111" strokeWidth="1.1" />
                    <g ref={pupilRightRef}>
                      <circle cx="58.8" cy="20" r="1.85" fill="#111111" />
                      <circle cx="58.2" cy="19.2" r="0.7" fill="#F6F4EE" />
                    </g>
                  </>
                )}

                {/* Tiny cute :3 kitty nose & mouth */}
                <circle cx="54" cy="22.6" r="0.9" fill="#333333" />
                <path
                  d="M51.6 24.2 Q52.8 25.6 54 24 Q55.2 25.6 56.4 24.2"
                  stroke="#111111"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            </g>
          )}
        </svg>
      </button>
    </div>
  );
}

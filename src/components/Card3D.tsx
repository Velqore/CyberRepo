import React, { useRef, useCallback, useEffect } from 'react';

interface Card3DProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  glareOpacity?: number;
  depth?: number;
  onClick?: () => void;
}

/**
 * 3D tilt card — smoothness rules:
 * - transform/opacity only, written directly to the DOM node (no React
 *   re-render per mousemove), rAF-throttled, rect cached on pointer-enter.
 * - No tilt for touch (coarse pointer) or prefers-reduced-motion.
 * Desktop keeps the full tilt + glare effect.
 */
export const Card3D: React.FC<Card3DProps> = ({
  children,
  className = '',
  maxTilt = 10,
  glareOpacity = 0.15,
  depth = 20,
  onClick,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const glareRef = useRef<HTMLDivElement>(null);
  const rectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef<number>(0);
  const enabledRef = useRef(true);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarse = window.matchMedia('(pointer: coarse)');
    const update = () => { enabledRef.current = !mq.matches && !coarse.matches; };
    update();
    mq.addEventListener?.('change', update);
    return () => {
      mq.removeEventListener?.('change', update);
      cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleEnter = useCallback(() => {
    if (!enabledRef.current || !cardRef.current) return;
    rectRef.current = cardRef.current.getBoundingClientRect();
    cardRef.current.style.transition = 'box-shadow 0.25s ease';
    cardRef.current.style.boxShadow =
      '0 20px 40px -15px rgba(0,0,0,0.8), 0 0 30px -5px rgba(34,211,238,0.18)';
    if (glareRef.current) glareRef.current.style.opacity = '1';
  }, []);

  const handleMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!enabledRef.current) return;
      const { clientX, clientY } = e;
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const card = cardRef.current;
        const rect = rectRef.current;
        if (!card || !rect) return;
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        const cx = rect.width / 2;
        const cy = rect.height / 2;
        const ry = ((x - cx) / cx) * maxTilt;
        const rx = -((y - cy) / cy) * maxTilt;
        card.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg) translateZ(${depth}px)`;
        if (glareRef.current) {
          glareRef.current.style.background = `radial-gradient(circle 220px at ${(x / rect.width) * 100}% ${(y / rect.height) * 100}%, rgba(34, 211, 238, ${glareOpacity}), transparent 75%)`;
        }
      });
    },
    [maxTilt, depth, glareOpacity]
  );

  const handleLeave = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    const card = cardRef.current;
    if (card) {
      card.style.transition = 'transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.25s ease';
      card.style.transform = 'rotateX(0deg) rotateY(0deg) translateZ(0px)';
      card.style.boxShadow = '0 4px 14px -3px rgba(0,0,0,0.5)';
    }
    if (glareRef.current) glareRef.current.style.opacity = '0';
    rectRef.current = null;
  }, []);

  return (
    <div className="perspective-1000 w-full h-full">
      <div
        ref={cardRef}
        onMouseEnter={handleEnter}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        onClick={onClick}
        className={`card-3d relative rounded-2xl will-change-transform ${className}`}
        style={{ boxShadow: '0 4px 14px -3px rgba(0,0,0,0.5)' }}
      >
        <div
          ref={glareRef}
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none rounded-2xl z-10"
          style={{ opacity: 0, transition: 'opacity 0.3s ease' }}
        />
        {children}
      </div>
    </div>
  );
};

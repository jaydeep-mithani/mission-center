import { motion, useReducedMotion } from "motion/react";

const COLORS = ["#ffc83d", "#39e6c8", "#c084fc", "#ff5d73", "#e8eef5"];

/** Repeatable "randomness", so the burst is the same on every render. */
const noise = (seed: number) => {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
};

const PARTICLES = Array.from({ length: 32 }, (_, index) => ({
  id: index,
  angle: noise(index + 1) * Math.PI * 2,
  distance: 110 + noise(index + 7) * 170,
  size: 5 + noise(index + 13) * 6,
  spin: (noise(index + 19) - 0.5) * 720,
  color: COLORS[index % COLORS.length],
}));

export function Confetti({ delay }: { delay: number }) {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/3 z-20">
      {PARTICLES.map((particle) => (
        <motion.span
          key={particle.id}
          className="absolute block rounded-[2px]"
          style={{
            width: particle.size,
            height: particle.size * 0.6,
            background: particle.color,
          }}
          initial={{ x: 0, y: 0, opacity: 0, rotate: 0 }}
          animate={{
            x: Math.cos(particle.angle) * particle.distance,
            y: Math.sin(particle.angle) * particle.distance + 140,
            opacity: [0, 1, 1, 0],
            rotate: particle.spin,
          }}
          transition={{ delay, duration: 1.5, ease: [0.15, 0.6, 0.3, 1] }}
        />
      ))}
    </div>
  );
}

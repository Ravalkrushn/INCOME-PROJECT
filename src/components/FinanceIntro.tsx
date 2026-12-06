import { motion } from 'framer-motion';

const particles = Array.from({ length: 36 }, (_, index) => {
  const angle = (index / 36) * Math.PI * 2;
  const distance = 48 + (index % 6) * 15;
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance,
    color: ['#c6f432', '#a8d933', '#e4ff83'][index % 3],
    delay: (index % 9) * 0.07,
  };
});

export function FinanceIntro({ onComplete }: { onComplete: () => void }) {
  return (
    <motion.main
      className="finance-intro"
      aria-label="Moneta"
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 1, 0] }}
      transition={{ duration: 5, times: [0, 0.08, 0.92, 1], ease: 'linear' }}
      onAnimationComplete={onComplete}
    >
      <motion.div
        className="finance-intro-glow"
        aria-hidden="true"
        animate={{ scale: [0.85, 1.12, 0.85], opacity: [0.42, 0.8, 0.42] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
      />
      <div className="finance-intro-logo">
        <span className="intro-particle-origin" aria-hidden="true">
          {particles.map((particle, index) => (
            <motion.i
              key={index}
              className="intro-particle"
              initial={{ x: 0, y: 0, opacity: 0, scale: 0 }}
              animate={{
                x: [0, particle.x, 0],
                y: [0, particle.y, 0],
                opacity: [0, 1, 0],
                scale: [0, 1, 0],
              }}
              transition={{
                duration: 1.15,
                delay: 0.2 + particle.delay,
                repeat: 2,
                repeatDelay: 0.12,
                ease: 'easeOut',
              }}
              style={{ backgroundColor: particle.color, boxShadow: `0 0 8px ${particle.color}` }}
            />
          ))}
        </span>
        <motion.div
          className="brand-mark"
          initial={{ opacity: 0, scale: 0.6, rotate: -18 }}
          animate={{ opacity: 1, scale: [1, 1.08, 1], rotate: 0 }}
          transition={{
            opacity: { duration: 0.4, delay: 0.15 },
            scale: { duration: 1.8, delay: 0.45, repeat: Infinity, ease: 'easeInOut' },
            rotate: { duration: 0.55, delay: 0.15, ease: 'easeOut' },
          }}
        >
          m
        </motion.div>
        <motion.span
          className="brand-name"
          initial={{ opacity: 0, x: -14, clipPath: 'inset(0 100% 0 0)' }}
          animate={{ opacity: 1, x: 0, clipPath: 'inset(0 0% 0 0)' }}
          transition={{ duration: 0.65, delay: 0.3, ease: 'easeOut' }}
        >
          moneta<span>.</span>
        </motion.span>
      </div>
    </motion.main>
  );
}

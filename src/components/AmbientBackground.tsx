import { motion, useReducedMotion } from "motion/react";

const blobs = [
  { color: "#5D7A68", size: 420, top: "-8%", left: "-6%", x: 120, y: 80, duration: 18 },
  { color: "#D1835A", size: 320, top: "55%", left: "78%", x: -100, y: -120, duration: 22 },
  { color: "#4B7A58", size: 260, top: "70%", left: "8%", x: 80, y: -100, duration: 20 },
  { color: "#DFD5C3", size: 380, top: "10%", left: "65%", x: -80, y: 100, duration: 26 },
];

export default function AmbientBackground() {
  const reduce = useReducedMotion();

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#F6F2EB]">
      {blobs.map((b, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full blur-2xl"
          style={{
            width: b.size,
            height: b.size,
            top: b.top,
            left: b.left,
            backgroundColor: b.color,
            opacity: 0.42,
          }}
          animate={reduce ? undefined : { x: [0, b.x, 0], y: [0, b.y, 0], scale: [1, 1.25, 1] }}
          transition={{ duration: b.duration, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}

      <motion.div
        className="absolute h-56 w-56 rounded-full border-2 border-[#465E4F]/40"
        style={{ top: "18%", left: "82%" }}
        animate={reduce ? undefined : { rotate: 360, y: [0, -24, 0] }}
        transition={{ duration: 40, repeat: Infinity, ease: "linear" }}
      />
      <motion.div
        className="absolute h-24 w-24 rounded-[28%] border-2 border-[#D1835A]/50"
        style={{ top: "78%", left: "58%" }}
        animate={reduce ? undefined : { rotate: [0, 45, 0], y: [0, -18, 0] }}
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
  );
}

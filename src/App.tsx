import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let particles: any[] = [];
    
    // Store multiple active pointers for multi-touch support
    const activePointers = new Map<number, { x: number, y: number, px: number, py: number, vx: number, vy: number }>();

    // On mobile, cap device pixel ratio to 2 to save GPU and battery
    const getDpr = () => Math.min(window.devicePixelRatio || 1, 2);

    const SHAPE_DEFS = [
        { type: 'heart', color: '#f43f5e' }, // rose-500
        { type: 'heart', color: '#fb7185' }, // rose-400
        { type: 'heart', color: '#fbcfe8' }, // pink-200
        
        // Vastly more leaves with extended color palette
        { type: 'leaf', color: '#a7f3d0' },  // emerald-200
        { type: 'leaf', color: '#a7f3d0' },  
        { type: 'leaf', color: '#34d399' },  // emerald-400
        { type: 'leaf', color: '#34d399' },  
        { type: 'leaf', color: '#10b981' },  // emerald-500
        { type: 'leaf', color: '#059669' },  // emerald-600
        { type: 'leaf', color: '#65a30d' },  // lime-600
        { type: 'leaf', color: '#fb923c' },  // orange-400 (autumn)
        { type: 'leaf', color: '#f97316' },  // orange-500 (autumn)
        { type: 'leaf', color: '#facc15' },  // yellow-400 (autumn)
        { type: 'leaf', color: '#ef4444' },  // red-500 (autumn)

        { type: 'moon', color: '#fef08a' },  // yellow-200
        { type: 'moon', color: '#e0e7ff' },  // indigo-100
        { type: 'star', color: '#fde047' },  // yellow-300
        { type: 'star', color: '#fdf4ff' }   // fuchsia-50
    ];
    
    const SHAPE_CACHE: Record<string, HTMLCanvasElement> = {};
    
    // Pre-render custom vector graphics
    SHAPE_DEFS.forEach(def => {
        const key = `${def.type}_${def.color}`;
        const c = document.createElement('canvas');
        const dpr = getDpr();
        const canvasSize = 120;
        c.width = canvasSize * dpr;
        c.height = canvasSize * dpr;
        const cx = c.getContext('2d');
        if (!cx) return;
        cx.scale(dpr, dpr);
        
        const w = canvasSize;
        const h = canvasSize;
        
        // Base glow effect
        cx.shadowColor = def.color;
        cx.shadowBlur = 10;
        cx.fillStyle = def.color;
        
        // Subtle 3D gradient
        const grad = cx.createLinearGradient(0, 0, w, h);
        if (def.type === 'leaf') {
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.4, def.color);
        } else {
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.3, def.color);
        }
        grad.addColorStop(1, def.color);
        cx.fillStyle = grad;

        cx.translate(w / 2, h / 2);

        if (def.type === 'heart') {
            cx.translate(0, -h * 0.05);
            const s = w / 100;
            cx.scale(s, s);
            cx.beginPath();
            cx.moveTo(0, 15);
            cx.bezierCurveTo(-50, -30, -50, 30, 0, 45);
            cx.bezierCurveTo(50, 30, 50, -30, 0, 15);
            cx.fill();
        } else if (def.type === 'leaf') {
            const s = w / 100;
            cx.scale(s, s);
            cx.rotate(-Math.PI / 4);
            cx.beginPath();
            cx.moveTo(-30, 30);
            cx.quadraticCurveTo(-40, -40, 30, -30);
            cx.quadraticCurveTo(40, 40, -30, 30);
            cx.fill();
            
            // Draw subtle veins
            cx.strokeStyle = 'rgba(255,255,255,0.4)';
            cx.lineWidth = 3;
            cx.shadowBlur = 0;
            cx.beginPath();
            cx.moveTo(-30, 30);
            cx.lineTo(-40, 40);
            cx.stroke();
            cx.beginPath();
            cx.moveTo(-30, 30);
            cx.lineTo(20, -20);
            cx.stroke();
        } else if (def.type === 'moon') {
            const s = w / 100;
            cx.scale(s, s);
            cx.rotate(-Math.PI / 6);
            cx.beginPath();
            cx.arc(0, 0, 35, Math.PI * 0.5, Math.PI * 1.5, false);
            cx.arc(15, 0, 32, Math.PI * 1.5, Math.PI * 0.5, true);
            cx.fill();
        } else if (def.type === 'star') {
            const s = w / 100;
            cx.scale(s, s);
            cx.beginPath();
            cx.moveTo(0, -40);
            cx.quadraticCurveTo(5, -5, 40, 0);
            cx.quadraticCurveTo(5, 5, 0, 40);
            cx.quadraticCurveTo(-5, 5, -40, 0);
            cx.quadraticCurveTo(-5, -5, 0, -40);
            cx.fill();
        }
        
        SHAPE_CACHE[key] = c;
    });

    const GRID_SPACING = window.innerWidth < 600 ? 65 : 55; // Slightly spaced out on mobile for performance
    const EMOJI_SIZE = window.innerWidth < 600 ? 70 : 80;
    const BRUSH_RADIUS = window.innerWidth < 600 ? 120 : 100; // Fatter brush for fingers

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
        width = window.innerWidth;
        height = window.innerHeight;
        const dpr = getDpr();
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.scale(dpr, dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        initParticles();
    };

    const initParticles = () => {
        particles = [];
        for (let x = -50; x < width + 50; x += GRID_SPACING) {
            for (let y = -50; y < height + 50; y += GRID_SPACING) {
                const def = SHAPE_DEFS[Math.floor(Math.random() * SHAPE_DEFS.length)];
                particles.push({
                    x: x + (Math.random() - 0.5) * 25,
                    y: y + (Math.random() - 0.5) * 25,
                    vx: 0,
                    vy: 0,
                    vAngle: 0,
                    angle: (Math.random() - 0.5) * Math.PI,
                    shapeKey: `${def.type}_${def.color}`,
                    size: EMOJI_SIZE + (Math.random() - 0.5) * 20,
                    isAwake: false,
                    isDead: false
                });
            }
        }
        // Shuffle for organic overlap
        particles.sort(() => Math.random() - 0.5);
    };

    const update = () => {
        ctx.clearRect(0, 0, width, height);

        // Update velocity for all active pointers
        activePointers.forEach(pointer => {
            pointer.vx = (pointer.x - pointer.px) * 0.5 + pointer.vx * 0.5;
            pointer.vy = (pointer.y - pointer.py) * 0.5 + pointer.vy * 0.5;
            pointer.vx *= 0.8;
            pointer.vy *= 0.8;
        });

        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            if (p.isDead) continue;

            if (!p.isAwake) {
                // Check against ALL active multi-touch pointers
                activePointers.forEach(pointer => {
                    if (p.isAwake) return; // skip if already awoken by another finger

                    const dx = p.x - pointer.x;
                    const dy = p.y - pointer.y;
                    
                    // Fast bounding box check before sqrt
                    if (Math.abs(dx) < BRUSH_RADIUS && Math.abs(dy) < BRUSH_RADIUS) {
                        const dist = Math.sqrt(dx * dx + dy * dy);

                        if (dist < BRUSH_RADIUS) {
                            p.isAwake = true;
                            const force = (BRUSH_RADIUS - dist) / BRUSH_RADIUS;
                            // Explode outward + inherit swipe direction + blast upward
                            p.vx = (dx / dist) * force * 15 + (pointer.vx * 0.4) + (Math.random() - 0.5) * 5;
                            p.vy = (dy / dist) * force * 15 + (pointer.vy * 0.4) - (Math.random() * 8 + 6);
                            p.vAngle = (Math.random() - 0.5) * 0.5;
                        }
                    }
                });
            }

            if (p.isAwake) {
                p.vy += 0.5; // gravity
                p.vx *= 0.95; // air friction
                p.vy *= 0.95;

                p.x += p.vx;
                p.y += p.vy;
                p.angle += p.vAngle;

                if (p.y > height + p.size * 2 || p.x < -p.size * 2 || p.x > width + p.size * 2) {
                    p.isDead = true;
                }
            }

            if (!p.isDead) {
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.angle);
                const img = SHAPE_CACHE[p.shapeKey];
                if (img) {
                    ctx.drawImage(img, -p.size / 2, -p.size / 2, p.size, p.size);
                }
                ctx.restore();
            }
        }

        activePointers.forEach(pointer => {
            pointer.px = pointer.x;
            pointer.py = pointer.y;
        });

        animationFrameId = requestAnimationFrame(update);
    };

    const onPointerDown = (e: PointerEvent) => {
        activePointers.set(e.pointerId, { 
            x: e.clientX, y: e.clientY, 
            px: e.clientX, py: e.clientY, 
            vx: 0, vy: 0 
        });
    };

    const onPointerMove = (e: PointerEvent) => {
        if (activePointers.has(e.pointerId)) {
            const ptr = activePointers.get(e.pointerId)!;
            ptr.x = e.clientX;
            ptr.y = e.clientY;
        } else if (e.pointerType === 'mouse') { // Track hover states on desktop
            activePointers.set(e.pointerId, { 
                x: e.clientX, y: e.clientY, 
                px: e.clientX, py: e.clientY, 
                vx: 0, vy: 0 
            });
        }
    };

    const onPointerUp = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') {
            activePointers.delete(e.pointerId);
        }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    resize();
    update();

    return () => {
        window.removeEventListener('resize', resize);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div className="relative w-screen h-screen bg-slate-950 flex flex-col items-center justify-center overflow-hidden font-sans">
      {/* Magical Background Glow */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-indigo-900/60 via-slate-950 to-slate-950 pointer-events-none" />
      <div className="absolute w-[80vw] h-[80vw] sm:w-[40vw] sm:h-[40vw] bg-rose-500/20 blur-[100px] rounded-full mix-blend-screen pointer-events-none" />

      {/* Love Note */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 2.5, ease: "easeOut" }}
        className="z-0 text-center flex flex-col items-center px-6 max-w-5xl"
      >
        <motion.h1
           initial={{ opacity: 0, y: 20 }}
           animate={{ opacity: 1, y: 0 }}
           transition={{ delay: 0.5, duration: 1.5 }}
           className="font-vibes text-6xl sm:text-7xl md:text-9xl text-transparent bg-clip-text bg-gradient-to-br from-rose-200 via-pink-100 to-rose-300 drop-shadow-xl mb-4 leading-tight tracking-tight px-4"
           style={{ filter: "drop-shadow(0px 0px 15px rgba(255, 192, 203, 0.5))" }}
        >
          I love you
          <br />
          <span className="font-sans text-xl sm:text-2xl md:text-4xl text-rose-300 mt-6 md:mt-10 mb-2 md:mb-6 block tracking-[0.2em] font-light uppercase">
            Grace Ann Smith,
          </span>
        </motion.h1>
        
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.5, duration: 2 }}
          className="font-script text-3xl sm:text-4xl md:text-6xl text-pink-200/90 drop-shadow-md"
        >
          Forever to Infinity.
        </motion.p>
      </motion.div>

      {/* Interactive Canvas Overlay */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full z-10 pointer-events-none"
      />
    </div>
  );
}

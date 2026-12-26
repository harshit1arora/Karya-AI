"use client";
import { professionOf } from "@/lib/professions";
import { kits } from "@/lib/wardrobe";
import { useEffect, useRef, type RefObject } from "react";
import {
  gesture,
  portrait,
  type Articulation,
  type Expression,
} from "@/lib/portrait";
export function Companion({
  name,
  profession = "Doctor",
  mouth,
  expression = "rest",
}: {
  expression?: Expression;
  name: string;
  profession?: string;
  mouth: RefObject<Articulation>;
}) {
  const role = professionOf(profession);
  const mood = useRef(expression);
  useEffect(() => {
    mood.current = expression;
  }, [expression]);
  const canvas = useRef<HTMLCanvasElement>(null),
    yaw = useRef(0),
    drag = useRef<number | null>(null),
    look = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const c = canvas.current!,
      ctx = c.getContext("2d");
    if (!ctx) return;
    const draw = portrait(ctx, c.width, role);
    const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const center = () => {
      look.current = { x: 0, y: 0 };
    };
    const follow = (event: PointerEvent) => {
      if (
        quiet ||
        drag.current !== null ||
        event.pointerType === "touch" ||
        event.buttons
      )
        return;
      const box = c.getBoundingClientRect();
      const side = Math.min(box.width, box.height);
      if (!side) return;
      const dx = event.clientX - box.left - box.width / 2;
      const dy = event.clientY - box.top - box.height / 2 + side * 0.05;
      look.current = {
        x: Math.tanh(dx / Math.max(100, side * 0.62)),
        y: Math.tanh(dy / Math.max(90, side * 0.48)),
      };
    };
    window.addEventListener("pointermove", follow, {
      passive: true,
      capture: true,
    });
    document.documentElement.addEventListener("pointerleave", center);
    window.addEventListener("blur", center);
    let id = 0,
      last = -100,
      previous = NaN,
      lift = 0,
      attention = 0,
      thought = 0,
      concern = 0,
      gaze = 0,
      vertical = 0,
      pupilX = 0,
      pupilY = 0;
    function tick(now: number) {
      id = requestAnimationFrame(tick);
      if (
        document.hidden ||
        now - last < 32 ||
        (quiet &&
          previous === yaw.current &&
          mouth.current.open === 0 &&
          last > 0 &&
          now - last < 250)
      )
        return;
      const ease = 1 - Math.exp(-Math.min(100, now - last) / 130);
      const blend = (v: number, target: number) => v + (target - v) * ease;
      attention = blend(attention, Number(mood.current === "listening"));
      thought = blend(thought, Number(mood.current === "thinking"));
      concern = blend(concern, Number(mood.current === "clarifying"));
      gaze = blend(gaze, look.current.x);
      vertical = blend(vertical, look.current.y);
      // Eyes acquire the target just ahead of the slower head turn.
      const fast = 1 - Math.exp(-Math.min(100, now - last) / 52);
      pupilX += (look.current.x - pupilX) * fast;
      pupilY += (look.current.y - pupilY) * fast;
      last = now;
      previous = yaw.current;
      const target = quiet ? 0 : gesture(mouth.current);
      lift = blend(lift, target);
      draw(
        name === "Mira",
        yaw.current,
        now / 1000,
        mouth.current,
        gaze,
        quiet,
        lift,
        attention,
        thought,
        concern,
        vertical,
        pupilX,
        pupilY,
      );
    }
    // Pause software rendering when the preview scrolls off screen.
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(id);
      if (entry.isIntersecting) tick(performance.now());
    });
    visibility.observe(c);
    tick(performance.now());
    return () => {
      cancelAnimationFrame(id);
      visibility.disconnect();
      window.removeEventListener("pointermove", follow, true);
      document.documentElement.removeEventListener("pointerleave", center);
      window.removeEventListener("blur", center);
    };
  }, [name, mouth, role]);
  return (
    <canvas
      ref={canvas}
      width={400}
      height={400}
      tabIndex={0}
      aria-label={
        name + " · " + role + " · " + kits[role].tool +
        " • drag to rotate 360 degrees, arrow keys to turn, Home to face forward"
      }
      onPointerDown={(e) => {
        look.current = { x: 0, y: 0 };
        drag.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (drag.current !== null) {
          yaw.current +=
            ((e.clientX - drag.current) * Math.PI * 2) /
            e.currentTarget.clientWidth;
          drag.current = e.clientX;
        }
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onDoubleClick={() => {
        yaw.current = 0;
        look.current = { x: 0, y: 0 };
      }}
      onKeyDown={(e) => {
        if (["ArrowLeft", "ArrowRight", "Home"].includes(e.key))
          look.current = { x: 0, y: 0 };
        if (e.key === "ArrowLeft") yaw.current -= Math.PI / 8;
        if (e.key === "ArrowRight") yaw.current += Math.PI / 8;
        if (e.key === "Home") yaw.current = 0;
      }}
    />
  );
}

// Render once per selection so small previews never run animation loops.
export function KitPreview({name,profession}:{name:string;profession?:string}){
 const avatar=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const ctx=avatar.current?.getContext("2d");
  if(ctx) portrait(ctx,180,professionOf(profession??""))(name==="Mira",0,0,{open:0,round:0},0,true);
 },[name,profession]);
 return <canvas aria-hidden="true" ref={avatar} width={180} height={180}/>;
}

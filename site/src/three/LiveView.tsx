import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createStage, webgl, type StageApi, type StageOptions } from './stage';

/* A live 3D view with a still picture underneath: the picture is there at once, and stays if the browser cannot draw 3D. */
export function LiveView({ options, setup, poster, label, className = '', edge = true, children }: {
  options: StageOptions; setup: (s: StageApi) => void | (() => void); poster?: string; label: string; className?: string; /* fade the picture into the page at its borders */ edge?: boolean; children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null), [live, setLive] = useState(false);
  useEffect(() => {
    if (!box.current || !webgl()) return;
    const stage = createStage(box.current, options), clean = setup(stage);
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setLive(true)));
    return () => { cancelAnimationFrame(id); clean?.(); stage.dispose(); };
    // the scene is built once; everything that changes later goes through the setup function's own handles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className={`relative ${className}`} role="img" aria-label={label}>
      {poster && <img src={poster} alt="" className={`absolute inset-0 size-full object-contain transition-opacity duration-500 ${live ? 'opacity-0' : ''}`} />}
      <div ref={box} className={`absolute inset-0 ${edge ? 'stage-edge' : ''} transition-opacity duration-500 ${live ? 'cursor-grab opacity-100 active:cursor-grabbing' : 'opacity-0'}`} />
      {children}
    </div>
  );
}

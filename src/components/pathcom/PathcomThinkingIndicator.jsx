import React, { useEffect, useMemo, useState } from 'react';
import { Bot } from 'lucide-react';
import { buildProgressPlan, pickProgressMessage } from '../../lib/pathcom/progressMessages';

// Más rápido que esto los mensajes se leen como parpadeo, no como avance.
const ROTATE_MS = 5000;
const SHOW_ELAPSED_AFTER_S = 8;

export default function PathcomThinkingIndicator({ prompt = '', compact = false }) {
  const plan = useMemo(() => buildProgressPlan(prompt), [prompt]);
  const [startedAt] = useState(() => Date.now());
  const [elapsedMs, setElapsedMs] = useState(0);
  const [message, setMessage] = useState(() => pickProgressMessage(plan, 0));

  useEffect(() => {
    const tick = setInterval(() => setElapsedMs(Date.now() - startedAt), 1000);
    const rotate = setInterval(() => {
      setMessage((prev) => pickProgressMessage(plan, Date.now() - startedAt, prev));
    }, ROTATE_MS);
    return () => {
      clearInterval(tick);
      clearInterval(rotate);
    };
  }, [plan, startedAt]);

  const seconds = Math.floor(elapsedMs / 1000);

  return (
    <div className="flex items-start" role="status" aria-live="polite">
      <div
        className={`max-w-[90%] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] flex items-center gap-2 ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-xs sm:text-sm'
        }`}
      >
        <Bot size={14} className="text-[var(--accent-text)] shrink-0" aria-hidden="true" />
        <span className="flex gap-0.5 shrink-0" aria-hidden="true">
          {[0, 150, 300].map((delay) => (
            <span
              key={delay}
              className="h-1.5 w-1.5 rounded-full bg-[var(--accent-text)] motion-safe:animate-bounce"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </span>
        <span>{message}</span>
        {seconds >= SHOW_ELAPSED_AFTER_S && (
          <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">{seconds}s</span>
        )}
      </div>
    </div>
  );
}

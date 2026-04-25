"use client";

import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const WORK_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;

type Phase = "work" | "break";

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export function PomodoroTimer() {
  const [phase, setPhase] = useState<Phase>("work");
  const [remaining, setRemaining] = useState(WORK_SECONDS);
  const [running, setRunning] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const total = phase === "work" ? WORK_SECONDS : BREAK_SECONDS;
  const progress = ((total - remaining) / total) * 100;

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => {
        setRemaining((r) => {
          if (r <= 1) {
            clearInterval(intervalRef.current!);
            setRunning(false);
            const nextPhase = phase === "work" ? "break" : "work";
            setPhase(nextPhase);
            return nextPhase === "work" ? WORK_SECONDS : BREAK_SECONDS;
          }
          return r - 1;
        });
      }, 1000);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running, phase]);

  function reset() {
    setRunning(false);
    if (intervalRef.current) clearInterval(intervalRef.current);
    setPhase("work");
    setRemaining(WORK_SECONDS);
  }

  const label = phase === "work" ? "Focus" : "Break";
  const accent = phase === "work" ? "text-primary" : "text-green-500";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          aria-label="Pomodoro timer"
          className={cn("relative", running && "border-primary")}
        >
          <Timer className={cn("h-4 w-4", running ? accent : "")} />
          {running && (
            <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-52 p-3" onCloseAutoFocus={(e) => e.preventDefault()}>
        <div className="mb-2 flex items-center justify-between">
          <span className={cn("text-xs font-semibold uppercase tracking-wide", accent)}>
            {label}
          </span>
          <span className="font-mono text-xs text-muted-foreground">
            {Math.ceil(remaining / 60)} min left
          </span>
        </div>

        {/* Progress bar */}
        <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-1000",
              phase === "work" ? "bg-primary" : "bg-green-500",
            )}
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="mb-3 text-center font-mono text-3xl font-semibold tabular-nums">
          {formatTime(remaining)}
        </div>

        <div className="flex gap-2">
          <Button
            size="sm"
            variant={running ? "outline" : "default"}
            className="flex-1"
            onClick={() => setRunning((r) => !r)}
          >
            {running ? (
              <><Pause className="h-4 w-4" /> Pause</>
            ) : (
              <><Play className="h-4 w-4" /> Start</>
            )}
          </Button>
          <Button size="sm" variant="ghost" onClick={reset} aria-label="Reset">
            <RotateCcw className="h-4 w-4" />
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

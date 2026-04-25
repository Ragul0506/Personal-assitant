"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { getUserSettings } from "@/lib/api";

export function Clock() {
  const [time, setTime] = useState("");

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: getUserSettings,
    staleTime: 5 * 60_000,
  });

  const hour12 = settings?.clock_format === "12h";

  useEffect(() => {
    const updateTime = () => {
      setTime(
        new Intl.DateTimeFormat(undefined, {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12,
        }).format(new Date()),
      );
    };

    updateTime();
    const interval = window.setInterval(updateTime, 1000);
    return () => window.clearInterval(interval);
  }, [hour12]);

  return (
    <div className="font-mono text-sm tabular-nums text-muted-foreground">
      {time || "--:--:--"}
    </div>
  );
}

"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { getUserSettings, updateUserSettings } from "@/lib/api";
import type { ClockFormat, ThemeName, UserSettings } from "@/types";

const THEMES: Array<{ value: ThemeName; label: string }> = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "solarized", label: "Solarized" },
  { value: "high-contrast", label: "High Contrast" },
];

const CLOCK_FORMATS: Array<{ value: ClockFormat; label: string }> = [
  { value: "24h", label: "24-hour (14:30)" },
  { value: "12h", label: "12-hour (2:30 PM)" },
];

export default function SettingsPage() {
  const { setTheme } = useTheme();
  const [selectedTheme, setSelectedTheme] = useState<ThemeName>("dark");
  const [clockFormat, setClockFormat] = useState<ClockFormat>("24h");
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery({
    queryKey: ["settings"],
    queryFn: getUserSettings,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (settings) {
      setSelectedTheme(settings.theme);
      setClockFormat(settings.clock_format);
      setTheme(settings.theme);
    }
  }, [settings, setTheme]);

  const saveMutation = useMutation({
    mutationFn: (s: UserSettings) => updateUserSettings(s),
    onSuccess: (saved) => {
      queryClient.setQueryData(["settings"], saved);
      setTheme(saved.theme);
      toast.success("Settings saved");
    },
    onError: (err: Error) => {
      toast.error(err.message ?? "Failed to save settings");
    },
  });

  function handleThemeChange(value: ThemeName) {
    setSelectedTheme(value);
    setTheme(value);
  }

  const dirty =
    settings &&
    (settings.theme !== selectedTheme || settings.clock_format !== clockFormat);

  return (
    <div className="mx-auto max-w-xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Manage your workspace preferences.
        </p>
      </div>

      <section className="space-y-6 rounded-lg border bg-card p-6 shadow-sm">
        <h2 className="font-semibold">Appearance</h2>

        <div className="space-y-2">
          <label className="text-sm font-medium">Theme</label>
          {isLoading ? (
            <Skeleton className="h-9 w-full rounded-md" />
          ) : (
            <Select
              value={selectedTheme}
              onValueChange={(v) => handleThemeChange(v as ThemeName)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {THEMES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <p className="text-xs text-muted-foreground">
            Theme is applied immediately. Save to persist across sessions.
          </p>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Clock format</label>
          {isLoading ? (
            <Skeleton className="h-9 w-full rounded-md" />
          ) : (
            <Select
              value={clockFormat}
              onValueChange={(v) => setClockFormat(v as ClockFormat)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CLOCK_FORMATS.map((f) => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </section>

      <div className="flex items-center justify-between">
        {dirty ? (
          <p className="text-sm text-muted-foreground">You have unsaved changes.</p>
        ) : (
          <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-green-500" />
            All changes saved
          </span>
        )}
        <Button
          onClick={() =>
            saveMutation.mutate({ theme: selectedTheme, clock_format: clockFormat })
          }
          disabled={saveMutation.isPending || !dirty}
        >
          {saveMutation.isPending && (
            <Loader2 className="h-4 w-4 animate-spin" />
          )}
          Save settings
        </Button>
      </div>
    </div>
  );
}

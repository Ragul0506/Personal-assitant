"use client";

import { CalendarDays, FileText, Loader2, Pin, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

import { useAuth } from "@/app/providers";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import type { Todo } from "@/types";

const TODAY_KEY = () => `devvault:journal:${new Date().toISOString().slice(0, 10)}`;

export default function DashboardPage() {
  const { user } = useAuth();
  const [todos, setTodos] = useState<Todo[]>([]);
  const [loadingTodos, setLoadingTodos] = useState(true);
  const [journalEntry, setJournalEntry] = useState("");
  const [journalSaved, setJournalSaved] = useState(false);

  // Load todos from API
  useEffect(() => {
    const load = async () => {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) { setLoadingTodos(false); return; }

      const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";
      const res = await fetch(`${apiBase}/api/v1/todos/?completed=false`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) setTodos(await res.json());
      setLoadingTodos(false);
    };
    load();
  }, []);

  // Load today's journal entry from localStorage
  useEffect(() => {
    const saved = localStorage.getItem(TODAY_KEY());
    if (saved) setJournalEntry(saved);
  }, []);

  function saveJournal() {
    localStorage.setItem(TODAY_KEY(), journalEntry);
    setJournalSaved(true);
    setTimeout(() => setJournalSaved(false), 2000);
  }

  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="space-y-6">
      {/* Hero banner */}
      <section className="rounded-lg border bg-card p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1 text-xs text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              {today}
            </div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Welcome{user?.email ? `, ${user.email.split("@")[0]}` : ""}.
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Your workspace is ready for documents, notes, project memory, and focused tasks.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-md border bg-background px-4 py-3">
              <div className="text-2xl font-semibold">{todos.length}</div>
              <div className="text-xs text-muted-foreground">Open tasks</div>
            </div>
            <div className="rounded-md border bg-background px-4 py-3">
              <div className="text-2xl font-semibold">
                {journalEntry.trim() ? "✍" : "—"}
              </div>
              <div className="text-xs text-muted-foreground">Journal</div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_0.9fr]">
        {/* Pinned items placeholder */}
        <section className="rounded-lg border bg-card p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Pin className="h-4 w-4 text-primary" />
            <h2 className="font-semibold">Pinned items</h2>
          </div>
          <div className="rounded-md border border-dashed bg-background p-8 text-center text-sm text-muted-foreground">
            Pinned documents, notes, and diagrams will appear here.
          </div>
        </section>

        {/* Daily journal */}
        <section className="rounded-lg border bg-card p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-primary" />
              <h2 className="font-semibold">Daily journal</h2>
            </div>
            <Button
              size="sm"
              variant={journalSaved ? "outline" : "default"}
              onClick={saveJournal}
              disabled={!journalEntry.trim()}
            >
              {journalSaved ? "Saved ✓" : "Save"}
            </Button>
          </div>
          <textarea
            className="h-36 w-full resize-none rounded-md border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            placeholder={`What's on your mind today? (${today})`}
            value={journalEntry}
            onChange={(e) => setJournalEntry(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "s") {
                e.preventDefault();
                saveJournal();
              }
            }}
          />
          <p className="mt-1 text-right text-[10px] text-muted-foreground">
            Saved locally · ⌘S to save
          </p>
        </section>
      </div>

      {/* Upcoming todos */}
      <section className="rounded-lg border bg-card p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">Upcoming tasks</h2>
        </div>
        {loadingTodos ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading tasks…
          </div>
        ) : todos.length === 0 ? (
          <div className="rounded-md border border-dashed bg-background p-8 text-center text-sm text-muted-foreground">
            No upcoming tasks. Head to&nbsp;
            <a href="/todos" className="underline underline-offset-2">
              Tasks
            </a>
            &nbsp;to add one.
          </div>
        ) : (
          <div className="divide-y rounded-md border">
            {todos.slice(0, 6).map((todo) => (
              <div key={todo.id} className="flex items-center justify-between gap-4 p-4">
                <div>
                  <div className="font-medium">{todo.title}</div>
                  {todo.description && (
                    <div className="mt-0.5 text-sm text-muted-foreground line-clamp-1">
                      {todo.description}
                    </div>
                  )}
                </div>
                <div className="flex-shrink-0 text-right text-xs text-muted-foreground">
                  <div
                    className={
                      todo.priority === "high"
                        ? "font-medium text-destructive"
                        : "capitalize"
                    }
                  >
                    {todo.priority}
                  </div>
                  <div>
                    {todo.due_date
                      ? new Date(todo.due_date).toLocaleDateString()
                      : "No due date"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

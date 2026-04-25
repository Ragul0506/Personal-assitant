"use client";

import { Check, Edit3, FileText, Save, Trash2, X } from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";

import { Button } from "@/components/ui/button";
import type { SegregatedItem } from "@/types";

interface SegregatedItemCardProps {
  item: SegregatedItem;
  onSave?: (content: string) => void;
  onDelete?: () => void;
  saving?: boolean;
  deleting?: boolean;
}

export function SegregatedItemCard({
  item,
  onSave,
  onDelete,
  saving = false,
  deleting = false,
}: SegregatedItemCardProps) {
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState(item.content);

  const save = () => {
    onSave?.(content);
    setEditing(false);
  };

  return (
    <article className="rounded-lg border bg-card p-4 shadow-sm transition-colors hover:border-primary/40">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="rounded-md border bg-background p-2">
            <FileText className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">
              Page {item.page_number ?? "-"}
            </div>
            <div className="text-xs text-muted-foreground">
              {new Date(item.created_at).toLocaleString()}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 gap-1">
          {editing ? (
            <>
              <Button size="icon" variant="ghost" onClick={save} disabled={saving}>
                {saving ? <Save className="h-4 w-4 animate-pulse" /> : <Check className="h-4 w-4" />}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => {
                  setContent(item.content);
                  setEditing(false);
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <Button size="icon" variant="ghost" onClick={() => setEditing(true)}>
              <Edit3 className="h-4 w-4" />
            </Button>
          )}
          <Button size="icon" variant="ghost" onClick={onDelete} disabled={deleting}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {editing ? (
        <textarea
          className="min-h-44 w-full rounded-md border bg-background p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
          value={content}
          onChange={(event) => setContent(event.target.value)}
        />
      ) : (
        <div className="space-y-3 text-sm leading-6 text-foreground [&_a]:text-primary [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_pre]:overflow-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3">
          <ReactMarkdown>{item.content || "_No extracted text on this page._"}</ReactMarkdown>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {item.tags?.length ? (
          item.tags.map((tag) => (
            <span key={tag.id} className="rounded-full border bg-background px-2 py-1 text-xs text-muted-foreground">
              #{tag.name}
            </span>
          ))
        ) : (
          <span className="rounded-full border bg-background px-2 py-1 text-xs text-muted-foreground">
            No tags
          </span>
        )}
      </div>
    </article>
  );
}

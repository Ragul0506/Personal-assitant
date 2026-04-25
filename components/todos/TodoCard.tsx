"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { format, isPast, isToday, parseISO } from "date-fns";
import { AlertCircle, Calendar, GripVertical, Pencil, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Project, Todo, TodoPriority } from "@/types";

interface TodoCardProps {
  todo: Todo;
  projects: Project[];
  onEdit: (todo: Todo) => void;
  onDelete: (id: string) => void;
}

function priorityVariant(priority: TodoPriority) {
  switch (priority) {
    case "high":
      return "danger";
    case "medium":
      return "warning";
    case "low":
      return "success";
  }
}

function priorityLabel(priority: TodoPriority) {
  return priority.charAt(0).toUpperCase() + priority.slice(1);
}

function isOverdue(dateStr: string | null | undefined, completed: boolean) {
  if (!dateStr || completed) return false;
  const d = parseISO(dateStr);
  return isPast(d) && !isToday(d);
}

function isDueToday(dateStr: string | null | undefined, completed: boolean) {
  if (!dateStr || completed) return false;
  return isToday(parseISO(dateStr));
}

export function TodoCard({ todo, projects, onEdit, onDelete }: TodoCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: todo.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const project = projects.find((p) => p.id === todo.project_id);
  const overdue = isOverdue(todo.due_date, todo.completed);
  const dueToday = isDueToday(todo.due_date, todo.completed);

  return (
    <Card
      ref={setNodeRef}
      style={style}
      className="group cursor-default select-none border border-border/60 bg-card/80 transition-shadow hover:shadow-md"
    >
      <CardContent className="p-3">
        <div className="flex items-start gap-2">
          {/* Drag handle */}
          <button
            type="button"
            aria-label="Drag to reorder"
            className="mt-0.5 flex-shrink-0 cursor-grab touch-none text-muted-foreground/40 hover:text-muted-foreground active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" />
          </button>

          <div className="min-w-0 flex-1 space-y-1.5">
            {/* Title row */}
            <div className="flex items-start justify-between gap-2">
              <p
                className={`text-sm font-medium leading-snug ${
                  todo.completed ? "text-muted-foreground line-through" : "text-foreground"
                }`}
              >
                {todo.title}
              </p>
              {/* Action buttons */}
              <div className="flex flex-shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  aria-label="Edit task"
                  onClick={() => onEdit(todo)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-destructive hover:text-destructive"
                  aria-label="Delete task"
                  onClick={() => onDelete(todo.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {/* Description */}
            {todo.description && (
              <p className="line-clamp-2 text-xs text-muted-foreground">{todo.description}</p>
            )}

            {/* Footer: due date + priority + project */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={priorityVariant(todo.priority)} className="text-[10px]">
                {priorityLabel(todo.priority)}
              </Badge>

              {todo.due_date && (
                <span
                  className={`inline-flex items-center gap-1 text-[11px] ${
                    overdue
                      ? "text-red-500 dark:text-red-400"
                      : dueToday
                        ? "text-yellow-500 dark:text-yellow-400"
                        : "text-muted-foreground"
                  }`}
                >
                  {overdue || dueToday ? (
                    <AlertCircle className="h-3 w-3" />
                  ) : (
                    <Calendar className="h-3 w-3" />
                  )}
                  {format(parseISO(todo.due_date), "MMM d")}
                </span>
              )}

              {project && (
                <span className="max-w-[90px] truncate text-[11px] text-muted-foreground">
                  {project.name}
                </span>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useDroppable } from "@dnd-kit/core";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { AddTaskDialog } from "@/components/todos/AddTaskDialog";
import { EditTaskDialog } from "@/components/todos/EditTaskDialog";
import { TodoCard } from "@/components/todos/TodoCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDeleteTodo, useTodos, useToggleTodo, useUpdateTodo } from "@/hooks/useTodos";
import { getProjects } from "@/lib/api";
import type { Todo } from "@/types";

type ColumnId = "todo" | "doing" | "done";

interface Column {
  id: ColumnId;
  label: string;
  accent: string;
}

const COLUMNS: Column[] = [
  { id: "todo", label: "Todo", accent: "bg-blue-500" },
  { id: "doing", label: "Doing", accent: "bg-yellow-500" },
  { id: "done", label: "Done", accent: "bg-green-500" },
];

function getColumn(todo: Todo): ColumnId {
  if (todo.completed) return "done";
  if (todo.priority === "high") return "doing";
  return "todo";
}

// ── Droppable column wrapper ──────────────────────────────────────────────────

function DroppableColumn({
  column,
  todos,
  allProjects,
  onEdit,
  onDelete,
  isLoading,
}: {
  column: Column;
  todos: Todo[];
  allProjects: import("@/types").Project[];
  onEdit: (todo: Todo) => void;
  onDelete: (id: string) => void;
  isLoading: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-3">
      {/* Column header */}
      <div className="flex items-center gap-2 px-1">
        <div className={`h-2.5 w-2.5 rounded-full ${column.accent}`} />
        <span className="text-sm font-semibold">{column.label}</span>
        <span className="ml-auto text-xs text-muted-foreground">{todos.length}</span>
      </div>

      {/* Drop area */}
      <div
        ref={setNodeRef}
        className={`flex min-h-[120px] flex-col gap-2 rounded-lg p-1 transition-colors ${
          isOver ? "bg-accent/40 ring-2 ring-primary/30" : ""
        }`}
        aria-label={`${column.label} column drop area`}
      >
        {isLoading ? (
          <>
            <Skeleton className="h-20 w-full rounded-lg" />
            <Skeleton className="h-16 w-full rounded-lg" />
          </>
        ) : todos.length === 0 ? (
          <div className="flex flex-1 items-center justify-center py-8 text-center">
            <p className="text-xs text-muted-foreground">No tasks yet</p>
          </div>
        ) : (
          <SortableContext items={todos.map((t) => t.id)} strategy={verticalListSortingStrategy}>
            {todos.map((todo) => (
              <TodoCard
                key={todo.id}
                todo={todo}
                projects={allProjects}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            ))}
          </SortableContext>
        )}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function TodosPage() {
  const [addOpen, setAddOpen] = useState(false);
  const [editTodo, setEditTodo] = useState<Todo | null>(null);
  const [activeTodo, setActiveTodo] = useState<Todo | null>(null);

  const { data: todos = [], isLoading: todosLoading, isError } = useTodos();
  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: getProjects,
    staleTime: 60_000,
  });

  const updateTodo = useUpdateTodo();
  const toggleTodo = useToggleTodo();
  const deleteTodo = useDeleteTodo();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const columnTodos: Record<ColumnId, Todo[]> = {
    todo: todos.filter((t) => !t.completed && t.priority !== "high"),
    doing: todos.filter((t) => !t.completed && t.priority === "high"),
    done: todos.filter((t) => t.completed),
  };

  function handleDragStart({ active }: DragStartEvent) {
    const found = todos.find((t) => t.id === active.id);
    setActiveTodo(found ?? null);
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setActiveTodo(null);

    if (!over || active.id === over.id) return;

    const sourceCol = getColumn(todos.find((t) => t.id === active.id)!);

    // Resolve target column: the over.id can be a column ID or a card ID
    let targetCol: ColumnId;
    if (over.id === "todo" || over.id === "doing" || over.id === "done") {
      targetCol = over.id as ColumnId;
    } else {
      // over.id is a card — find which column it belongs to
      const overTodo = todos.find((t) => t.id === over.id);
      if (!overTodo) return;
      targetCol = getColumn(overTodo);
    }

    if (sourceCol === targetCol) return;

    const id = String(active.id);

    if (targetCol === "done") {
      toggleTodo.mutate(id);
    } else if (targetCol === "doing") {
      updateTodo.mutate({ id, input: { priority: "high", completed: false } });
    } else {
      updateTodo.mutate({ id, input: { priority: "medium", completed: false } });
    }
  }

  function handleDelete(id: string) {
    deleteTodo.mutate(id);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tasks</h1>
          <p className="text-sm text-muted-foreground">
            {todos.length} task{todos.length !== 1 ? "s" : ""} total
          </p>
        </div>
        <Button onClick={() => setAddOpen(true)} aria-label="Add new task">
          <Plus className="h-4 w-4" />
          Add Task
        </Button>
      </div>

      {/* Error state */}
      {isError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Failed to load tasks. Please refresh the page.
        </div>
      )}

      {/* Kanban board */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {COLUMNS.map((col) => (
            <DroppableColumn
              key={col.id}
              column={col}
              todos={columnTodos[col.id]}
              allProjects={projects}
              onEdit={(todo) => setEditTodo(todo)}
              onDelete={handleDelete}
              isLoading={todosLoading}
            />
          ))}
        </div>

        {/* Floating drag overlay */}
        <DragOverlay>
          {activeTodo && (
            <div className="rotate-1 opacity-90">
              <TodoCard
                todo={activeTodo}
                projects={projects}
                onEdit={() => undefined}
                onDelete={() => undefined}
              />
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {/* Dialogs */}
      <AddTaskDialog
        projects={projects}
        open={addOpen}
        onOpenChange={setAddOpen}
      />
      <EditTaskDialog
        todo={editTodo}
        projects={projects}
        open={editTodo !== null}
        onOpenChange={(open) => {
          if (!open) setEditTodo(null);
        }}
      />
    </div>
  );
}

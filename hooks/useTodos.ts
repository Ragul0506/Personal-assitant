import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  createTodo,
  deleteTodo,
  getTodos,
  toggleTodo,
  updateTodo,
  type CreateTodoInput,
  type TodoFilters,
  type UpdateTodoInput,
} from "@/lib/api";
import type { Todo } from "@/types";

const TODOS_KEY = "todos";

export function useTodos(filters?: TodoFilters) {
  return useQuery({
    queryKey: [TODOS_KEY, filters],
    queryFn: () => getTodos(filters),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

export function useCreateTodo() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateTodoInput) => createTodo(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [TODOS_KEY] });
      toast.success("Task created");
    },
    onError: (err: Error) => {
      toast.error(err.message ?? "Failed to create task");
    },
  });
}

export function useUpdateTodo() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateTodoInput }) =>
      updateTodo(id, input),
    onMutate: async ({ id, input }) => {
      await qc.cancelQueries({ queryKey: [TODOS_KEY] });
      const snapshots = qc.getQueriesData<Todo[]>({ queryKey: [TODOS_KEY] });

      qc.setQueriesData<Todo[]>({ queryKey: [TODOS_KEY] }, (old) =>
        old?.map((t) => (t.id === id ? { ...t, ...input } : t)),
      );

      return { snapshots };
    },
    onError: (err: Error, _vars, ctx) => {
      if (ctx?.snapshots) {
        for (const [key, data] of ctx.snapshots) {
          qc.setQueryData(key, data);
        }
      }
      toast.error(err.message ?? "Failed to update task");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: [TODOS_KEY] });
    },
  });
}

export function useToggleTodo() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => toggleTodo(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: [TODOS_KEY] });
      const snapshots = qc.getQueriesData<Todo[]>({ queryKey: [TODOS_KEY] });

      qc.setQueriesData<Todo[]>({ queryKey: [TODOS_KEY] }, (old) =>
        old?.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
      );

      return { snapshots };
    },
    onError: (err: Error, _id, ctx) => {
      if (ctx?.snapshots) {
        for (const [key, data] of ctx.snapshots) {
          qc.setQueryData(key, data);
        }
      }
      toast.error(err.message ?? "Failed to toggle task");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: [TODOS_KEY] });
    },
  });
}

export function useDeleteTodo() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteTodo(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: [TODOS_KEY] });
      const snapshots = qc.getQueriesData<Todo[]>({ queryKey: [TODOS_KEY] });

      qc.setQueriesData<Todo[]>({ queryKey: [TODOS_KEY] }, (old) =>
        old?.filter((t) => t.id !== id),
      );

      return { snapshots };
    },
    onError: (err: Error, _id, ctx) => {
      if (ctx?.snapshots) {
        for (const [key, data] of ctx.snapshots) {
          qc.setQueryData(key, data);
        }
      }
      toast.error(err.message ?? "Failed to delete task");
    },
    onSuccess: () => {
      toast.success("Task deleted");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: [TODOS_KEY] });
    },
  });
}

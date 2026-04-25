import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { deleteSegregatedItem, getImages, getSegregatedItems, updateSegregatedItem } from "@/lib/api";
import type { SegregatedItem, SegregatedItemType } from "@/types";

type SegregatedItemsQueryContext = {
  previous: unknown;
  queryKey: readonly unknown[];
};

export function useSegregatedItems(projectId: string, type?: SegregatedItemType) {
  return useQuery({
    queryKey: ["segregated-items", projectId, type],
    queryFn: () => getSegregatedItems({ projectId, type }),
    enabled: Boolean(projectId),
  });
}

export function useProjectImages(projectId: string) {
  return useQuery({
    queryKey: ["images", projectId],
    queryFn: () => getImages(projectId),
    enabled: Boolean(projectId),
  });
}

export function useUpdateSegregatedItem(projectId: string, type?: SegregatedItemType) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ itemId, content }: { itemId: string; content: string }) =>
      updateSegregatedItem(itemId, content),
    onMutate: async ({ itemId, content }: { itemId: string; content: string }) => {
      const queryKey = ["segregated-items", projectId, type];
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData(queryKey);

      queryClient.setQueryData(queryKey, (items: SegregatedItem[] | undefined) =>
        items?.map((item) => (item.id === itemId ? { ...item, content } : item)),
      );

      return { previous, queryKey };
    },
    onError: (_error: Error, _variables: { itemId: string; content: string }, context?: SegregatedItemsQueryContext) => {
      if (context?.previous) {
        queryClient.setQueryData(context.queryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["segregated-items", projectId] });
    },
  });
}

export function useDeleteSegregatedItem(projectId: string, type?: SegregatedItemType) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (itemId: string) => deleteSegregatedItem(itemId),
    onMutate: async (itemId: string) => {
      const queryKey = ["segregated-items", projectId, type];
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData(queryKey);

      queryClient.setQueryData(queryKey, (items: SegregatedItem[] | undefined) =>
        items?.filter((item) => item.id !== itemId),
      );

      return { previous, queryKey };
    },
    onError: (_error: Error, _variables: string, context?: SegregatedItemsQueryContext) => {
      if (context?.previous) {
        queryClient.setQueryData(context.queryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["segregated-items", projectId] });
    },
  });
}

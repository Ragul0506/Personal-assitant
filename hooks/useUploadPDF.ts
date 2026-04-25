import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { getDocumentStatus, uploadPDF } from "@/lib/api";
import type { DocumentStatus } from "@/types";

type UploadState = "idle" | "uploading" | "processing" | "completed" | "failed";

export function useUploadPDF(projectId: string) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<UploadState>("idle");
  const [progress, setProgress] = useState(0);
  const [documentId, setDocumentId] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (file: File) => uploadPDF(projectId, file),
    onMutate: () => {
      setStatus("uploading");
      setProgress(20);
      setDocumentId(null);
    },
    onSuccess: async (result: { document_id: string; status: "processing" }): Promise<DocumentStatus | undefined> => {
      setDocumentId(result.document_id);
      setStatus("processing");
      setProgress(45);

      for (;;) {
        await new Promise((resolve) => window.setTimeout(resolve, 2000));
        const document = await getDocumentStatus(result.document_id);

        if (document.status === "completed") {
          setStatus("completed");
          setProgress(100);
          queryClient.invalidateQueries({ queryKey: ["segregated-items", projectId] });
          queryClient.invalidateQueries({ queryKey: ["project", projectId] });
          return document;
        }

        if (document.status === "failed") {
          setStatus("failed");
          setProgress(100);
          throw new Error("PDF processing failed");
        }

        setProgress((value) => Math.min(value + 10, 90));
      }
    },
    onError: () => {
      setStatus("failed");
      setProgress(100);
    },
  });

  return {
    ...mutation,
    documentId,
    progress,
    status,
    resetUpload: () => {
      mutation.reset();
      setStatus("idle");
      setProgress(0);
      setDocumentId(null);
    },
  };
}

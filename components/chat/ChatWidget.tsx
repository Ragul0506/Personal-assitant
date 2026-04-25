"use client";

import { Info, MessageCircle, Send, X } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import { chatWithAI } from "@/lib/api";
import { useChatStore } from "@/store/chatStore";
import { cn } from "@/lib/utils";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Message {
  role: "user" | "assistant";
  content: string;
}

const THERIYALA = "Theriyala (I don't know).";

// ── Typing indicator ──────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex items-end gap-2">
      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground text-xs font-semibold">
        AI
      </div>
      <div className="rounded-2xl rounded-bl-sm bg-secondary px-4 py-3">
        <div className="flex gap-1" aria-label="Assistant is typing">
          {["-0.3s", "-0.15s", "0s"].map((delay) => (
            <span
              key={delay}
              className="block h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60"
              style={{ animationDelay: delay }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Message bubble ────────────────────────────────────────────────────────────

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === "user";
  const isTheriyala = !isUser && message.content === THERIYALA;

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">
          {message.content}
        </div>
      </div>
    );
  }

  if (isTheriyala) {
    return (
      <div className="flex items-end gap-2">
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground text-xs font-semibold">
          AI
        </div>
        <div className="flex max-w-[80%] items-start gap-2 rounded-2xl rounded-bl-sm border border-amber-400/40 bg-amber-500/10 px-4 py-2.5">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-500 dark:text-amber-400" />
          <p className="text-sm italic text-amber-700 dark:text-amber-300">{message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-end gap-2">
      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground text-xs font-semibold">
        AI
      </div>
      <div className="max-w-[80%] rounded-2xl rounded-bl-sm bg-secondary px-4 py-2.5 text-sm text-secondary-foreground">
        {message.content}
      </div>
    </div>
  );
}

// ── Main widget ───────────────────────────────────────────────────────────────

export function ChatWidget() {
  const { isOpen, setOpen, toggle } = useChatStore();
  const params = useParams();
  const projectId = typeof params?.id === "string" ? params.id : undefined;

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  // Focus input when panel opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  async function sendMessage() {
    const question = input.trim();
    if (!question || isLoading) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: question }]);
    setIsLoading(true);

    try {
      const { answer } = await chatWithAI(question, projectId);
      setMessages((prev) => [...prev, { role: "assistant", content: answer }]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to get a response");
      // Remove the user message on failure so they can retry
      setMessages((prev) => prev.slice(0, -1));
      setInput(question);
    } finally {
      setIsLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  const isEmpty = messages.length === 0;

  return (
    <>
      {/* FAB toggle button — z-60 stays above the sheet overlay */}
      <Button
        onClick={toggle}
        className={cn(
          "fixed bottom-6 right-6 z-[60] h-14 w-14 rounded-full shadow-xl transition-transform duration-200",
          isOpen && "rotate-[360deg]",
        )}
        aria-label={isOpen ? "Close chat" : "Open DevVault AI chat"}
      >
        {isOpen ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
      </Button>

      {/* Slide-over panel */}
      <Sheet open={isOpen} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          hideOverlay={false}
          className="flex w-full flex-col gap-0 p-0 sm:w-[400px]"
          // Suppress the default close button Radix adds via DialogPrimitive.Close
          onInteractOutside={(e) => e.preventDefault()}
        >
          {/* Visually hidden title for screen readers */}
          <SheetTitle className="sr-only">Ask DevVault AI</SheetTitle>

          {/* ── Header ───────────────────────────────────────────── */}
          <div className="flex h-14 flex-shrink-0 items-center justify-between border-b px-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <MessageCircle className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold leading-none">Ask DevVault AI</p>
                {projectId && (
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Context: current project
                  </p>
                )}
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Close chat"
              onClick={() => setOpen(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* ── Messages ─────────────────────────────────────────── */}
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
            {isEmpty && !isLoading ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
                  <MessageCircle className="h-6 w-6 text-muted-foreground" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium">How can I help?</p>
                  <p className="text-xs text-muted-foreground">
                    Ask anything about your{" "}
                    {projectId ? "project notes, documents, or diagrams." : "knowledge base."}
                  </p>
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg, idx) => (
                  <MessageBubble key={idx} message={msg} />
                ))}
                {isLoading && <TypingIndicator />}
              </>
            )}
            <div ref={bottomRef} />
          </div>

          {/* ── Input area ───────────────────────────────────────── */}
          <div className="flex-shrink-0 border-t bg-background/95 px-3 py-3">
            <div className="flex items-center gap-2">
              <Input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask a question…"
                disabled={isLoading}
                className="flex-1 border-muted-foreground/20 bg-muted/40 focus-visible:ring-primary/40"
                aria-label="Chat input"
              />
              <Button
                size="icon"
                onClick={sendMessage}
                disabled={!input.trim() || isLoading}
                aria-label="Send message"
                className="flex-shrink-0"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
            <p className="mt-1.5 text-center text-[10px] text-muted-foreground/60">
              Press Enter to send · Powered by RAG
            </p>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

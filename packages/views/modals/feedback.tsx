"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@chimii/ui/components/ui/dialog";
import { Button } from "@chimii/ui/components/ui/button";
import { FileUploadButton } from "@chimii/ui/components/common/file-upload-button";
import { api } from "@chimii/core/api";
import {
  useCreateFeedback,
  useFeedbackDraftStore,
  FEEDBACK_KINDS,
  type FeedbackKind,
} from "@chimii/core/feedback";
import { useCurrentWorkspace } from "@chimii/core/paths";
import { CHIMII_GITHUB_REPOSITORY_URL } from "@chimii/core/constants/release-repository";
import { useT } from "../i18n";

const MAX_MESSAGE_LEN = 10000;

const FEEDBACK_KIND_SET = new Set<FeedbackKind>(FEEDBACK_KINDS);

function composeFeedbackInitialMessage(
  draftMessage: string,
  incomingInitialMessage: string,
) {
  const draft = draftMessage.trim();
  const incoming = incomingInitialMessage.trim();
  if (!incoming) return draftMessage;
  if (!draft) return incomingInitialMessage;
  if (draft.includes(incoming)) return draftMessage;
  return `${draftMessage}

---

${incomingInitialMessage}`;
}

export function FeedbackModal({
  onClose,
  data,
  initialMessage,
}: {
  onClose: () => void;
  data?: Record<string, unknown> | null;
  initialMessage?: string;
}) {
  const { t } = useT("modals");
  const { t: tEditor } = useT("editor");
  const workspace = useCurrentWorkspace();
  const draft = useFeedbackDraftStore((s) => s.draft);
  const setDraft = useFeedbackDraftStore((s) => s.setDraft);
  const clearDraft = useFeedbackDraftStore((s) => s.clearDraft);

  const incomingInitialMessage =
    initialMessage ??
    (typeof data?.initialMessage === "string" ? data.initialMessage : "");
  const kind =
    typeof data?.kind === "string" &&
    FEEDBACK_KIND_SET.has(data.kind as FeedbackKind)
      ? (data.kind as FeedbackKind)
      : undefined;
  const seededMessage = composeFeedbackInitialMessage(
    draft.message,
    incomingInitialMessage,
  );
  const [message, setMessage] = useState(seededMessage);
  const [uploading, setUploading] = useState(false);
  async function upload(file: File) {
    if (uploading || mutation.isPending) return;
    setUploading(true);
    try {
      const attachment = await api.uploadFile(file);
      const next = message + "\n![](" + attachment.markdown_url + ")\n";
      setMessage(next);
      setDraft({ message: next });
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t(($) => $.feedback.toast_uploading),
      );
    } finally {
      setUploading(false);
    }
  }
  const mutation = useCreateFeedback();

  const canSubmit =
    message.trim().length > 0 &&
    message.length <= MAX_MESSAGE_LEN &&
    !mutation.isPending &&
    !uploading;

  const handleSubmit = async () => {
    if (mutation.isPending) return;
    // Keep the toast on this path: the shortcut can fire while the button is
    // disabled and off-screen, so a silent no-op would read as a dead ⌘+Enter.
    if (uploading) {
      toast.info(t(($) => $.feedback.toast_uploading));
      return;
    }
    const latest = message.trim();
    if (!latest) return;
    if (latest.length > MAX_MESSAGE_LEN) {
      toast.error(t(($) => $.feedback.toast_too_long));
      return;
    }
    try {
      await mutation.mutateAsync({
        message: latest,
        url: typeof window !== "undefined" ? window.location.href : undefined,
        workspace_id: workspace?.id,
        kind,
      });
      clearDraft();
      toast.success(t(($) => $.feedback.toast_sent));
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : t(($) => $.feedback.toast_failed);
      toast.error(msg);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-2xl !h-[28rem] p-0 gap-0 flex flex-col overflow-hidden">
        <DialogHeader className="px-5 pt-4 pb-2 shrink-0">
          <DialogTitle>{t(($) => $.feedback.title)}</DialogTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            {t(($) => $.feedback.github_hint_prefix)}
            <a
              href={`${CHIMII_GITHUB_REPOSITORY_URL}/issues`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand underline decoration-brand/40 underline-offset-2 hover:decoration-brand"
            >
              {t(($) => $.feedback.github_hint_link)}
            </a>
          </p>
        </DialogHeader>

        <div className="flex-1 min-h-0 px-5 pb-3">
          <div className="relative h-full overflow-y-auto rounded-lg border-1 border-border transition-colors focus-within:border-brand">
            <textarea
              autoFocus
              className="w-full h-full resize-none p-3 outline-none"
              value={message}
              disabled={uploading || mutation.isPending}
              aria-label={t(($) => $.feedback.placeholder)}
              placeholder={t(($) => $.feedback.placeholder)}
              maxLength={MAX_MESSAGE_LEN}
              onChange={(event) => {
                const message = event.target.value;
                setMessage(message);
                setDraft({ message });
              }}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  (event.ctrlKey || event.metaKey) &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  void handleSubmit();
                }
              }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between px-4 py-3 border-t shrink-0">
          <FileUploadButton size="sm" onSelect={upload} />
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={!canSubmit}
            aria-disabled={uploading || undefined}
            aria-busy={uploading || undefined}
          >
            {mutation.isPending
              ? t(($) => $.feedback.sending)
              : uploading
                ? tEditor(($) => $.upload.in_progress)
                : t(($) => $.feedback.send)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

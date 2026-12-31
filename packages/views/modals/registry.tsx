"use client";

import { useModalStore } from "@chimii/core/modals";
import { CreateWorkspaceModal } from "./create-workspace";

import { FeedbackModal } from "./feedback";

export function ModalRegistry() {
  const modal = useModalStore((s) => s.modal);
  const data = useModalStore((s) => s.data);
  const close = useModalStore((s) => s.close);

  switch (modal) {
    case "create-workspace":
      return <CreateWorkspaceModal onClose={close} />;
    case "feedback":
      return <FeedbackModal onClose={close} data={data} />;
    default:
      return null;
  }
}

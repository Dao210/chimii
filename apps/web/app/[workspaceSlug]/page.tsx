"use client";

import { useEffect } from "react";
import { useCurrentWorkspace } from "@chimii/core/paths";
import { workspaceEntry } from "@chimii/core/paths/apps";
import { useNavigation } from "@chimii/views/navigation";

export default function WorkspaceIndexPage() {
  const workspace = useCurrentWorkspace();
  const { replace, searchParams } = useNavigation();
  const dest =
    workspace &&
    workspaceEntry(
      workspace,
      searchParams.get("entry") === "build" ? "build" : "creations",
    );
  useEffect(() => {
    if (dest) replace(dest);
  }, [dest, replace]);
  return null;
}

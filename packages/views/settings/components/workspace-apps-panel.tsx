import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@chimii/core/api";
import type {
  Workspace,
  WorkspaceApp,
  WorkspaceApps,
} from "@chimii/core/types/workspace";
import { workspaceKeys } from "@chimii/core/workspace/queries";
import { Button } from "@chimii/ui/components/ui/button";
import { useT } from "../../i18n";
import { SettingsSection } from "./settings-layout";

const initial: WorkspaceApps = {
  pinned_apps: ["build", "circuit"],
  default_app: "",
};
const ids: WorkspaceApp[] = ["hanzi", "build", "circuit"];

export function WorkspaceAppsPanel({ workspace }: { workspace: Workspace }) {
  const { t } = useT("hanzi");
  const labels = useT("layout");
  const qc = useQueryClient();
  const { pinned_apps: pinned, default_app: home } =
    workspace.app_config ?? initial;
  const update = useMutation({
    mutationFn: (app_config: WorkspaceApps) =>
      api.updateWorkspace(workspace.id, { app_config }),
    onSuccess: (next) =>
      qc.setQueryData<Workspace[]>(workspaceKeys.list(), (old) =>
        old?.map((w) => (w.id === next.id ? next : w)),
      ),
    onSettled: () => qc.invalidateQueries({ queryKey: workspaceKeys.list() }),
  });
  return (
    <SettingsSection title={t(($) => $.manage)}>
      <p className="text-sm text-muted-foreground">{t(($) => $.pinHelp)}</p>
      {ids.map((id) => {
        const added = pinned.includes(id);
        return (
          <div key={id} className="flex items-center gap-2 py-2">
            <span className="flex-1 font-medium">
              {labels.t(($) => $.nav[id])}
            </span>
            {home === id ? (
              <span className="text-sm">{t(($) => $.default)}</span>
            ) : (
              added && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={update.isPending}
                  onClick={() =>
                    update.mutate({ pinned_apps: pinned, default_app: id })
                  }
                >
                  {t(($) => $.makeDefault)}
                </Button>
              )
            )}
            <Button
              size="sm"
              variant={added ? "ghost" : "default"}
              disabled={
                update.isPending ||
                home === id ||
                (added && pinned.length === 1)
              }
              onClick={() => {
                const next = added
                  ? pinned.filter((k) => k !== id)
                  : [...pinned, id];
                update.mutate({
                  pinned_apps: next,
                  default_app:
                    home ||
                    (next.includes("build") && next.includes("circuit")
                      ? ""
                      : next[0]!),
                });
              }}
            >
              {added ? t(($) => $.remove) : t(($) => $.add)}
            </Button>
          </div>
        );
      })}
      {update.isError && <p role="alert">{t(($) => $.failed)}</p>}
    </SettingsSection>
  );
}

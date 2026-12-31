"use client";

import { navigationKeys } from "@chimii/core/registry";
import { workspaceEntry, appVisible } from "@chimii/core/paths/apps";
import React, { useRef } from "react";
import { cn } from "@chimii/ui/lib/utils";
import { useScrollFade } from "@chimii/ui/hooks/use-scroll-fade";
import { AppLink, useNavigation } from "../navigation";
import { HelpLauncher } from "./help-launcher";

import { ChevronDown, Baby, LogOut, Plus, Check } from "lucide-react";
import { WorkspaceAvatar } from "../workspace/workspace-avatar";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@chimii/ui/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@chimii/ui/components/ui/dropdown-menu";
import { useAuthStore } from "@chimii/core/auth";
import { useCurrentWorkspace, useWorkspacePaths } from "@chimii/core/paths";
import {
  workspaceListOptions,
  myInvitationListOptions,
  workspaceKeys,
} from "@chimii/core/workspace/queries";
import { resolvePublicFileUrl } from "@chimii/core/workspace/avatar-url";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "@chimii/core/api";
import { useModalStore } from "@chimii/core/modals";
import { useConfigStore } from "@chimii/core/config";

import { useLogout } from "../auth";

import { routeIconForPath } from "./route-icon-components";
import { useT } from "../i18n";
import { childModeOptions } from "@chimii/core/child-mode";
import { ParentUnlockButton } from "../common/child-mode-controls";
function isNavActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + "/");
}
const EMPTY_WORKSPACES: Awaited<ReturnType<typeof api.listWorkspaces>> = [];
const EMPTY_INVITATIONS: Awaited<ReturnType<typeof api.listMyInvitations>> = [];
interface AppSidebarProps {
  /** Rendered above SidebarHeader (e.g. desktop traffic light spacer) */
  topSlot?: React.ReactNode;
  /** Extra className for SidebarHeader */
  headerClassName?: string;
  /** Extra style for SidebarHeader */
  headerStyle?: React.CSSProperties;
}

export function AppSidebar({
  topSlot,
  headerClassName,
  headerStyle,
}: AppSidebarProps = {}) {
  const { t } = useT("layout");
  const { pathname, push } = useNavigation();
  const user = useAuthStore((s) => s.user);
  const logout = useLogout();
  const workspace = useCurrentWorkspace();
  const p = useWorkspacePaths();
  const applications = useT("hanzi");
  const { data: childMode } = useQuery(childModeOptions());
  const isChildMode = childMode?.mode === "child";
  const parentModeReady = childMode?.mode === "parent";
  const { data: workspaces = EMPTY_WORKSPACES } = useQuery(
    workspaceListOptions(),
  );
  const { data: myInvitations = EMPTY_INVITATIONS } = useQuery({
    ...myInvitationListOptions(),
    enabled: parentModeReady,
  });
  const workspaceCreationDisabled = useConfigStore(
    (s) => s.workspaceCreationDisabled,
  );

  const primaryItems = navigationKeys
    .filter((key) => appVisible(workspace, key))
    .map((key) => ({ key, labelKey: key }));
  const configureNav = [{ key: "settings", labelKey: "settings" }] as const;
  const sidebarScrollRef = useRef<HTMLDivElement>(null);
  const sidebarFadeStyle = useScrollFade(sidebarScrollRef, 24);
  const queryClient = useQueryClient();
  const acceptInvitationMut = useMutation({
    mutationFn: (id: string) => api.acceptInvitation(id),
    // After accepting an invitation, navigate INTO the newly-joined workspace.
    // Otherwise the user stays on their current workspace and just sees the
    // new one appear in the dropdown — silent and confusing (this is MUL-820).
    onSuccess: async (_, invitationId) => {
      const invitation = myInvitations.find((i) => i.id === invitationId);
      queryClient.invalidateQueries({
        queryKey: workspaceKeys.myInvitations(),
      });
      // staleTime: 0 forces a real network fetch — we need the joined workspace
      // in the list before we can resolve its slug for navigation.
      const list = await queryClient.fetchQuery({
        ...workspaceListOptions(),
        staleTime: 0,
      });
      const joined = invitation
        ? list.find((w) => w.id === invitation.workspace_id)
        : null;
      if (joined) {
        push(workspaceEntry(joined));
      }
    },
  });
  const declineInvitationMut = useMutation({
    mutationFn: (id: string) => api.declineInvitation(id),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: workspaceKeys.myInvitations(),
      });
    },
  });

  return (
    <Sidebar variant="inset">
      {topSlot}
      {isChildMode && (
        <SidebarHeader className="border-b border-sidebar-border py-4">
          <div className="flex items-center gap-3 px-2">
            <span className="flex size-10 items-center justify-center rounded-2xl border-2 border-foreground bg-[#ffd85a] text-foreground shadow-[2px_3px_0_#1d241f]">
              <Baby className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">
                {childMode.profile?.display_name ??
                  t(($) => $.sidebar.child_profile_fallback)}
              </p>
              <p className="text-xs text-muted-foreground">
                {t(($) => $.sidebar.child_space)}
              </p>
            </div>
          </div>
        </SidebarHeader>
      )}
      {/* Workspace Switcher */}
      <SidebarHeader
        className={cn("py-3", !parentModeReady && "hidden", headerClassName)}
        style={headerStyle}
      >
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton>
                    <span className="relative">
                      <WorkspaceAvatar
                        name={workspace?.name ?? "M"}
                        avatarUrl={workspace?.avatar_url}
                        size="sm"
                      />
                      {myInvitations.length > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-brand ring-1 ring-sidebar" />
                      )}
                    </span>
                    <span className="flex-1 truncate font-medium">
                      {workspace?.name ?? "Chimii"}
                    </span>
                    <ChevronDown className="size-3 text-muted-foreground" />
                  </SidebarMenuButton>
                }
              />
              <DropdownMenuContent
                className="w-auto min-w-56"
                align="start"
                side="bottom"
                sideOffset={4}
              >
                <div className="flex items-center gap-2.5 px-2 py-1.5">
                  <WorkspaceAvatar
                    name={user?.name ?? ""}
                    avatarUrl={resolvePublicFileUrl(user?.avatar_url)}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium leading-tight">
                      {user?.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground leading-tight">
                      {user?.masked_phone || user?.email}
                    </p>
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-xs text-muted-foreground">
                    {t(($) => $.sidebar.workspaces_label)}
                  </DropdownMenuLabel>
                  {workspaces.map((ws) => (
                    <DropdownMenuItem
                      key={ws.id}
                      render={<AppLink href={workspaceEntry(ws)} />}
                    >
                      <WorkspaceAvatar
                        name={ws.name}
                        avatarUrl={ws.avatar_url}
                        size="sm"
                      />
                      <span className="flex-1 truncate">{ws.name}</span>
                      {ws.id === workspace?.id && (
                        <Check className="h-3.5 w-3.5 text-primary" />
                      )}
                    </DropdownMenuItem>
                  ))}
                  {!workspaceCreationDisabled && (
                    <DropdownMenuItem
                      onClick={() =>
                        useModalStore.getState().open("create-workspace")
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {t(($) => $.sidebar.create_workspace)}
                    </DropdownMenuItem>
                  )}
                </DropdownMenuGroup>
                {myInvitations.length > 0 && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="text-xs text-muted-foreground">
                        {t(($) => $.sidebar.pending_invitations_label)}
                      </DropdownMenuLabel>
                      {myInvitations.map((inv) => (
                        <div
                          key={inv.id}
                          className="flex items-center gap-2 px-2 py-1.5"
                        >
                          <WorkspaceAvatar
                            name={inv.workspace_name ?? "W"}
                            size="sm"
                          />
                          <span className="flex-1 truncate text-sm">
                            {inv.workspace_name ??
                              t(($) => $.sidebar.invitation_workspace_fallback)}
                          </span>
                          <button
                            type="button"
                            className="text-xs px-2 py-0.5 rounded bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                            disabled={acceptInvitationMut.isPending}
                            onClick={(e) => {
                              e.stopPropagation();
                              acceptInvitationMut.mutate(inv.id);
                            }}
                          >
                            {t(($) => $.sidebar.invitation_join)}
                          </button>
                          <button
                            type="button"
                            className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground hover:bg-muted/80 disabled:opacity-50"
                            disabled={declineInvitationMut.isPending}
                            onClick={(e) => {
                              e.stopPropagation();
                              declineInvitationMut.mutate(inv.id);
                            }}
                          >
                            {t(($) => $.sidebar.invitation_decline)}
                          </button>
                        </div>
                      ))}
                    </DropdownMenuGroup>
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem variant="destructive" onClick={logout}>
                    <LogOut className="h-3.5 w-3.5" />
                    {t(($) => $.sidebar.log_out)}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      {/* Navigation */}
      <SidebarContent ref={sidebarScrollRef} style={sidebarFadeStyle}>
        <SidebarGroup>
          <SidebarGroupLabel>
            {workspace?.app_config
              ? applications.t(($) => $.apps)
              : t(($) => $.sidebar.workspace_group)}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {primaryItems.map((item) => {
                const href = p[item.key]();
                const Icon = routeIconForPath(href);
                const isActive = isNavActive(pathname, href);
                return (
                  <SidebarMenuItem key={item.key}>
                    <SidebarMenuButton
                      isActive={isActive}
                      render={<AppLink href={href} />}
                      className="text-muted-foreground hover:not-data-active:bg-sidebar-accent/70 data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground"
                    >
                      <Icon />
                      <span>{t(($) => $.nav[item.labelKey])}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className={cn(!parentModeReady && "hidden")}>
          <SidebarGroupLabel>
            {t(($) => $.sidebar.configure_group)}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {configureNav.map((item) => {
                const href = p[item.key]();
                const Icon = routeIconForPath(href);
                const isActive = isNavActive(pathname, href);
                return (
                  <SidebarMenuItem key={item.key}>
                    <SidebarMenuButton
                      isActive={isActive}
                      render={<AppLink href={href} />}
                      className="text-muted-foreground hover:not-data-active:bg-sidebar-accent/70 data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground"
                    >
                      <Icon />
                      <span>{t(($) => $.nav[item.labelKey])}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-2">
        {isChildMode ? (
          <ParentUnlockButton />
        ) : parentModeReady ? (
          <div className="flex justify-end">
            <HelpLauncher />
          </div>
        ) : null}
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

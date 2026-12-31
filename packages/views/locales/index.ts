import type { LocaleResources, SupportedLocale } from "@chimii/core/i18n";
import enCommon from "./en/common.json";
import enAuth from "./en/auth.json";
import enSettings from "./en/settings.json";
import enEditor from "./en/editor.json";
import enOnboarding from "./en/onboarding.json";
import enInvite from "./en/invite.json";
import enWorkspace from "./en/workspace.json";
import enModals from "./en/modals.json";
import enLayout from "./en/layout.json";
import enUi from "./en/ui.json";
import enBuild from "./en/build.json";
import enHanzi from "./en/hanzi.json";
import enCircuit from "./en/circuit.json";
import zhHansCommon from "./zh-Hans/common.json";
import zhHansAuth from "./zh-Hans/auth.json";
import zhHansSettings from "./zh-Hans/settings.json";
import zhHansEditor from "./zh-Hans/editor.json";
import zhHansOnboarding from "./zh-Hans/onboarding.json";
import zhHansInvite from "./zh-Hans/invite.json";
import zhHansWorkspace from "./zh-Hans/workspace.json";
import zhHansModals from "./zh-Hans/modals.json";
import zhHansLayout from "./zh-Hans/layout.json";
import zhHansUi from "./zh-Hans/ui.json";
import zhHansBuild from "./zh-Hans/build.json";
import zhHansHanzi from "./zh-Hans/hanzi.json";
import zhHansCircuit from "./zh-Hans/circuit.json";
import koCommon from "./ko/common.json";
import koAuth from "./ko/auth.json";
import koSettings from "./ko/settings.json";
import koEditor from "./ko/editor.json";
import koOnboarding from "./ko/onboarding.json";
import koInvite from "./ko/invite.json";
import koWorkspace from "./ko/workspace.json";
import koModals from "./ko/modals.json";
import koLayout from "./ko/layout.json";
import koUi from "./ko/ui.json";
import koBuild from "./ko/build.json";
import koHanzi from "./ko/hanzi.json";
import koCircuit from "./ko/circuit.json";
import jaCommon from "./ja/common.json";
import jaAuth from "./ja/auth.json";
import jaSettings from "./ja/settings.json";
import jaEditor from "./ja/editor.json";
import jaOnboarding from "./ja/onboarding.json";
import jaInvite from "./ja/invite.json";
import jaWorkspace from "./ja/workspace.json";
import jaModals from "./ja/modals.json";
import jaLayout from "./ja/layout.json";
import jaUi from "./ja/ui.json";
import jaBuild from "./ja/build.json";
import jaHanzi from "./ja/hanzi.json";
import jaCircuit from "./ja/circuit.json";

// Single source of truth for the resource bundle. Both apps (web layout +
// desktop App.tsx) import from here so adding a locale or namespace happens
// in exactly one place.
export const RESOURCES: Record<SupportedLocale, LocaleResources> = {
  en: {
    common: enCommon,
    auth: enAuth,
    settings: enSettings,
    editor: enEditor,
    onboarding: enOnboarding,
    invite: enInvite,
    workspace: enWorkspace,
    modals: enModals,
    layout: enLayout,
    ui: enUi,
    build: enBuild,
    hanzi: enHanzi,
    circuit: enCircuit,
  },
  "zh-Hans": {
    common: zhHansCommon,
    auth: zhHansAuth,
    settings: zhHansSettings,
    editor: zhHansEditor,
    onboarding: zhHansOnboarding,
    invite: zhHansInvite,
    workspace: zhHansWorkspace,
    modals: zhHansModals,
    layout: zhHansLayout,
    ui: zhHansUi,
    build: zhHansBuild,
    hanzi: zhHansHanzi,
    circuit: zhHansCircuit,
  },
  ko: {
    common: koCommon,
    auth: koAuth,
    settings: koSettings,
    editor: koEditor,
    onboarding: koOnboarding,
    invite: koInvite,
    workspace: koWorkspace,
    modals: koModals,
    layout: koLayout,
    ui: koUi,
    build: koBuild,
    hanzi: koHanzi,
    circuit: koCircuit,
  },
  ja: {
    common: jaCommon,
    auth: jaAuth,
    settings: jaSettings,
    editor: jaEditor,
    onboarding: jaOnboarding,
    invite: jaInvite,
    workspace: jaWorkspace,
    modals: jaModals,
    layout: jaLayout,
    ui: jaUi,
    build: jaBuild,
    hanzi: jaHanzi,
    circuit: jaCircuit,
  },
};

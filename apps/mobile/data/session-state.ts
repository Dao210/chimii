import { useMakerDraftStore } from "./stores/maker-draft-store";

/** These drafts/selections belong to an account, unlike appearance preferences. */
export function resetSessionState() {
  useMakerDraftStore.getState().reset();
}

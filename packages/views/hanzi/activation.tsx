import { useState, type ReactNode } from "react";
import { ApiError } from "@chimii/core/api";
import { useCreateChildProfile } from "@chimii/core/child-mode";
import { useRedeemHanzi } from "@chimii/core/hanzi";
import { ParentUnlockButton } from "../common/child-mode-controls";
import { useT } from "../i18n";
import { HanziMark, useCopy } from "./shared";

function NewLearner({ choose }: { choose: (profile: string) => void }) {
  const t = useCopy();
  const { t: child } = useT("build");
  const create = useCreateChildProfile();
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || pin.length !== 4 || create.isPending) return;
        create.mutate(
          { display_name: name.trim(), pin },
          {
            onSuccess: (p) => {
              if (p.id) choose(p.id);
            },
          },
        );
      }}
    >
      <p>{t("firstProfile")}</p>
      <label>
        {child(($) => $.child_name_placeholder)}
        <input
          required
          value={name}
          maxLength={24}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        {child(($) => $.child_pin_placeholder)}
        <input
          type="password"
          autoComplete="new-password"
          inputMode="numeric"
          maxLength={4}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
        />
      </label>
      {create.isError && (
        <span role="alert">{child(($) => $.child_create_error)}</span>
      )}
      <button
        className="hz-primary"
        disabled={create.isPending || !name.trim() || pin.length !== 4}
      >
        {t("createLearner")}
      </button>
    </form>
  );
}

function Redeem({
  ws,
  profile,
  name,
}: {
  ws: string;
  profile: string;
  name: string;
}) {
  const t = useCopy();
  const redeem = useRedeemHanzi(ws, profile);
  const [code, setCode] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (redeem.isPending || !code.trim()) return;
        if (window.confirm(t("confirmRedeem", { name })))
          redeem.mutate(code.trim());
      }}
    >
      <label>
        {t("code")}
        <input
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          disabled={redeem.isPending}
          maxLength={64}
          value={code}
          placeholder={t("pasteCode")}
          onChange={(e) => {
            if (redeem.isError) redeem.reset();
            setCode(e.target.value);
          }}
        />
      </label>
      {redeem.isError && (
        <span role="alert">
          {t(
            redeem.error instanceof ApiError && redeem.error.status === 400
              ? "invalidCode"
              : "redeemError",
          )}
        </span>
      )}
      <button
        className="hz-primary"
        disabled={!code.trim() || redeem.isPending}
      >
        {redeem.isPending ? t("saving") : t("activateFor", { name })}
      </button>
    </form>
  );
}

export function Activation({
  ws,
  profile,
  name,
  parent,
  picker,
  create,
  choose,
}: {
  ws: string;
  profile: string;
  name: string;
  parent: boolean;
  picker: ReactNode;
  create: boolean;
  choose: (profile: string) => void;
}) {
  const t = useCopy();
  return (
    <div className="hz">
      <div className="hz-activation">
        <HanziMark />
        <h1>{t("activate")}</h1>
        {parent ? (
          <>
            <p>{t("oneChild")}</p>
            {picker}
            {create ? (
              <NewLearner choose={choose} />
            ) : (
              profile && (
                <Redeem key={profile} ws={ws} profile={profile} name={name} />
              )
            )}
          </>
        ) : (
          <>
            <p>{t("askParent")}</p>
            <ParentUnlockButton />
          </>
        )}
      </div>
    </div>
  );
}

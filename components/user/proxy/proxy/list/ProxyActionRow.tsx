"use client";

import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useState } from "react";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import ProxyActionRowDataMode from "./ProxyActionRowDataMode";
import CommonChangeAnimation from "@/components/utils/animation/CommonChangeAnimation";
import ProfileProxyCreditEdit from "../action/utils/credit/ProfileProxyCreditEdit";
import ProfileProxyEndTimeEdit from "../action/utils/time/ProfileProxyEndTimeEdit";

export enum PROXY_ACTION_ROW_VIEW_MODE {
  DATA = "DATA",
  CREDIT_EDIT = "CREDIT_EDIT",
  END_TIME_EDIT = "END_TIME_EDIT",
}

export default function ProxyActionRow({
  action,
  profileProxy,
  profile,
  isSelf,
}: {
  readonly action: ApiProfileProxyAction;
  readonly profileProxy: ApiProfileProxy;
  readonly profile: ApiIdentity;
  readonly isSelf: boolean;
}) {
  const isMobile = useIsMobileLayoutViewport();
  const [editor, setEditor] = useState<{
    readonly mode: Exclude<
      PROXY_ACTION_ROW_VIEW_MODE,
      PROXY_ACTION_ROW_VIEW_MODE.DATA
    >;
    readonly inSheet: boolean;
    readonly open: boolean;
  } | null>(null);
  const closeEditor = () => {
    setEditor((current) =>
      current?.inSheet ? { ...current, open: false } : null
    );
  };
  const finishClosingEditor = () =>
    setEditor((current) => current?.open === true ? current : null);
  const setViewMode = (mode: PROXY_ACTION_ROW_VIEW_MODE) => {
    // Keep the editor and its draft mounted across a viewport resize.
    setEditor(
      mode === PROXY_ACTION_ROW_VIEW_MODE.DATA
        ? null
        : { mode, inSheet: isMobile, open: true }
    );
  };

  const editorProps = {
    profileProxy,
    profileProxyAction: action,
    setViewMode: closeEditor,
    sheet: editor?.inSheet
      ? {
          isOpen: editor.open,
          onAfterLeave: finishClosingEditor,
        }
      : undefined,
  };
  const editorContent =
    editor?.mode === PROXY_ACTION_ROW_VIEW_MODE.CREDIT_EDIT ? (
      <ProfileProxyCreditEdit {...editorProps} />
    ) : (
      <ProfileProxyEndTimeEdit {...editorProps} />
    );

  return (
    <div className="tw-overflow-hidden tw-rounded-xl tw-bg-iron-950">
      <CommonChangeAnimation key={action.id}>
        {editor && !editor.inSheet ? (
          editorContent
        ) : (
          <ProxyActionRowDataMode
            action={action}
            profileProxy={profileProxy}
            profile={profile}
            isSelf={isSelf}
            setViewMode={setViewMode}
          />
        )}
      </CommonChangeAnimation>
      {editor?.inSheet && editorContent}
    </div>
  );
}

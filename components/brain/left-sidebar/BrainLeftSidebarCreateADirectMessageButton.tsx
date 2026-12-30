"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-sidebar";

import { faPaperPlane } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import React, { useMemo } from "react";
import { useAuth } from "@/components/auth/Auth";
import Button from "@/components/utils/button/Button";
import useCreateModalState from "@/hooks/useCreateModalState";

const BrainLeftSidebarCreateADirectMessageButton: React.FC = () => {
  const { connectedProfile, activeProfileProxy } = useAuth();
  const { openDirectMessage } = useCreateModalState();

  const isConnectedIdentity = useMemo(() => {
    return !!connectedProfile?.handle && !activeProfileProxy;
  }, [connectedProfile?.handle, activeProfileProxy]);

  const locale = useBrowserLocale();
  const label = t(
    locale,
    isConnectedIdentity
      ? "quickDm.createDmLabel"
      : "waves.sidebar.directMessage"
  );

  return (
    <Button onClick={openDirectMessage} variant="primary" size="xs" fullWidth>
      <FontAwesomeIcon
        icon={faPaperPlane}
        className="tw-size-3 tw-flex-shrink-0"
      />
      {label}
    </Button>
  );
};

export default BrainLeftSidebarCreateADirectMessageButton;

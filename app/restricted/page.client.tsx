"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { apiUrl } from "@/services/api/api-endpoints";
import { useSetTitle } from "@/contexts/TitleContext";
import { getStagingAuth } from "@/services/auth/auth.utils";
import styles from "@/styles/Home.module.css";
import { useEffect, useState } from "react";
import { LoginImage } from "../access/page.client";

interface AccessNotice {
  readonly restricted: boolean;
  readonly country: string | undefined;
}

export default function RestrictedPage() {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "interface.restrictedPageTitle"));
  const [image, setImage] = useState<string | undefined>();
  const [notice, setNotice] = useState<AccessNotice>();

  useEffect(() => {
    if (!image) {
      const apiAuth = getStagingAuth();
      void fetch(apiUrl("/api/"), {
        headers: apiAuth ? { "x-6529-auth": apiAuth } : {},
      }).then((r: Response) => {
        r.json().then(
          (response: {
            image?: string | undefined;
            country?: string | undefined;
          }) => {
            if (response.image) {
              setImage(response.image);
            }
            setNotice({
              restricted: r.status === 403,
              country: response.country,
            });
          }
        );
      });
    }
  }, [image]);

  let message = "";
  if (notice?.restricted) {
    message = notice.country
      ? t(locale, "interface.restrictedCountry", { country: notice.country })
      : t(locale, "interface.restrictedAccess");
  } else if (notice) {
    message = t(locale, "interface.restrictedGoHome");
  }

  return (
    <main className={styles["login"]}>
      {image && (
        <LoginImage
          image={image}
          alt={t(locale, "interface.restrictedAccessAlt")}
        />
      )}
      <div className={styles["loginPrompt"]}>
        <input
          disabled
          type="text"
          className="tw-text-center"
          value={message}
        />
      </div>
    </main>
  );
}

"use client";

import UserPageXtdhGrantedList from "./UserPageXtdhGrantedList";

export default function UserPageXtdhGranted({
  grantor,
  isSelf,
}: {
  readonly grantor: string;
  readonly isSelf: boolean;
}) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-8">
      <UserPageXtdhGrantedList grantor={grantor} isSelf={isSelf} />
    </div>
  );
}

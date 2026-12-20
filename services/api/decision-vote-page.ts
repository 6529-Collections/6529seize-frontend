import type { ApiCompetitionVoter } from "@/generated/models/ApiCompetitionVoter";
import type { ApiCompetitionVoterPage } from "@/generated/models/ApiCompetitionVoterPage";
import type { ApiWaveLog } from "@/generated/models/ApiWaveLog";
import { commonApiFetch } from "@/services/api/common-api";
import {
  competitionEndpoint,
  type CompetitionIdentity,
} from "./competitions-api";
import { InvalidVotePage, VotePageChanged, votePageSource } from "./vote-page";

const limit = 50;
export type DecisionVoteCursor = {
  readonly position: string;
  readonly source: string;
};
export type DecisionVotePage<T> = {
  readonly data: T[];
  readonly source: string;
  readonly next: DecisionVoteCursor | null;
};

function assertDisplayTotals(voter: ApiCompetitionVoter) {
  const net = Math.abs(voter.votes);
  const absolute = voter.credit_spent;
  if (
    !Number.isSafeInteger(voter.votes) ||
    !Number.isSafeInteger(absolute) ||
    net > absolute ||
    net % 2 !== absolute % 2
  ) {
    throw new InvalidVotePage("Invalid vote totals");
  }
}

// The mirror can catch up while the chain head stays put. Both parts of
// the projection must agree before a second page can be appended.
function decisionSource(mode: string | null, stamp: string | null) {
  if (mode !== "completed") return votePageSource(mode, stamp);
  const boundary = stamp?.slice(-65);
  if (!stamp || !boundary || !/^:[a-f0-9]{64}$/.test(boundary)) {
    throw new InvalidVotePage("Missing decision vote boundary");
  }
  votePageSource(mode, stamp.slice(0, -65));
  return stamp;
}

export type DecisionVoteRequest = {
  readonly identity: CompetitionIdentity;
  readonly signal: AbortSignal;
  readonly cursor: DecisionVoteCursor | null;
};

async function readPage<T>(
  { identity, cursor, signal }: DecisionVoteRequest,
  resource: "voters" | "activity",
  params: Record<string, string>
) {
  let source = "legacy";
  const body = await commonApiFetch<T>({
    endpoint: `${competitionEndpoint(identity)}/${resource}`,
    params: { limit: String(limit), ...params },
    signal,
    cache: "no-store",
    errorMode: "structured",
    onDisplaySource(mode, stamp) {
      source = decisionSource(mode, stamp ?? null);
    },
  });
  if (cursor && source !== cursor.source) {
    throw new VotePageChanged("Decision votes changed between pages");
  }
  return { body, source };
}

export async function readDecisionVoters(
  request: DecisionVoteRequest
): Promise<DecisionVotePage<ApiCompetitionVoter>> {
  const { body, source } = await readPage<ApiCompetitionVoterPage>(
    request,
    "voters",
    request.cursor ? { cursor: request.cursor.position } : {}
  );
  if (
    !Array.isArray(body.data) ||
    body.data.length > limit ||
    (body.has_more &&
      (!body.next_cursor ||
        !body.data.length ||
        body.next_cursor === request.cursor?.position))
  ) {
    throw new InvalidVotePage("Invalid decision voters");
  }
  if (source !== "legacy" && source !== "finalized")
    body.data.forEach(assertDisplayTotals);
  return {
    data: body.data,
    source,
    next:
      body.has_more && body.next_cursor
        ? { position: body.next_cursor, source }
        : null,
  };
}

export async function readDecisionActivity(
  request: DecisionVoteRequest
): Promise<DecisionVotePage<ApiWaveLog>> {
  const offset = request.cursor?.position ?? "0";
  const { body, source } = await readPage<ApiWaveLog[]>(request, "activity", {
    offset,
  });
  if (!Array.isArray(body) || body.length > limit) {
    throw new InvalidVotePage("Invalid decision activity");
  }
  return {
    data: body,
    source,
    next:
      body.length === limit
        ? { position: String(Number(offset) + limit), source }
        : null,
  };
}

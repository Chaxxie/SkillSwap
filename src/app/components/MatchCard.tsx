import { Link } from "react-router";
import { KeyboardEvent, MouseEvent, useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { AssessmentTier } from "./AssessmentBadge";

export interface PeerMatch {
  id: string;
  name: string;
  avatarUrl: string | null;
  matchScore: number | null;
  isReciprocal?: boolean;
  hasActiveSwap?: boolean;
  offeredSkills: { id: string; name: string; tier: AssessmentTier }[];
  wantedSkills: { id: string; name: string }[];
  matchingOfferedSkills?: { id: string; name: string }[];
  matchingWantedSkills?: { id: string; name: string }[];
  matchDetails: {
    averageRating: number | null;
    ratingCount: number;
    uniqueRatingPartners?: number;
    completionRate: number | null;
    proximity: { value: number | null; reason: string };
    missing: string[];
  };
}

export function MatchCard({
  peer,
  onRequest,
}: {
  peer: PeerMatch;
  onRequest: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const isReciprocal =
    peer.isReciprocal ??
    (Boolean(peer.matchingOfferedSkills?.length) &&
      Boolean(peer.matchingWantedSkills?.length));
  const canRequestSwap = Boolean(isReciprocal && !peer.hasActiveSwap);

  const toggleExpanded = () => setExpanded((current) => !current);
  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleExpanded();
    }
  };
  const stopCardClick = (event: MouseEvent<HTMLElement>) => {
    event.stopPropagation();
  };

  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`${peer.name} ${isReciprocal ? "compatible student match" : "student profile"}`}
      aria-expanded={expanded}
      aria-controls={listId}
      onClick={toggleExpanded}
      onKeyDown={handleKeyDown}
      className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm transition hover:border-blue-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-blue-500/60"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {peer.avatarUrl ? (
            <img
              src={peer.avatarUrl}
              referrerPolicy="no-referrer"
              className="size-11 shrink-0 rounded-xl object-cover"
              alt=""
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 font-semibold text-blue-900 dark:bg-blue-950 dark:text-blue-200"
            >
              {peer.name[0] || "?"}
            </span>
          )}
          <div className="min-w-0">
            <h3 className="break-words text-base font-semibold text-slate-900 dark:text-white">
              {peer.name}
            </h3>
            <p className="mt-1 inline-flex rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
              {peer.matchScore === null
                ? "Unranked"
                : `${peer.matchScore.toFixed(1)}% Match Score`}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-slate-500 dark:text-slate-400">
          <span className="hidden text-xs font-medium sm:inline">
            {expanded ? "Hide" : "Show"}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`size-4 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
          />
        </div>
      </div>

      <div
        id={listId}
        aria-hidden={!expanded}
        className={`grid transition-all duration-200 ease-in-out ${
          expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div
            className={`mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800 ${
              expanded ? "visible" : "invisible"
            }`}
          >
            <Link
              to={`/students/${peer.id}`}
              onClick={stopCardClick}
              className="rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-600 transition hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-blue-900 dark:text-blue-300 dark:hover:bg-blue-950/50"
            >
              View Profile to See Skills
            </Link>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                if (canRequestSwap) onRequest();
              }}
              disabled={!canRequestSwap}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                canRequestSwap
                  ? "bg-blue-600 text-white shadow-xs hover:bg-blue-700"
                  : "cursor-not-allowed bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
              }`}
            >
              {peer.hasActiveSwap
                ? "Active / Pending Swap"
                : isReciprocal
                  ? "Request Swap"
                  : "No Mutual Skill Match"}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
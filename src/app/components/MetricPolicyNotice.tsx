import { Info, ChevronDown } from "lucide-react";

export function MetricPolicyNotice({ leaderboard = false, matching = false }: { leaderboard?: boolean; matching?: boolean }) {
  return <details className="group text-sm leading-relaxed text-slate-600 dark:text-slate-300">
    <summary className="flex w-fit max-w-full cursor-pointer list-none items-center gap-2 rounded-lg py-2 font-medium text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-300 [&::-webkit-details-marker]:hidden">
      <Info className="size-4 shrink-0" aria-hidden="true" />{matching ? "How matching works" : "About ratings and exchanges"}<ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden="true" />
    </summary>
    <div className="mt-2 space-y-2">
      {matching && <p>You need a skill they offer and one they want that you can teach. That makes a mutual match.</p>}
      <p>Ratings and completion are averaged across each student's exchange partners, so repeat swaps with one person don't outweigh feedback from others.</p>
      {matching && <><p>Scores use student ratings (50%), completed swaps (30%), and academic similarity (20%). They show ranking, not swap success. Skill badges don't affect scores.</p><p>No score yet? Students can still match and request swaps; unranked placement isn't a quality rating.</p></>}
      {leaderboard && <p>Leaderboards require completed exchanges with at least two different students. Matching and swaps have no such requirement.</p>}
    </div>
  </details>;
}

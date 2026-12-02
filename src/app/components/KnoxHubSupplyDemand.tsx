import { useMemo, useState } from "react";
import { GraduationCap, BookOpen } from "lucide-react";

const SKILL_CATEGORIES = [
  "technology",
  "creative",
  "music",
  "language",
  "lifestyle",
  "business",
  "academic",
  "other",
] as const;

export interface SkillTrendItem {
  key: string;
  name: string;
  category: string;
  offered: number;
  wanted: number;
  total: number;
}

interface KnoxHubSupplyDemandProps {
  skillTrends: SkillTrendItem[];
  matches: any[];
  activeSkillFilter: string | null;
  onSelectSkill: (skillName: string | null) => void;
}

function getSupplyDemandStatus(offered: number, wanted: number) {
  if (offered === 0 && wanted > 0) {
    return {
      label: "Needs Mentors",
      className:
        "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60",
    };
  }
  if (wanted > offered) {
    return {
      label: "High Demand",
      className:
        "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60",
    };
  }
  if (offered > wanted) {
    return {
      label: "Mentors Available",
      className:
        "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-800/60",
    };
  }
  return {
    label: "Balanced",
    className:
      "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700",
  };
}

export function KnoxHubSupplyDemand({
  skillTrends,
  matches,
  activeSkillFilter,
  onSelectSkill,
}: KnoxHubSupplyDemandProps) {
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<
    "active" | "demand" | "supply" | "alphabetical"
  >("active");
  const [limit, setLimit] = useState<"6" | "10" | "all">("10");

  const analytics = useMemo(() => {
    const source: SkillTrendItem[] =
      skillTrends.length > 0
        ? skillTrends
        : (() => {
            const counts: Record<string, SkillTrendItem> = {};
            matches.forEach((peer) => {
              peer.offeredSkills?.forEach((s: any) => {
                const name = s.name.trim();
                const key = s.id || name.toLowerCase();
                if (!counts[key]) {
                  counts[key] = {
                    key,
                    name,
                    category: (s.category || "other").toLowerCase(),
                    offered: 0,
                    wanted: 0,
                    total: 0,
                  };
                }
                counts[key].offered += 1;
                counts[key].total += 1;
              });
              peer.wantedSkills?.forEach((s: any) => {
                const name = s.name.trim();
                const key = s.id || name.toLowerCase();
                if (!counts[key]) {
                  counts[key] = {
                    key,
                    name,
                    category: (s.category || "other").toLowerCase(),
                    offered: 0,
                    wanted: 0,
                    total: 0,
                  };
                }
                counts[key].wanted += 1;
                counts[key].total += 1;
              });
            });
            return Object.values(counts);
          })();

    const query = search.trim().toLowerCase();

    const filtered = source
      .filter((item) => {
        if (category && item.category !== category) return false;
        if (query && !item.name.toLowerCase().includes(query)) return false;
        return item.offered > 0 || item.wanted > 0;
      })
      .sort((a, b) => {
        const byName = a.name.localeCompare(b.name);
        if (sort === "alphabetical") return byName;
        if (sort === "demand")
          return b.wanted - a.wanted || b.total - a.total || byName;
        if (sort === "supply")
          return b.offered - a.offered || b.total - a.total || byName;
        return b.total - a.total || b.wanted - a.wanted || byName;
      });

    const visible =
      limit === "all" ? filtered : filtered.slice(0, Number(limit));

    return {
      skills: visible,
      totalMatching: filtered.length,
    };
  }, [skillTrends, matches, category, search, sort, limit]);

  return (
    <section
      aria-label="Skill Supply and Demand"
      className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {activeSkillFilter && (
              <button
                type="button"
                onClick={() => onSelectSkill(null)}
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/60 hover:bg-blue-100 transition-colors cursor-pointer"
              >
                Filtered directory by: {activeSkillFilter} ×
              </button>
            )}
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-1">
            Skill Supply & Demand
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click any skill card to filter matching student profiles below.
          </p>
        </div>

        <div className="flex items-center gap-5 text-xs font-semibold shrink-0">
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-blue-600 inline-block" />
            <span className="text-slate-700 dark:text-slate-300">
              Mentors (Supply)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-emerald-500 inline-block" />
            <span className="text-slate-700 dark:text-slate-300">
              Learners (Demand)
            </span>
          </div>
        </div>
      </div>

      {/* Student-Friendly Filter & Sort Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span>Category</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/70 px-3 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-blue-600"
          >
            <option value="">All Categories</option>
            {SKILL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c[0].toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span>Search skills</span>
          <input
            type="search"
            placeholder="e.g. Excel, Japanese..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/70 px-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-2 focus:outline-blue-600"
          />
        </label>

        <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span>Sort by</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as any)}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/70 px-3 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-blue-600"
          >
            <option value="active">Most Active</option>
            <option value="demand">Highest Demand</option>
            <option value="supply">Most Mentors</option>
            <option value="alphabetical">Alphabetical (A–Z)</option>
          </select>
        </label>

        <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span>Entries shown</span>
          <select
            value={limit}
            onChange={(e) => setLimit(e.target.value as any)}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/70 px-3 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-blue-600"
          >
            <option value="6">Top 6</option>
            <option value="10">Top 10</option>
            <option value="all">
              All Active Skills ({analytics.totalMatching})
            </option>
          </select>
        </label>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <p role="status">
          Showing {analytics.skills.length} of {analytics.totalMatching} active
          skills
        </p>
        {(category || search) && (
          <button
            type="button"
            onClick={() => {
              setCategory("");
              setSearch("");
            }}
            className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Clear chart filters
          </button>
        )}
      </div>

      {analytics.skills.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          No active skills match these filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {analytics.skills.map((item) => {
            const isSelected = activeSkillFilter === item.name;
            const status = getSupplyDemandStatus(item.offered, item.wanted);

            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectSkill(isSelected ? null : item.name)}
                className={`text-left p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  isSelected
                    ? "bg-blue-50/60 dark:bg-blue-950/40 border-blue-400 dark:border-blue-500/60 ring-2 ring-blue-500/20"
                    : "bg-slate-50/70 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700 hover:-translate-y-0.5 shadow-2xs"
                }`}
              >
                {/* Header: Skill Name + Category + Status Badge */}
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                      {item.name}
                    </span>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${status.className}`}
                    >
                      {status.label}
                    </span>
                  </div>
                  <span className="inline-block rounded-md bg-slate-200/70 dark:bg-slate-700/80 px-2 py-0.5 text-[10px] font-semibold capitalize text-slate-600 dark:text-slate-300">
                    {item.category}
                  </span>
                </div>

                {/* Footer: Clean Mentor & Learner Pill Counters */}
                <div className="flex items-center gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      item.offered > 0
                        ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    <GraduationCap className="size-3.5 shrink-0" />
                    {item.offered} {item.offered === 1 ? "Mentor" : "Mentors"}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      item.wanted > 0
                        ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    <BookOpen className="size-3.5 shrink-0" />
                    {item.wanted} {item.wanted === 1 ? "Learner" : "Learners"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
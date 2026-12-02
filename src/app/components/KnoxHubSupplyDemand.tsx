import { useMemo, useState } from "react";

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
  const [limit, setLimit] = useState<"6" | "10" | "all">("6");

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

    const maxCount = Math.max(
      ...visible.map((s) => Math.max(s.offered, s.wanted)),
      1,
    );

    return {
      skills: visible,
      totalMatching: filtered.length,
      maxCount,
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
            Skill Supply & Demand Across Active Profiles
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Compare mentors teaching vs. learners seeking each skill—click any
            card to filter profiles below.
          </p>
        </div>

        <div className="flex items-center gap-5 text-xs font-bold shrink-0">
          <div className="flex items-center gap-2">
            <span className="size-3 rounded-xs bg-blue-600 inline-block" />
            <span className="text-slate-700 dark:text-slate-300">
              Teaches (Supply)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="size-3 rounded-xs bg-emerald-500 inline-block" />
            <span className="text-slate-700 dark:text-slate-300">
              Wants to Learn (Demand)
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5">
          {analytics.skills.map((item) => {
            const offeredWidth = Math.max(
              Math.round((item.offered / analytics.maxCount) * 100),
              item.offered > 0 ? 8 : 0,
            );
            const wantedWidth = Math.max(
              Math.round((item.wanted / analytics.maxCount) * 100),
              item.wanted > 0 ? 8 : 0,
            );
            const isSelected = activeSkillFilter === item.name;

            return (
              <div
                key={item.key}
                onClick={() => onSelectSkill(isSelected ? null : item.name)}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  isSelected
                    ? "bg-blue-50/50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-500/50 shadow-2xs"
                    : "bg-slate-50/70 dark:bg-slate-800/60 border-slate-200/60 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-slate-900 dark:text-white truncate">
                      {item.name}
                    </span>
                    <span className="shrink-0 rounded-full bg-slate-200/70 dark:bg-slate-700/80 px-2 py-0.5 text-[10px] font-semibold capitalize text-slate-600 dark:text-slate-300">
                      {item.category}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {item.offered} {item.offered === 1 ? "Mentor" : "Mentors"} •{" "}
                    {item.wanted} {item.wanted === 1 ? "Learner" : "Learners"}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-12 text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400 text-right shrink-0">
                      Teaches
                    </span>
                    <div className="flex-1 h-2.5 bg-slate-200/80 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all duration-700"
                        style={{ width: `${offeredWidth}%` }}
                      />
                    </div>
                    <span className="w-5 text-[11px] font-bold text-slate-700 dark:text-slate-300 text-right">
                      {item.offered}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="w-12 text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 text-right shrink-0">
                      Wants
                    </span>
                    <div className="flex-1 h-2.5 bg-slate-200/80 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all duration-700"
                        style={{ width: `${wantedWidth}%` }}
                      />
                    </div>
                    <span className="w-5 text-[11px] font-bold text-slate-700 dark:text-slate-300 text-right">
                      {item.wanted}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
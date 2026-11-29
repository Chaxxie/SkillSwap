import type { ReactNode } from "react";
import { Card, CardContent, CardHeader } from "./ui/card";

export const recoveryInput = "h-12 rounded-xl border-blue-100 bg-blue-50/30 focus:ring-blue-600 dark:border-blue-900 dark:bg-slate-950 dark:text-slate-100";
export const recoveryLabel = "ml-1 text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400";
export const recoveryAction = "h-12 w-full rounded-xl bg-blue-600 text-base font-bold text-white hover:bg-blue-700";
export const recoveryLink = "inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold text-blue-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-300";
export const recoveryHint = "text-sm leading-relaxed text-slate-600 dark:text-slate-300";
export const recoveryAlert = "rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200";
export const recoveryStatus = "rounded-xl bg-blue-50 p-3 text-sm leading-relaxed text-blue-900 dark:bg-blue-950 dark:text-blue-100";

export function RecoveryCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-blue-50 via-white to-blue-100 p-4 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
      <Card className="w-full max-w-md rounded-3xl border-blue-100 bg-white/95 shadow-lg dark:border-slate-800 dark:bg-slate-900">
        <CardHeader className="gap-2 text-center">
          <p className="text-sm font-bold text-blue-700 dark:text-blue-300">Knoxite</p>
          <h1 className="text-2xl font-bold text-blue-900 dark:text-blue-100">{title}</h1>
        </CardHeader>
        <CardContent className="space-y-4">{children}</CardContent>
      </Card>
    </main>
  );
}

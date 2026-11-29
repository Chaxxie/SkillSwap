import { useEffect, useRef } from "react";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { Button } from "./ui/button";
import { SuspensionNotice, suspensionDate } from "../lib/suspensionNotice";

export function AccountSuspensionNotice({ notice, onBack }: { notice: SuspensionNotice; onBack: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  // Limit exposure of private account details on an unattended login screen.
  useEffect(() => { const timer = window.setTimeout(onBack, 5 * 60_000); return () => clearTimeout(timer); }, [onBack]);
  return <main className="knoxite-surface flex min-h-screen items-center justify-center p-4 text-slate-900 dark:text-slate-100">
    <section aria-labelledby="suspension-heading" className="w-full max-w-[26rem] space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900 sm:p-6">
      <header className="space-y-2">
        <ShieldAlert className="mb-3 size-7 text-amber-700 dark:text-amber-300" aria-hidden="true" />
        <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">Knoxite account access</p>
        <h1 id="suspension-heading" ref={heading} tabIndex={-1} className="rounded text-2xl leading-tight font-bold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300">Your Account Has Been Suspended</h1>
      </header>
      <div className="space-y-2 text-base leading-relaxed [overflow-wrap:anywhere]">
        {notice.reason && <div>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">Reason for suspension</p>
          <h2 className="mt-0.5 text-lg leading-snug font-semibold">{notice.reason}</h2>
        </div>}
        {notice.reasonExplanation && <p className="whitespace-pre-wrap">{notice.reasonExplanation}</p>}
        <p className="whitespace-pre-wrap">{notice.explanation}</p>
      </div>
      {!notice.legacy && notice.startsAt && notice.expiresAt && <>
        <dl className="space-y-3 leading-snug [overflow-wrap:anywhere]">
          <div>
            <dt className="text-sm font-medium text-slate-600 dark:text-slate-300">Suspension started</dt>
            <dd className="mt-0.5 text-base"><time dateTime={notice.startsAt}>{suspensionDate(notice.startsAt)}</time></dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-slate-600 dark:text-slate-300">Suspension expires</dt>
            <dd className="mt-0.5 text-base font-semibold"><time dateTime={notice.expiresAt}>{suspensionDate(notice.expiresAt)}</time></dd>
          </div>
        </dl>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">This suspension will automatically expire at the time shown above. You can sign in again afterward if no other account restrictions apply. Your previous sessions will remain signed out.</p>
      </>}
      <Button variant="outline" onClick={onBack}><ArrowLeft className="size-4" aria-hidden="true" />Back to sign in</Button>
    </section>
  </main>;
}

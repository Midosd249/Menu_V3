import { useEffect } from "react";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";

// Generic error surface (audit batch 3): the raw error text can carry
// internal detail (database/connection errors), so it is logged to the
// console for debugging and never rendered to the visitor.
export function AppErrorComponent({ error }: ErrorComponentProps) {
  useEffect(() => {
    console.error("AppErrorComponent", error);
  }, [error]);

  return (
    <main
      role="alert"
      className={
        "flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center " +
        "bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50"
      }
    >
      <span className="text-red-500" aria-hidden="true">
        <TriangleAlert className="size-10" strokeWidth={2} />
      </span>
      <h1 className="text-lg font-semibold">حدث خطأ غير متوقع</h1>
      <p className="max-w-md text-sm break-words text-zinc-500 dark:text-zinc-400">
        نعتذر عن الإزعاج. حدّث الصفحة وحاول مرة أخرى، وإذا استمرت المشكلة تواصل معنا عبر واتساب.
      </p>
      <p className="max-w-md text-sm break-words text-zinc-500 dark:text-zinc-400" dir="ltr">
        Something went wrong. Reload the page and try again.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-2 min-h-11 rounded-xl bg-zinc-900 px-5 text-sm font-medium text-white hover:opacity-90 dark:bg-zinc-50 dark:text-zinc-900"
      >
        تحديث الصفحة · Reload
      </button>
    </main>
  );
}

"use client";

import { useState } from "react";
import { Clock3, History, RotateCcw, X } from "lucide-react";
import { SafeMarkdown } from "./safe-markdown";

export type DocVersion = {
  _id: string;
  title?: string;
  contentMd: string;
  note?: string;
  createdAt: string;
  savedBy?: { _id?: string; name?: string; email?: string } | null;
};

export function VersionHistoryDrawer({
  open,
  loading,
  restoring,
  versions,
  currentTitle,
  onClose,
  onRestore,
}: {
  open: boolean;
  loading: boolean;
  restoring: boolean;
  versions: DocVersion[];
  currentTitle: string;
  onClose: () => void;
  onRestore: (versionId: string) => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rawMode, setRawMode] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (!open) return null;

  const activeVersion =
    versions.find((v) => v._id === selectedId) || versions[0] || null;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-950/30"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Document version history"
        className="flex h-full w-full max-w-3xl flex-col border-l border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <History size={16} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Version history
              </h2>
              <p className="text-xs text-slate-400">
                {versions.length} saved{" "}
                {versions.length === 1 ? "snapshot" : "snapshots"} for{" "}
                {currentTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close version history"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={17} />
          </button>
        </div>

        {loading ? (
          <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-400">
            Loading saved snapshots…
          </div>
        ) : !versions.length ? (
          <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
            <Clock3 size={26} className="text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              No saved snapshots yet
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-400">
              Snapshots are captured when you edit and save changes to this
              document.
            </p>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[260px_minmax(0,1fr)]">
            <div className="overflow-y-auto border-b border-slate-100 bg-slate-50/70 p-3 md:border-b-0 md:border-r">
              <div className="space-y-1.5">
                {versions.map((version, index) => {
                  const isSelected = activeVersion?._id === version._id;
                  return (
                    <button
                      key={version._id}
                      type="button"
                      onClick={() => {
                        setSelectedId(version._id);
                        setConfirmId(null);
                      }}
                      className={`w-full rounded-lg border px-3 py-2.5 text-left transition ${
                        isSelected
                          ? "border-indigo-200 bg-white shadow-sm"
                          : "border-transparent hover:bg-white/80"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-800">
                          {new Date(version.createdAt).toLocaleString("en-IN", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {index === 0 && (
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                            Latest
                          </span>
                        )}
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-500">
                        {version.savedBy?.name || "Workspace member"}
                      </p>
                      {version.note && (
                        <p className="mt-0.5 truncate text-[10px] text-slate-400">
                          {version.note}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeVersion && (
              <div className="flex min-h-0 flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      {activeVersion.title || currentTitle}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Saved{" "}
                      {new Date(activeVersion.createdAt).toLocaleString(
                        "en-IN",
                        {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }
                      )}{" "}
                      by {activeVersion.savedBy?.name || "Workspace member"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setRawMode(false)}
                        className={`rounded-md px-2 py-1 font-medium ${
                          !rawMode
                            ? "bg-white text-slate-800 shadow-sm"
                            : "text-slate-500"
                        }`}
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => setRawMode(true)}
                        className={`rounded-md px-2 py-1 font-medium ${
                          rawMode
                            ? "bg-white text-slate-800 shadow-sm"
                            : "text-slate-500"
                        }`}
                      >
                        Markdown
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={restoring}
                      onClick={() => setConfirmId(activeVersion._id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <RotateCcw size={13} />
                      Restore
                    </button>
                  </div>
                </div>

                {confirmId === activeVersion._id && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-900">
                    <span>
                      Restore this snapshot? Your current document content will
                      be preserved as a snapshot first.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmId(null)}
                        disabled={restoring}
                        className="rounded-md border border-amber-300 bg-white px-2.5 py-1 font-medium text-amber-800 hover:bg-amber-100"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={restoring}
                        onClick={async () => {
                          await onRestore(activeVersion._id);
                          setConfirmId(null);
                        }}
                        className="rounded-md bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-700 disabled:opacity-50"
                      >
                        {restoring ? "Restoring…" : "Confirm restore"}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto px-6 py-5">
                  {rawMode ? (
                    <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-6 text-slate-700">
                      {activeVersion.contentMd || "(Empty snapshot)"}
                    </pre>
                  ) : (
                    <SafeMarkdown content={activeVersion.contentMd} />
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

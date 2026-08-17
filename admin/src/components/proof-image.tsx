import { Eye, X, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useState } from "react";
import { getApiBase, getDevToken } from "../lib/trpc";

/**
 * Payment-proof image loaded through the authorized /api/proofs/:key route
 * (cookie or dev Bearer token). The raw storage credentials never leave the
 * server. Renders a thumbnail + click-to-open lightbox with zoom.
 */
export function ProofImage({ proofKey, label = "View proof" }: { proofKey: string; label?: string }) {
  const [state, setState] = useState<
    { status: "loading" } | { status: "error"; message: string } | { status: "ready"; url: string }
  >({ status: "loading" });
  const [open, setOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  const load = () => {
    setState({ status: "loading" });
    const token = getDevToken();
    fetch(`${getApiBase()}/api/proofs/${encodeURIComponent(proofKey)}`, {
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(res.status === 403 ? "Not allowed to view this proof" : "Failed to load proof");
        }
        return res.blob();
      })
      .then((blob) => setState({ status: "ready", url: URL.createObjectURL(blob) }))
      .catch((err: unknown) =>
        setState({ status: "error", message: err instanceof Error ? err.message : "Failed to load proof" }),
      );
  };

  useEffect(() => {
    load();
    return () => {
      if (state.status === "ready") URL.revokeObjectURL(state.url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proofKey]);

  if (state.status === "error") {
    return (
      <div>
        <span className="text-xs text-slate-400">{state.message}</span>
        <button onClick={load} className="ml-2 text-xs font-semibold text-indigo-600 hover:underline">
          Retry
        </button>
      </div>
    );
  }

  if (state.status === "loading") {
    return <span className="text-xs text-slate-400">Loading…</span>;
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-300 transition-colors hover:bg-slate-200"
      >
        <Eye className="h-3.5 w-3.5" />
        {label}
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-900/85 p-6"
          onClick={() => setOpen(false)}
        >
          <div className="mb-3 flex w-full max-w-5xl items-center justify-between gap-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex gap-2">
              <button
                onClick={() => setZoomed((z) => !z)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
              >
                {zoomed ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
                {zoomed ? "Zoom out" : "Zoom in"}
              </button>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
            >
              <X className="h-4 w-4" />
              Close
            </button>
          </div>
          <div className="max-h-[80vh] overflow-auto rounded-lg bg-white p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <img
              src={state.url}
              alt="Payment proof screenshot"
              className={zoomed ? "max-w-none" : "max-h-[74vh] max-w-full"}
              style={zoomed ? { transform: "scale(1.6)", transformOrigin: "top left" } : undefined}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}
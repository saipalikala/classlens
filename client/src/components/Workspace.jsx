import ThreadCard from "./ThreadCard.jsx";

/** Reading area with side threads: beside it on a laptop, below it on a phone. */
export default function Workspace({ children, threads, onHover = () => {}, hint, note }) {
  const list = threads.threads;
  return (
    <main className="flex h-[calc(100dvh-56px)] flex-col gap-4 p-3 sm:p-5 lg:flex-row lg:gap-5">
      <div className="min-h-0 min-w-0 flex-1">{children}</div>
      <aside className={`flex min-h-0 shrink-0 flex-col lg:h-auto lg:w-[400px] ${list.length ? "h-[45%]" : ""}`}>
        <h2 className="flex items-baseline gap-2 px-1 pb-3 text-[13px] font-medium text-stone-500">
          Side threads <span className="text-stone-400">{list.length}</span>
        </h2>
        {note && <p className="px-1 pb-3 text-[12.5px] text-stone-500">{note}</p>}
        {list.length === 0 ? (
          <div className="hidden flex-col items-center px-6 pt-16 text-center lg:flex">
            <p className="text-[15px] text-ink">
              <span className="marker">Highlight</span> {hint}
            </p>
            <p className="mt-2 text-[13.5px] leading-relaxed text-stone-500">
              Each question opens its own thread here, so you never lose your place.
            </p>
          </div>
        ) : (
          <div className="flex-1 space-y-3 overflow-y-auto pb-4 pr-1">
            {list.map((t) => (
              <ThreadCard key={t.id} thread={t} onAsk={threads.ask} onDeeper={threads.goDeeper} onClose={threads.close} onHover={onHover} />
            ))}
          </div>
        )}
      </aside>
    </main>
  );
}

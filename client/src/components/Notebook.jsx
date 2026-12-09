/** One line of a notebook label. Filled in by hand, or still empty with a field to write in. */
export function LabelLine({ label, children }) {
  return (
    <div className="flex items-baseline gap-2 border-b border-stone-300 pb-0.5">
      <span className="w-[52px] shrink-0 text-[12px] text-soft">{label}</span>
      <span className="min-w-0 flex-1 break-words font-hand text-[17px] leading-6">{children}</span>
    </div>
  );
}

/** For writing on a label. */
export const LabelInput = (props) => (
  <input
    {...props}
    className={`w-full bg-transparent font-hand text-[17px] leading-6 outline-none placeholder:text-stone-400 ${props.className ?? ""}`}
  />
);

/** A class, as the notebook students already know: cloth spine, label on the cover, ribbon where they stopped. */
export default function Notebook({ href, blank, ribbon, children }) {
  const cover = (
    <div
      className={`relative aspect-[3/4] max-sm:aspect-[8/5] rounded-l-[5px] rounded-r-2xl ${
        blank ? "border-2 border-dashed border-stone-300 bg-white" : "bg-cover shadow-[0_10px_24px_-12px_rgb(0_0_0/0.35)]"
      }`}
    >
      {!blank && <span className="absolute inset-y-0 left-0 w-5 rounded-l-[5px] bg-ink" />}
      <div
        className={`absolute inset-x-0 top-[17%] max-sm:top-5 space-y-2 rounded-md bg-white p-3.5 ${blank ? "mx-4" : "ml-9 mr-4"}`}
      >
        {children}
      </div>
    </div>
  );

  return (
    <div className="w-full sm:w-[236px]">
      {href ? (
        <a href={href} className="block rounded-2xl transition-transform duration-200 hover:-translate-y-1">
          {cover}
        </a>
      ) : (
        cover
      )}
      {ribbon && (
        <a href={ribbon.href} className="group relative mt-0 flex items-start gap-3 pl-9 pr-2">
          <span
            aria-hidden="true"
            className="h-9 w-4 shrink-0 bg-brand transition-[height] group-hover:h-11"
            style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)" }}
          />
          <span className="min-w-0 pt-2.5 text-[14px] leading-snug">
            <span className="text-soft">Continue </span>
            <span className="group-hover:underline group-hover:underline-offset-4">{ribbon.title}</span>
          </span>
        </a>
      )}
    </div>
  );
}

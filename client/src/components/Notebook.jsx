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

/**
 * An open notebook, seen from above at a slight tilt: two ruled pages meeting at the binding, with the
 * student's handwriting on the right page. Decorative only (e.g. the sign-in hero). `children` is the
 * handwritten content for the right page.
 */
export function OpenNotebook({ children }) {
  // Faint horizontal rules; the handwriting uses the same 28px rhythm so it sits on the lines.
  const ruled = {
    backgroundImage: "repeating-linear-gradient(to bottom, transparent 0 27px, rgb(28 28 27 / 0.08) 27px 28px)",
    backgroundPositionY: "15px",
  };
  const page = "relative flex-1 bg-[#faf9f4]";
  return (
    <div className="w-full [perspective:1700px] sm:w-[420px]">
      <div className="relative [transform:rotateX(9deg)]">
        {/* The block of pages under the open spread, peeking out as thickness. */}
        <span aria-hidden="true" className="absolute inset-x-1 -bottom-[7px] top-[7px] rounded-[12px] bg-stone-300" />
        <span aria-hidden="true" className="absolute inset-x-0.5 -bottom-[3px] top-[3px] rounded-[12px] bg-stone-200" />

        <div className="relative flex aspect-[16/10] overflow-hidden rounded-[12px] shadow-[0_28px_52px_-24px_rgb(0_0_0/0.55)]">
          {/* Left page: a fresh ruled page with the amber margin line. */}
          <div className={`${page} rounded-l-[12px]`} style={ruled}>
            <span aria-hidden="true" className="absolute inset-y-0 left-7 w-px bg-brand/70" />
            {/* pages curving into the binding */}
            <span aria-hidden="true" className="absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-black/15 to-transparent" />
          </div>

          {/* The binding crease down the middle. */}
          <span aria-hidden="true" className="w-px bg-black/25" />

          {/* Right page: the amber margin, plus the handwriting. */}
          <div className={`${page} rounded-r-[12px]`} style={ruled}>
            <span aria-hidden="true" className="absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-black/15 to-transparent" />
            <span aria-hidden="true" className="absolute inset-y-0 left-7 w-px bg-brand/70" />
            <div className="relative overflow-hidden pl-10 pr-5 pt-[15px] font-hand text-[16px] leading-[28px] text-ink">
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * A class, as the notebook students already know: a thick bound book with a cloth spine, the cut edges of
 * its pages showing along the fore-edge, a label on the cover, and a ribbon where they stopped.
 * The face stays flat-on so the label (and the forms some notebooks hold) stay readable; only a notebook
 * you can open (one with `href`) tilts and lifts in 3D when you hover it.
 */
export default function Notebook({ href, blank, ribbon, angled, children }) {
  const cover = (
    <div className="relative aspect-[3/4] max-sm:aspect-[8/5]">
      {/* The block of pages the cover sits on. Three offset layers peek out at the bottom-right so the
          book reads as a real, thick object rather than a flat card. */}
      {!blank && (
        <>
          <span aria-hidden="true" className="absolute inset-0 translate-x-[7px] translate-y-[6px] rounded-l-[5px] rounded-r-2xl bg-stone-300" />
          <span aria-hidden="true" className="absolute inset-0 translate-x-[4px] translate-y-[4px] rounded-l-[5px] rounded-r-2xl bg-stone-100" />
          {/* Fore-edge: fine horizontal lines along the right side, like the cut edges of stacked pages. */}
          <span
            aria-hidden="true"
            className="absolute inset-y-[6px] right-[2px] w-[6px] translate-x-[5px] rounded-r-[3px] bg-white"
            style={{ backgroundImage: "repeating-linear-gradient(to bottom, transparent 0 2px, rgb(0 0 0 / 0.07) 2px 3px)" }}
          />
        </>
      )}
      {/* The cover itself. */}
      <div
        className={`relative h-full overflow-hidden rounded-l-[5px] rounded-r-2xl ${
          blank
            ? "border-2 border-dashed border-stone-300 bg-white"
            : "bg-cover shadow-[0_14px_28px_-14px_rgb(0_0_0/0.45)]"
        }`}
      >
        {!blank && (
          <>
            {/* Binding: the cover darkened down the fold — no metal. */}
            <span
              className="absolute inset-y-0 left-0 w-4"
              style={{ background: "linear-gradient(90deg, rgba(0,0,0,0.42), rgba(0,0,0,0.12) 55%, transparent)" }}
            />
            <span className="absolute inset-y-0 left-4 w-px bg-white/10" />
            <span className="absolute inset-y-0 left-[18px] w-3 bg-gradient-to-r from-black/12 to-transparent" />
          </>
        )}
        <div
          className={`absolute inset-x-0 top-[17%] max-sm:top-5 space-y-2 rounded-md bg-white p-3.5 text-ink shadow-sm ${
            blank ? "mx-4" : "ml-9 mr-4"
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full [perspective:1400px] sm:w-[236px]">
      {href ? (
        // A cover you can open: sits at a gentle angle, and turns further and lifts when you hover it.
        <a
          href={href}
          className="block origin-bottom transition-transform duration-300 ease-out [transform:rotateY(-7deg)_rotateX(3deg)] hover:-translate-y-1.5 hover:[transform:rotateX(7deg)_rotateY(-13deg)]"
        >
          {cover}
        </a>
      ) : angled ? (
        // A decorative notebook (e.g. the sign-in hero): held at an angle, like a real book in your hand.
        <div className="origin-center [transform:rotateY(-15deg)_rotateX(6deg)]">{cover}</div>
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
          <span className="min-w-0 pt-2.5 text-[14px] leading-snug text-sky">
            <span className="text-sky-soft">Continue </span>
            <span className="group-hover:underline group-hover:underline-offset-4">{ribbon.title}</span>
          </span>
        </a>
      )}
    </div>
  );
}

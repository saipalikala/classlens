import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

/** Draws a page only when it is close to the screen, so long PDFs stay fast. */
function LazyPage({ number, width, ratio }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [scanned, setScanned] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setVisible(true);
        observer.disconnect();
      },
      { rootMargin: "800px" },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="mb-4">
      {scanned && (
        <p className="mb-2 text-[12.5px] text-stone-600">Page {number} is a picture, so its text can't be highlighted.</p>
      )}
      <div
        data-block
        data-place={`Page ${number}`}
        className="overflow-hidden rounded-lg border border-stone-200 bg-white"
        style={loaded ? undefined : { height: width * ratio }} // reserves the space, so the text below doesn't jump
      >
        {visible && (
          <Page
            pageNumber={number}
            width={width}
            renderAnnotationLayer={false}
            loading=""
            onLoadSuccess={() => setLoaded(true)}
            onGetTextSuccess={({ items }) => setScanned(!items.some((i) => i.str?.trim()))}
          />
        )}
      </div>
    </div>
  );
}

/** Shows the teacher's PDF as it looks on paper, with selectable text. */
export default function PdfViewer({ url }) {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  const [pdf, setPdf] = useState({ pages: 0, ratio: 1.4 });

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const available = Math.floor(entry.contentRect.width);
      if (available > 0) setWidth(Math.min(available - 2, 860)); // 0 = hidden behind the study guide
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  async function onLoad(file) {
    const { width: w, height: h } = (await file.getPage(1)).getViewport({ scale: 1 });
    setPdf({ pages: file.numPages, ratio: h / w });
  }

  const message = (text) => <p className="py-16 text-center text-[14px] text-stone-600">{text}</p>;

  return (
    <div ref={ref} className="mx-auto max-w-[862px]">
      <Document
        file={url}
        // By default every loading page hides the whole reader for a moment, which resets the scroll position.
        suspense={false}
        onLoadSuccess={onLoad}
        loading={message("Opening the PDF…")}
        error={message("This PDF couldn't be opened.")}
      >
        {width > 0 && Array.from({ length: pdf.pages }, (_, i) => <LazyPage key={i} number={i + 1} width={width} ratio={pdf.ratio} />)}
      </Document>
    </div>
  );
}

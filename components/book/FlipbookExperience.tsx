"use client";

import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  List,
  LoaderCircle,
  Moon,
  Music2,
  Share2,
  Sun,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type TouchEvent,
} from "react";
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  PDFPageProxy,
  OnProgressParameters,
  RenderTask,
} from "pdfjs-dist";

type Chapter = {
  title: string;
  page: number;
  level: number;
};

const PDF_URL = "/lecture-book.pdf";
const DOWNLOAD_NAME = "Intentional-Intelligence-65th-Inaugural-Lecture.pdf";
const VIDEO_URL = "/lecture-highlights.mp4";
const VIDEO_DOWNLOAD_NAME = "Intentional-Intelligence-Flipbook-Highlights.mp4";

export function FlipbookExperience() {
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [turnDirection, setTurnDirection] = useState<"forward" | "backward" | null>(null);
  const [mobile, setMobile] = useState(false);
  const [contentsOpen, setContentsOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [loadingMessage, setLoadingMessage] = useState("Loading the lecture book…");
  const [loadError, setLoadError] = useState("");
  const [readerMessage, setReaderMessage] = useState("");
  const [layoutVersion, setLayoutVersion] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const leftCanvasRef = useRef<HTMLCanvasElement>(null);
  const rightCanvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const touchStartRef = useRef<number | null>(null);

  const pageCount = pdfDocument?.numPages ?? 0;
  const leftPage = mobile || page === 1 ? 0 : page;
  const rightPage = mobile || page === 1 ? page : Math.min(page + 1, pageCount);
  const displayEnd = mobile || page === 1 ? page : rightPage;
  const currentChapter = [...chapters].reverse().find((chapter) => page >= chapter.page);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("nx-book-theme");
    if (savedTheme === "dark") setTheme("dark");

    const mediaQuery = window.matchMedia("(max-width: 640px)");
    const updateMobile = () => {
      setMobile(mediaQuery.matches);
      if (!mediaQuery.matches) {
        setPage((currentPage) =>
          currentPage > 1 && currentPage % 2 !== 0 ? currentPage - 1 : currentPage,
        );
      }
    };
    updateMobile();
    mediaQuery.addEventListener("change", updateMobile);
    return () => mediaQuery.removeEventListener("change", updateMobile);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("book-dark", theme === "dark");
    window.localStorage.setItem("nx-book-theme", theme);
    return () => document.body.classList.remove("book-dark");
  }, [theme]);

  useEffect(() => setPageInput(String(page)), [page]);

  useEffect(() => {
    let active = true;
    let loadingTask: PDFDocumentLoadingTask | null = null;

    async function loadBook() {
      try {
        setLoadingMessage("Connecting to the digital edition…");
        const pdfjs = await import("pdfjs-dist");
        if (!active) return;
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        loadingTask = pdfjs.getDocument({ url: PDF_URL, rangeChunkSize: 65536 });
        loadingTask.onProgress = ({ loaded, total }: OnProgressParameters) => {
          if (!active || !total) return;
          const percentage = Math.round((loaded / total) * 100);
          setProgress(percentage);
          setLoadingMessage(`Loading the lecture book · ${percentage}%`);
        };
        const loadedDocument = await loadingTask.promise;
        if (!active) return;
        setPdfDocument(loadedDocument);
        let outline: Awaited<ReturnType<PDFDocumentProxy["getOutline"]>> = [];
        try {
          outline = await loadedDocument.getOutline();
        } catch (error) {
          if (active) {
            setReaderMessage(
              error instanceof Error ? `Contents unavailable: ${error.message}` : "The contents could not be loaded.",
            );
          }
        }
        if (!active) return;
        const resolvedChapters: Chapter[] = [];

        async function addOutline(items: NonNullable<typeof outline>, level = 0) {
          for (const item of items) {
            let destination = item.dest;
            if (typeof destination === "string") {
              destination = await loadedDocument.getDestination(destination);
            }
            if (Array.isArray(destination) && destination[0] != null) {
              const pageIndex =
                typeof destination[0] === "number"
                  ? destination[0]
                  : await loadedDocument.getPageIndex(destination[0]);
              resolvedChapters.push({ title: item.title, page: pageIndex + 1, level });
            }
            if (item.items.length > 0) await addOutline(item.items, level + 1);
          }
        }

        await addOutline(outline ?? []);
        if (active) setChapters(resolvedChapters.sort((a, b) => a.page - b.page));
      } catch (error) {
        if (!active) return;
        setLoadError(error instanceof Error ? error.message : "The PDF could not be opened.");
      }
    }

    void loadBook();
    return () => {
      active = false;
      if (loadingTask) void loadingTask.destroy();
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() => setLayoutVersion((version) => version + 1));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const activeDocument = pdfDocument;
    if (!activeDocument) return;
    let active = true;
    const renderTasks: RenderTask[] = [];

    async function renderPage(
      sourceDocument: PDFDocumentProxy,
      canvas: HTMLCanvasElement | null,
      pageNumber: number,
      isHidden: boolean,
    ) {
      if (!canvas) return;
      canvas.parentElement?.toggleAttribute("hidden", isHidden);
      if (isHidden) return;

      const pdfPage: PDFPageProxy = await sourceDocument.getPage(pageNumber);
      if (!active) return;
      const sheet = canvas.parentElement;
      if (!sheet) return;
      const bounds = sheet.getBoundingClientRect();
      const baseViewport = pdfPage.getViewport({ scale: 1 });
      const scale = Math.min(
        Math.max(100, bounds.width - 16) / baseViewport.width,
        Math.max(180, bounds.height - 16) / baseViewport.height,
        2.2,
      );
      const viewport = pdfPage.getViewport({ scale });
      const outputScale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("Your browser could not prepare the book page.");

      const task = pdfPage.render({
        canvasContext: context,
        viewport,
        transform: outputScale === 1 ? undefined : [outputScale, 0, 0, outputScale, 0, 0],
        background: "#ffffff",
      });
      renderTasks.push(task);
      await task.promise;
    }

    void Promise.all([
      renderPage(activeDocument, leftCanvasRef.current, leftPage, leftPage === 0),
      renderPage(activeDocument, rightCanvasRef.current, rightPage, rightPage === 0),
    ])
      .then(() => {
        if (active) setReaderMessage("");
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof Error && error.name === "RenderingCancelledException") return;
        setReaderMessage(error instanceof Error ? error.message : "This page could not be rendered.");
      });

    return () => {
      active = false;
      for (const task of renderTasks) task.cancel();
    };
  }, [pdfDocument, layoutVersion, leftPage, rightPage]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (event.key === "ArrowRight") navigate("next");
      if (event.key === "ArrowLeft") navigate("previous");
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  useEffect(
    () => () => {
      const context = audioContextRef.current;
      if (context && context.state !== "closed") void context.close();
    },
    [],
  );

  function navigate(direction: "next" | "previous" | "jump", destination?: number) {
    if (!pageCount) return;
    let nextPage =
      direction === "jump"
        ? destination ?? page
        : direction === "next"
          ? page === 1
            ? 2
            : page + (mobile ? 1 : 2)
          : mobile || page <= 2
            ? Math.max(1, page - 1)
            : page - 2;
    nextPage = Math.max(1, Math.min(Math.trunc(nextPage), pageCount));
    if (!mobile && nextPage > 1 && nextPage % 2 !== 0) nextPage -= 1;
    setTurnDirection(nextPage < page ? "backward" : "forward");
    setPage(nextPage);
  }

  function commitPageInput() {
    const destination = Number(pageInput);
    if (Number.isFinite(destination) && destination > 0) navigate("jump", destination);
    else setPageInput(String(page));
  }

  const announce = useCallback((message: string) => {
    setReaderMessage(message);
    window.setTimeout(() => {
      setReaderMessage((current) => (current === message ? "" : current));
    }, 3500);
  }, []);

  async function shareBook() {
    const shareData = {
      title: "Intentional Intelligence",
      text: "Read the 65th Inaugural Lecture of Nasarawa State University, Keffi.",
      url: window.location.href,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareData.url);
        announce("Book link copied.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      announce("Could not share the book link.");
    }
  }

  async function toggleMusic() {
    try {
      let context = audioContextRef.current;
      if (!context) {
        context = new AudioContext();
        const master = context.createGain();
        master.gain.value = 0.035;
        master.connect(context.destination);
        for (const frequency of [110, 164.81, 220, 329.63]) {
          const oscillator = context.createOscillator();
          const voice = context.createGain();
          oscillator.type = "sine";
          oscillator.frequency.value = frequency;
          voice.gain.value = 0.2;
          oscillator.connect(voice);
          voice.connect(master);
          oscillator.start();
        }
        audioContextRef.current = context;
      }

      if (context.state === "running") {
        await context.suspend();
        setMusicPlaying(false);
      } else {
        await context.resume();
        setMusicPlaying(true);
      }
    } catch {
      announce("Ambient audio could not start in this browser.");
    }
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    touchStartRef.current = event.changedTouches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    const end = event.changedTouches[0]?.clientX;
    if (start === null || end === undefined) return;
    const delta = end - start;
    if (Math.abs(delta) > 48) navigate(delta < 0 ? "next" : "previous");
    touchStartRef.current = null;
  }

  return (
    <div className="book-page">
      <div className="book-shell container-x">
        <div className="book-breadcrumb">
          <a href="/">NURA-X STUDIO</a>
          <span aria-hidden="true">/</span>
          <span>65th Inaugural Lecture</span>
          <span aria-hidden="true">/</span>
          <span>Read the book</span>
        </div>

        <section className="book-intro" aria-labelledby="book-title">
          <div className="book-title-block">
            <p className="book-eyebrow"><span />65th Inaugural Lecture · Nasarawa State University, Keffi</p>
            <h1 id="book-title">Intentional <em>Intelligence</em></h1>
            <p className="book-subtitle">From Digital Trust to Human Flourishing</p>
            <div className="book-byline">
              <span>Professor Rashidah Funke Olanrewaju</span>
              <span aria-hidden="true">·</span>
              <span>A digital reading experience by NURA-X STUDIO</span>
            </div>
          </div>
          <div className="book-actions" aria-label="Book actions">
            <button type="button" className="book-action" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-pressed={theme === "dark"}>
              {theme === "dark" ? <Sun /> : <Moon />}
              {theme === "dark" ? "Light mode" : "Dark mode"}
            </button>
            <button type="button" className="book-action" onClick={() => void toggleMusic()} aria-pressed={musicPlaying}>
              <Music2 />
              {musicPlaying ? "Pause ambience" : "Play ambience"}
            </button>
            <button type="button" className="book-action" onClick={() => void shareBook()}>
              <Share2 /> Share book
            </button>
            <a className="book-action book-action-primary" href={PDF_URL} download={DOWNLOAD_NAME}>
              <Download /> Download PDF
            </a>
          </div>
        </section>

        <section className="book-highlights" aria-labelledby="highlights-title">
          <div className="highlights-copy">
            <p className="book-eyebrow"><span />A preview of the digital edition</p>
            <h2 id="highlights-title">A few moments <em>inside the book.</em></h2>
            <p>Take a short look through the visual story behind this inaugural lecture.</p>
            <a className="highlights-download" href={VIDEO_URL} download={VIDEO_DOWNLOAD_NAME}>
              Download the highlights video <Download aria-hidden="true" />
            </a>
          </div>
          <div className="highlights-frame">
            <video
              controls
              playsInline
              preload="metadata"
              poster="/brand/portrait-1200.jpg"
              aria-label="Highlights from the Intentional Intelligence flipbook"
            >
              <source src={VIDEO_URL} type="video/mp4" />
              Your browser does not support MP4 video.
            </video>
          </div>
        </section>

        <section className="book-reader" aria-label="Digital flipbook reader">
          <div className="reader-toolbar">
            <button
              type="button"
              className="reader-tool"
              onClick={() => setContentsOpen((open) => !open)}
              aria-expanded={contentsOpen}
              aria-controls="book-contents"
            >
              <List aria-hidden="true" /> Contents
            </button>
            <div className="reader-controls">
              <button
                type="button"
                className="reader-icon"
                onClick={() => navigate("previous")}
                aria-label="Previous page"
                disabled={!pdfDocument || page <= 1}
              >
                <ChevronLeft aria-hidden="true" />
              </button>
              <label className="page-count">
                <span className="visually-hidden">Go to page</span>
                <input
                  type="number"
                  min={1}
                  max={pageCount || 1}
                  value={pageInput}
                  onChange={(event) => setPageInput(event.target.value)}
                  onBlur={commitPageInput}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      event.currentTarget.blur();
                    }
                  }}
                  aria-label="Go to page"
                />
                <span>{pageCount ? `${displayEnd === page ? "/" : `– ${displayEnd} /`} ${pageCount}` : "of —"}</span>
              </label>
              <button
                type="button"
                className="reader-icon"
                onClick={() => navigate("next")}
                aria-label="Next page"
                disabled={!pdfDocument || displayEnd >= pageCount}
              >
                <ChevronRight aria-hidden="true" />
              </button>
            </div>
            <a className="reader-tool reader-download" href={PDF_URL} download={DOWNLOAD_NAME}>
              <Download aria-hidden="true" /><span>Download</span>
            </a>
          </div>

          <div className={`reader-layout${contentsOpen ? " contents-visible" : ""}`}>
            {contentsOpen && (
              <aside className="book-contents" id="book-contents" aria-label="Table of contents">
                <div className="contents-heading">
                  <span>In this lecture</span>
                  <button type="button" className="reader-icon" onClick={() => setContentsOpen(false)} aria-label="Close contents">
                    <span aria-hidden="true">×</span>
                  </button>
                </div>
                {chapters.length ? (
                  <div className="contents-items">
                    {chapters.map((chapter, index) => (
                      <button
                        key={`${chapter.title}-${chapter.page}-${index}`}
                        type="button"
                        className={`contents-item${page >= chapter.page && (index === chapters.length - 1 || page < chapters[index + 1].page) ? " is-current" : ""}`}
                        style={{ paddingLeft: `${8 + chapter.level * 12}px` }}
                        onClick={() => {
                          navigate("jump", chapter.page);
                          setContentsOpen(false);
                        }}
                      >
                        <span>{chapter.title}</span><small>{String(chapter.page).padStart(2, "0")}</small>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="contents-empty">Chapter bookmarks are not available in this edition. Use the page control to browse.</p>
                )}
              </aside>
            )}

            <div className="book-reading-area">
              <div
                ref={stageRef}
                className="book-stage"
                aria-label="Book pages. Use arrows, keyboard, or swipe to turn pages."
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                {!pdfDocument && (
                  <div className="book-loading" role="status">
                    {loadError ? <BookOpen aria-hidden="true" /> : <LoaderCircle className="book-spinner" aria-hidden="true" />}
                    <strong>{loadError ? "The book could not be opened" : "Preparing your reading experience"}</strong>
                    <span>{loadError || loadingMessage}</span>
                    {loadError ? (
                      <a className="book-action book-action-primary" href={PDF_URL} download={DOWNLOAD_NAME}>Download the PDF</a>
                    ) : (
                      <progress max={100} value={progress ?? undefined} aria-label="Loading progress" />
                    )}
                  </div>
                )}
                <div className="book-spread">
                  <div className="book-sheet book-sheet-left" hidden={leftPage === 0}>
                    <canvas ref={leftCanvasRef} aria-label={`Page ${leftPage}`} />
                  </div>
                  <div className="book-gutter" aria-hidden="true" />
                  <div className="book-sheet book-sheet-right" hidden={rightPage === 0}>
                    <canvas ref={rightCanvasRef} aria-label={`Page ${rightPage}`} />
                  </div>
                  <div key={page} className={`page-turn${turnDirection ? ` is-${turnDirection}` : ""}`} aria-hidden="true" />
                </div>
              </div>
              <div className="reader-caption">
                <span>{currentChapter?.title ?? "The inaugural lecture"}</span>
                <span role="status" aria-live="polite">{readerMessage}</span>
              </div>
            </div>
          </div>
          <p className="reader-hint"><span aria-hidden="true">←</span> Use the arrows, keyboard, or swipe to turn pages <span aria-hidden="true">→</span></p>
        </section>

        <section className="book-note" aria-label="About this digital edition">
          <p className="book-eyebrow"><span />A considered reading experience</p>
          <p>
            The complete lecture is presented in its original page design. Open the contents to jump to a chapter,
            read in a two-page spread on desktop, or turn pages one at a time on mobile.
          </p>
          <a href={PDF_URL} download={DOWNLOAD_NAME}>Prefer the original file? Download the PDF <Download aria-hidden="true" /></a>
        </section>
      </div>
    </div>
  );
}

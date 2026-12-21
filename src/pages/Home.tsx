import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { EMPTY_DOC } from "@/lib/content-migration";
import { playSound } from "@/lib/sound";

const FEATURES = [
  {
    id: "verses",
    title: "أدرج الآيات بسرعة",
    description:
      "اكتب / داخل النص، وابحث بأي كلمة من الآية، ثم اختر النتيجة لتظهر منسّقة مع مرجعها.",
    video: "/demos/verses",
    poster: "/demos/verses-poster.jpg",
    alt: "إدراج آية قرآنية داخل المحرر عبر البحث بالشرطة المائلة",
  },
  {
    id: "publish",
    title: "انشر مقالك للقراءة",
    description:
      "حوّل مقالك إلى صفحة قراءة عامة هادئة على رابط باسمك، مع فهرس محتويات وآيات منسّقة.",
    video: "/demos/publish",
    poster: "/demos/publish-poster.jpg",
    alt: "نشر المقال من المحرر وفتح صفحة القراءة العامة",
  },
  {
    id: "autosave",
    title: "يعمل دون اتصال",
    description:
      "حفظ تلقائي فوري على جهازك، مع تصدير PDF وHTML وMarkdown وJSON.",
    video: "/demos/autosave",
    poster: "/demos/autosave-poster.jpg",
    alt: "الكتابة في المحرر مع حفظ تلقائي على الجهاز",
  },
];


function FeatureVideo({
  video,
  poster,
  alt,
}: {
  video: string;
  poster: string;
  alt: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            void element.play().catch(() => undefined);
          } else {
            element.pause();
          }
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <video
      ref={videoRef}
      className="block aspect-[1024/592] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.015]"
      autoPlay
      loop
      muted
      playsInline
      preload="metadata"
      poster={poster}
      aria-label={alt}
    >
      <source src={`${video}.webm`} type="video/webm" />
      <source src={`${video}.mp4`} type="video/mp4" />
    </video>
  );
}

export function Home() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleStart = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const page = await db.pages.get(1);
      if (!page) {
        const now = new Date().toISOString();
        await db.pages.add({
          id: 1,
          name: "مرحباً بك",
          content: JSON.stringify(EMPTY_DOC),
          description: "دليل البداية السريعة",
          createdAt: now,
          updatedAt: now,
        });
      }
      navigate("/pages/1");
    } catch (err) {
      console.error("Error opening page:", err);
      playSound("error", { emphasis: "subtle" });
      setError("حدث خطأ أثناء فتح المحرر، حاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen overflow-x-hidden bg-background text-foreground"
    >
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
        <nav className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
          <a
            href="#"
            className="flex items-center gap-2.5"
            aria-label="كمّل"
            data-ruido=""
            data-ruido-emphasis="subtle"
          >
            <img
              src="/logo.png"
              alt=""
              className="h-7 w-7 rounded-[7px] object-cover"
              draggable={false}
            />
            <span className="font-display text-[19px] font-bold leading-none">
              كمّل
            </span>
          </a>

          <div className="hidden items-center gap-7 text-[13.5px] font-medium text-muted-foreground md:flex">
            <a
              href="#features"
              data-ruido=""
              data-ruido-emphasis="subtle"
              className="transition-colors hover:text-foreground"
            >
              المميزات
            </a>
            <a
              href="#how"
              data-ruido=""
              data-ruido-emphasis="subtle"
              className="transition-colors hover:text-foreground"
            >
              كيف يعمل
            </a>
            <a
              href="#start"
              data-ruido=""
              data-ruido-emphasis="subtle"
              className="transition-colors hover:text-foreground"
            >
              ابدأ الكتابة
            </a>
          </div>

          <Button
            type="button"
            onClick={handleStart}
            disabled={loading}
            className="h-9 rounded-lg px-4 text-[13px]"
          >
            {loading ? "جارٍ الفتح…" : "ابدأ الكتابة"}
          </Button>
        </nav>
      </header>

      <main>
        <section className="mx-auto flex w-full max-w-4xl flex-col items-center px-5 pb-12 pt-20 text-center sm:px-8 sm:pb-16 sm:pt-28">
          <h1 className="font-display text-[38px] font-bold leading-[1.32] tracking-[-0.02em] text-foreground sm:text-[54px] lg:text-[60px]">
            <span className="block">اكتب بتركيز.</span>
            <span className="block">وأدرج آية في لحظة.</span>
          </h1>

          <p className="mt-5 max-w-[590px] text-[15px] leading-[1.9] text-muted-foreground sm:text-[17px]">
            محرر عربي بسيط للكتابة والآيات القرآنية. اكتب /، أو اسأل مساعد
            القرآن، وأكمل نصك — ثم انشره على صفحة قراءة أنيقة، مع حفظ محلي
            وتصدير.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button
              type="button"
              size="lg"
              onClick={handleStart}
              disabled={loading}
              className="h-11 rounded-lg px-6 text-[14.5px]"
            >
              {loading ? "جارٍ الفتح…" : "ابدأ الكتابة الآن"}
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="h-11 rounded-lg border-border px-6 text-[14.5px]"
            >
              <a href="#features">اكتشف المميزات</a>
            </Button>
          </div>

          {error && (
            <p role="alert" className="mt-4 text-xs text-destructive">
              {error}
            </p>
          )}

        </section>

        <section
          id="how"
          className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8 sm:pb-24"
        >
          <Card className="gap-0 overflow-hidden rounded-xl border-border bg-card p-0 shadow-sm">
            <picture>
              <source srcSet="/landing-app.webp" type="image/webp" />
              <img
                src="/landing-app.png"
                alt="لقطة من محرر كمّل تعرض مقالاً عربياً مع آيات قرآنية منسّقة"
                width={1280}
                height={800}
                className="block h-auto w-full"
                draggable={false}
              />
            </picture>
          </Card>
        </section>

        <section id="features" className="border-y border-border bg-muted/30">
          <div className="mx-auto flex w-full max-w-7xl flex-col px-5 py-20 sm:px-8 sm:py-28">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="font-display text-[30px] font-bold leading-snug text-foreground sm:text-[38px]">
                أدوات قليلة، تجربة كتابة كاملة.
              </h2>
              <p className="mt-3 text-[14.5px] leading-[1.85] text-muted-foreground sm:text-[16px]">
                كل ما تحتاجه لتكتب نصاً عربياً متقناً، دون زحام أو تعقيد.
              </p>
            </div>

            <div className="mt-16 flex flex-col gap-20 sm:mt-24 sm:gap-28">
              {FEATURES.map((feature, index) => {
                const mediaFirst = index % 2 === 1;
                return (
                  <div
                    key={feature.id}
                    className="grid items-center gap-8 md:grid-cols-5 md:gap-16"
                  >
                    <div
                      className={`max-w-md md:col-span-2 ${
                        mediaFirst ? "md:order-2" : ""
                      }`}
                    >
                      <h3 className="font-display text-[24px] font-bold leading-snug text-foreground sm:text-[28px]">
                        {feature.title}
                      </h3>
                      <p className="mt-3 text-[15px] leading-[1.9] text-muted-foreground sm:text-[16px]">
                        {feature.description}
                      </p>
                    </div>

                    <div
                      className={`group overflow-hidden rounded-xl border border-border bg-card shadow-sm md:col-span-3 ${
                        mediaFirst ? "md:order-1" : ""
                      }`}
                    >
                      <FeatureVideo
                        video={feature.video}
                        poster={feature.poster}
                        alt={feature.alt}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section
          id="start"
          className="mx-auto flex w-full max-w-6xl flex-col items-center px-5 py-20 text-center sm:px-8 sm:py-28"
        >
          <h2 className="font-display text-[30px] font-bold leading-snug text-foreground sm:text-[38px]">
            ابدأ صفحتك الأولى الآن.
          </h2>
          <Button
            type="button"
            size="lg"
            onClick={handleStart}
            disabled={loading}
            className="mt-8 h-11 rounded-lg px-6 text-[14.5px]"
          >
            {loading ? "جارٍ الفتح…" : "ابدأ الكتابة"}
          </Button>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-5 py-6 text-xs text-muted-foreground sm:flex-row sm:px-8">
          <span className="font-display text-[15px] font-bold text-foreground">
            كمّل
          </span>
          <div className="flex items-center gap-5">
            <a
              href="#features"
              data-ruido=""
              data-ruido-emphasis="subtle"
              className="transition-colors hover:text-foreground"
            >
              المميزات
            </a>
            <a
              href="#how"
              data-ruido=""
              data-ruido-emphasis="subtle"
              className="transition-colors hover:text-foreground"
            >
              كيف يعمل
            </a>
            <a
              href="https://github.com/benotsman-youssuf/kamil"
              target="_blank"
              rel="noopener noreferrer"
              data-ruido=""
              data-ruido-emphasis="subtle"
              className="transition-colors hover:text-foreground"
            >
              GitHub
            </a>
          </div>
          <p>© 2026 كمّل · جميع الحقوق محفوظة</p>
        </div>
      </footer>
    </div>
  );
}

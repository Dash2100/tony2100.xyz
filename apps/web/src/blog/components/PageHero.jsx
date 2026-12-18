/** Solid banner at the top of the list pages. */
export default function PageHero({ title, subtitle }) {
  return (
    <div className="relative w-full h-40 sm:h-44 md:h-56 rounded-3xl md:rounded-[35px] bg-[var(--card-2)] shadow-inner flex items-center justify-center mt-1 md:mt-0">
      <div className="flex flex-col items-center gap-2 md:gap-3 px-6 text-center">
        <h1 className="text-3xl md:text-4xl font-bold text-[var(--ink)] noto-font">{title}</h1>
        <h2 className="text-[15px] sm:text-base md:text-xl text-[var(--ink)]/80 noto-font leading-relaxed">{subtitle}</h2>
      </div>
    </div>
  );
}

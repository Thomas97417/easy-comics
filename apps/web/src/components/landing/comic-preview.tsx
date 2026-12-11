export function ComicPreview() {
  return (
    <figure className="comic-preview">
      <div
        role="img"
        aria-label="Une messagère en manteau orange traverse une cité futuriste et aperçoit une sentinelle."
      >
        <div aria-hidden="true">
          <div className="preview-sheet-back" />
          <div className="preview-sheet">
            <div className="preview-sheet-title">
              <span>Le signal</span>
              <strong>La Cité d’Apex</strong>
            </div>
            <img
              src="/comic/la-ville-basse.webp"
              width={1078}
              height={430}
              alt=""
              fetchPriority="high"
            />
            <div className="grid min-h-0 grid-cols-2 gap-[inherit]">
              <img src="/comic/le-messager.webp" width={534} height={542} alt="" />
              <img src="/comic/la-sentinelle.webp" width={534} height={542} alt="" />
            </div>
            <img src="/comic/le-signal.webp" width={1078} height={442} alt="" />
          </div>
          <span className="preview-spark right-[12%] top-[13%] w-[9%] rotate-12" />
          <span className="preview-spark right-[7%] top-[24%] w-[4%] -rotate-12" />
          <span className="preview-spark bottom-[19%] left-[10%] w-[5%] rotate-12" />
          <span className="preview-dialogue">Tu l’as entendu ?</span>
        </div>
      </div>
      <figcaption className="absolute inset-x-0 bottom-3 z-10 px-4 text-center text-[11px] font-medium text-[#493872] sm:bottom-4 sm:text-xs">
        Planche d’exemple <span aria-hidden="true">·</span> <cite>La Cité d’Apex</cite>
      </figcaption>
    </figure>
  );
}

function MediaCard({ image, title, subtitle, className = '' }) {
  return (
    <article className={`group overflow-hidden rounded-2xl border border-white/10 ${className}`}>
      <div className="aspect-[4/3] overflow-hidden">
        <img
          src={image}
          alt={title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      </div>
      {(title || subtitle) && (
        <div className="bg-black/80 p-4">
          {title ? (
            <h3 className="font-display text-lg font-bold uppercase tracking-tight text-white">
              {title}
            </h3>
          ) : null}
          {subtitle ? <p className="mt-1 text-xs text-white/60">{subtitle}</p> : null}
        </div>
      )}
    </article>
  )
}

export default MediaCard

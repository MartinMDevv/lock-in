/** Las iniciales de la cuenta en un círculo. Decorativo: el nombre va escrito al lado. */
export function Avatar({ iniciales, className }: { iniciales: string; className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full border border-line bg-surface-raised text-caption font-medium text-ink-muted ${className}`}
    >
      {iniciales}
    </span>
  )
}

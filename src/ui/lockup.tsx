// Marca do app: frasco do logo (no azul de acento) + "Peptide Tracker". Decorativa; usada no cabeçalho fixo e no relatório.
export function Lockup() {
  return (
    <span className="flex items-center gap-2.5 text-texto">
      <svg viewBox="12 3 24 41.5" height="22" aria-hidden="true" fill="currentColor" className="text-acento">
        <rect x="15" y="3" width="18" height="6" rx="2" /><rect x="17" y="9" width="14" height="3.5" rx="1" />
        <path fillRule="evenodd" d="M19.5 13.5 H28.5 V15.5 C28.5 18 36 18.5 36 22.5 V39 Q36 44.5 30.5 44.5 H17.5 Q12 44.5 12 39 V22.5 C12 18.5 19.5 18 19.5 15.5 Z M16 22 H32 V28.5 Q24 31 16 28.5 Z" />
      </svg>
      <span className="text-[17px] leading-none font-normal tracking-[-0.015em] whitespace-nowrap text-fraco"><b className="font-semibold text-texto">Peptide</b> Tracker</span>
    </span>
  )
}

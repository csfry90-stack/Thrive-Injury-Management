// Thrive logo: the T with a rising leaf. In dark mode the white version shows
// instead (printed pages always use the navy one).
export function Brand({ tagline = false, print = false }: { tagline?: boolean; print?: boolean }) {
  const src = tagline ? "/brand/thrive-logo-tagline.svg" : "/brand/thrive-logo.svg";
  const width = tagline ? 220 : 180;
  return (
    <div className="brand">
      <img className={print ? "logo" : "logo logo-light"} src={src} alt="Thrive Injury Management and Prevention" width={width} />
      {print ? null : <img className="logo logo-dark" src="/brand/thrive-logo-white.svg" alt="" aria-hidden="true" width={180} />}
    </div>
  );
}

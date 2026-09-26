type BrandLogoProps = {
  compact?: boolean;
  inverted?: boolean;
};

export function BrandLogo({ compact = false, inverted = false }: BrandLogoProps) {
  return (
    <span
      aria-label="HO Data"
      className={`brand-logo${compact ? " compact" : ""}${
        inverted ? " inverted" : ""
      }`}
    >
      <span className="brand-ho" aria-hidden="true">
        <b>H</b>
        <span className="brand-chart">
          <i />
          <i />
          <i />
        </span>
      </span>
      <strong>DATA</strong>
    </span>
  );
}

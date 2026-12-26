import { ALL_CURRENCIES, currencyName, POPULAR_CURRENCIES } from "@/lib/currencies";

export type CurrencyOption = { code: string; name: string; popular: boolean };

/**
 * The currency list, built on the server. Browsers ship different currency data than Node,
 * so client components get this list as a prop instead of computing it (no hydration mismatch).
 */
export function currencyOptions(lang = "en"): CurrencyOption[] {
  const popular = POPULAR_CURRENCIES.map((code) => ({ code, name: currencyName(code, lang), popular: true }));
  const rest = ALL_CURRENCIES.filter((c) => !POPULAR_CURRENCIES.includes(c)).map((code) => ({ code, name: currencyName(code, lang), popular: false }));
  return [...popular, ...rest];
}

/** A plain <select> of every ISO currency, popular ones first. Typing a code jumps to it. */
export function CurrencySelect({
  options,
  name,
  defaultValue,
  value,
  onChange,
  className = "input",
  id,
  popularLabel = "Popular",
  allLabel = "All currencies",
}: {
  options: CurrencyOption[];
  name?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (code: string) => void;
  className?: string;
  id?: string;
  popularLabel?: string;
  allLabel?: string;
}) {
  const option = (c: CurrencyOption) => (
    <option key={c.code} value={c.code}>
      {c.code} · {c.name}
    </option>
  );
  return (
    <select
      id={id}
      name={name}
      className={className}
      {...(value !== undefined ? { value } : { defaultValue })}
      onChange={onChange ? (e) => onChange(e.target.value) : undefined}
    >
      <optgroup label={popularLabel}>{options.filter((o) => o.popular).map(option)}</optgroup>
      <optgroup label={allLabel}>{options.filter((o) => !o.popular).map(option)}</optgroup>
    </select>
  );
}

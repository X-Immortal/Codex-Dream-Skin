// Keep the theme before appearance overrides and compile its selectors with the platform CSS.
export function composeAtelierCss(base, theme) {
  const slot = "/* __DREAM_THEME_CSS__ */";
  const scope = "__DREAM_ANNOTATION_SCOPE__";
  if (base.split(slot).length !== 2 || base.split(scope).length !== 3) {
    throw new Error("Expected one theme slot and two annotation spacing rules in runtime/dream-skin.css");
  }
  if (theme !== null && !theme.trim()) throw new Error("runtime/atelier.css is empty");

  // Atelier leaves the native spacing intact for streaming and finalized messages.
  const spacingScope = theme === null ? "" :
    ':where(:not([data-dream-theme-id="claude-maid-atelier"], [data-dream-theme-id="claude-maid-atelier-dark"]))';
  return base.replaceAll(scope, spacingScope).replace(slot, () => theme?.trimEnd() ?? "");
}

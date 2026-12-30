const words = (text: string) => text.normalize("NFKD").toLowerCase()
  .replace(/\([^()]*\)/g, "").split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean).join(" ");

/**
 * O nome lido pelo leitor de tela precisa conter o texto que aparece no botão,
 * na mesma ordem, para que o comando de voz encontre o que a pessoa vê (WCAG 2.5.3).
 * Quando o nome da ação não traz esse texto, ele entra depois da ação.
 */
export function withVisible(action: string, visible: string) {
  const seen = words(visible);
  return !seen || (" " + words(action) + " ").includes(" " + seen + " ") ? action : action + ", " + visible;
}

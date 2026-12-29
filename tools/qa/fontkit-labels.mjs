// Mesma identificação no ensaio isolado e nos testes sem rede.
export function labels({ license, licenses }, files) {
  const notices = files.filter(path => /^(?:licen[cs]e|copying|notice)(?:[.-].+)?$/i.test(path)).sort();
  // Manifestos antigos podem declarar uma licença em "licenses". Não
  // combinar uma lista de termos diferentes sem a expressão do publicador.
  const value = license ?? (Array.isArray(licenses) && licenses.length === 1 ? licenses[0] : null);
  const declared = typeof value === "string" ? value : value?.type;
  return { license: typeof declared === "string" ? declared : null, notices };
}

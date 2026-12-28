// Mesma identificação no ensaio isolado e nos testes sem rede.
export function labels({ license }, files) {
  const notices = files.filter(path => /^(?:licen[cs]e|copying|notice)(?:\..*)?$/i.test(path)).sort();
  return { license: typeof license === "string" ? license : null, notices };
}

import { SaxesParser } from "saxes";

export class XmlError extends Error {
  constructor(readonly status: 413 | 422, message: string) {
    super(message);
  }
}

export function invalid(message = "Estrutura MusicXML inválida."): never {
  throw new XmlError(422, message);
}

export function over(message = "O arquivo ultrapassa o limite de leitura."): never {
  throw new XmlError(413, message);
}

const decoder = new TextDecoder("utf-8", { fatal: true });
export function decode(bytes: Uint8Array) {
  try {
    return decoder.decode(bytes);
  } catch {
    return invalid("Codificação inválida. Use MusicXML em UTF-8.");
  }
}

export type Node = { name: string; attrs: Record<string, string>; children: Node[]; text: string };
export const all = (node: Node, name: string) => node.children.filter(n => n.name === name);
export const child = (node: Node, name: string) => node.children.find(n => n.name === name);
export const value = (node: Node, name: string) => child(node, name)?.text.trim();

export function required(node: Node, name: string) {
  const found = all(node, name);
  return found.length === 1 ? found[0]! : invalid("Esperado um elemento " + name + ".");
}

export function integer(input: string | undefined, min: number, max: number, label: string) {
  const n = Number(input);
  if (!input || !/^[+-]?\d+(?:\.0+)?$/.test(input) || !Number.isSafeInteger(n) || n < min || n > max) {
    invalid("Valor incompatível em " + label + ".");
  }
  return n;
}

// O identificador público padrão é apenas metadado. Nunca resolver DTD,
// declarar entidades ou aceitar subconjuntos internos, URLs livres ou XInclude.
const publicId = /^score-(partwise|timewise)\s+PUBLIC\s+["']-\/\/Recordare\/\/DTD MusicXML (?:3\.1|4\.0) (?:Partwise|Timewise)\/\/EN["']\s+["']https?:\/\/www\.musicxml\.org\/dtds\/\1\.dtd["']$/;

export function tree(bytes: Uint8Array): Node {
  const parser = new SaxesParser({ xmlns: false });
  const stack: Node[] = [];
  let root: Node | undefined;
  let count = 0;
  let attributes = 0;
  parser.on("error", () => invalid("XML malformado na linha " + parser.line + "."));
  parser.on("doctype", declaration => {
    if (!publicId.test(declaration.trim())) invalid("Declaração externa ou entidade XML bloqueada.");
  });
  parser.on("processinginstruction", () => invalid("Instrução de processamento XML bloqueada."));
  parser.on("attribute", attr => {
    if (++attributes > 64 || attr.name.length > 128 || attr.value.length > 4096) over();
    if (/^(?:.*:)?(?:href|src|source)$/i.test(attr.name)) invalid("Vínculo externo bloqueado.");
  });
  parser.on("opentag", tag => {
    if (++count > 240000 || stack.length >= 64 || tag.name.length > 128) over();
    if (tag.name.includes(":") || tag.name === "include") invalid("Extensão XML incompatível.");
    if (!root && parser.xmlDecl.encoding && !/^utf-?8$/i.test(parser.xmlDecl.encoding)) {
      invalid("Use MusicXML em UTF-8.");
    }
    const node: Node = { name: tag.name, attrs: tag.attributes, children: [], text: "" };
    if (!root) root = node;
    else stack.at(-1)?.children.push(node);
    stack.push(node);
    attributes = 0;
  });
  const append = (text: string) => {
    const element = stack.at(-1);
    if (!element) return;
    if (element.text.length + text.length > 65536) over("Texto XML longo demais.");
    element.text += text;
  };
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", () => { stack.pop(); });
  parser.write(decode(bytes)).close();
  return root ?? invalid("Documento XML vazio.");
}

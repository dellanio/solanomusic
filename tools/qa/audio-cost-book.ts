import { strToU8, zipSync } from "fflate";
import { billable, capacity, parseRates, type ServiceReport, type ServiceSample } from "./audio-cost";

const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const safe = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const xml = (s: string) => strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s);
const cells = (ref: string, v?: string | number, style = 0) => {
  const tag = '<c r="' + ref + '" s="' + style + '"';
  if (v === undefined) return tag + '/>';
  return typeof v === "string" ? tag + ' t="inlineStr"><is><t>' + safe(v) + '</t></is></c>' :
    tag + '><v>' + v + '</v></c>';
};
function formula(ref: string, expression: string, value?: number, style = 3) {
  const cache = value === undefined ? '' : '<v>' + value + '</v>';
  return '<c r="' + ref + '" s="' + style + '"><f>' + safe(expression) + '</f>' + cache + '</c>';
}
const row = (n: number, content: string, height = 18) =>
  '<row r="' + n + '" ht="' + height + '" customHeight="1">' + content + '</row>';
const col = (i: number) => String.fromCharCode(65 + i);
const heading = (n: number, titles: string[]) => row(n, titles.map((t, i) => cells(col(i) + n, t, 1)).join(""), 23);
function sheet(widths: number[], data: string[], freeze: number, extra: string) {
  const cols = widths.map((w,i) => '<col min="' + (i+1) + '" max="' + (i+1) + '" width="' + w + '" customWidth="1"/>');
  return xml('<worksheet xmlns="' + main + '"><sheetViews><sheetView workbookViewId="0" showGridLines="0">' +
    '<pane ySplit="' + freeze + '" topLeftCell="A' + (freeze+1) + '" activePane="bottomLeft" state="frozen"/>' +
    '</sheetView></sheetViews><cols>' + cols.join("") + '</cols><sheetData>' + data.join("") +
    '</sheetData>' + extra + '</worksheet>');
}

function details(samples: ServiceSample[]) {
  const data = [heading(1, ["Rodada","Áudio (s)","Entrada (ms)","Início (ms)","Motor de (ms)","Motor até (ms)",
    "Pronto (ms)","Baixado (ms)","CPU usuário (µs)","CPU sistema (µs)","RSS máx. (B)","MP3 (B)",
    "Leituras","Gravações","Exclusões","Fila (ms)","Motor (ms)","Sem fila (ms)","CPU (s)",
    "RSS inicial (B)","RSS final (B)","Amostras de RSS"])];
  for (const s of samples) {
    const i = s.run + 1;
    const values = [s.run, s.musicSeconds, s.queuedMs, s.claimedMs, s.renderStartMs, s.renderEndMs, s.readyMs,
      s.downloadedMs, s.userUs, s.systemUs, s.rssPeak, s.bytes, s.reads, s.writes, s.deletes];
    const wait = s.claimedMs - s.queuedMs;
    data.push(row(i, values.map((v,j) => cells(col(j) + i, v, j >= 2 && j <= 7 ? 4 : 0)).join("") +
      formula("P"+i, "D"+i+"-C"+i, wait, 4) +
      formula("Q"+i, "F"+i+"-E"+i, s.renderEndMs - s.renderStartMs, 4) +
      formula("R"+i, "G"+i+"-P"+i, s.readyMs - wait, 4) +
      formula("S"+i, "(I"+i+"+J"+i+")/1000000", (s.userUs+s.systemUs)/1e6, 4) +
      cells("T"+i, s.rssStart) + cells("U"+i, s.rssEnd) + cells("V"+i, s.memorySamples)));
  }
  return sheet([11,12,16,16,17,17,16,16,20,20,16,14,12,12,12,14,14,17,13,17,17,20], data, 1,
    '<autoFilter ref="A1:V31"/>');
}

function model(summary: ServiceReport, input?: unknown) {
  if (!summary.perMinute) throw new Error("A planilha exige 30 medições válidas.");
  const rates = input === undefined ? undefined : parseRates(input);
  const cost = summary.cost;
  const range = (letter: string) => "'Medições'!" + letter + "2:" + letter + "31";
  const sum = (letter: string) => "SUM(" + range(letter) + ")";
  const duration = sum("H") + "/1000";
  const meta = [
    ["CPU alocada · vCPU-s", duration + "*$B$18/$B$3", "Do pedido ao fim da leitura, incluindo a fila local."],
    ["Memória alocada · GiB-s", duration + "*$B$19/$B$3", "Mesma duração, multiplicada pela capacidade."],
    ["Chamadas", "COUNT(" + range("A") + ")*$B$20/$B$3", "Um pedido e uma leitura por entrega."],
    ["Leituras", sum("M") + "/$B$3", "Operações lógicas no banco em memória."],
    ["Gravações", sum("N") + "/$B$3", "Incluem as partes do arquivo entregável."],
    ["Exclusões", sum("O") + "/$B$3", "Somente no intervalo medido."],
    ["Transferência · GiB", sum("L") + "/1073741824/$B$3", "Hipótese de um download completo por pedido."],
    ["Armazenamento · GiB-h", "B13*$B$21", "Tamanho do MP3 pelo prazo máximo de retenção."],
  ] as const;
  const total = 'IF(ISNUMBER(D15),D15,"")';
  const data = [
    row(1, cells("A1", "SolanoMusic · Custo estimado por minuto de áudio", 5), 29),
    row(2, cells("A2","Moeda (3 letras)") + cells("B2",rates?.currency,2) + cells("C2","Custo por minuto",1) +
      formula("D2",total,cost?.perMinute,6) + cells("E2","Use uma moeda comum para todas as tarifas.")),
    row(3, cells("A3","Minutos musicais") + formula("B3",sum("B")+"/60",summary.minutes,4) +
      cells("C3","p95 sem fila (s)",1) + formula("D3","SMALL("+range("R")+",29)/1000",summary.serviceMs.p95!/1000,4) +
      cells("E3","Meta de 90 segundos por arquivo de 3 minutos.")),
    row(4, cells("A4","Preencha as células amarelas. Use zero apenas para uma tarifa confirmada como gratuita.")),
    heading(6, ["Recurso","Uso por minuto","Tarifa por unidade","Custo por minuto","Base de cálculo"]),
  ];
  for (const [index,key] of billable.entries()) {
    const i = index + 7;
    const [name, qty, basis] = meta[index]!;
    const charge = 'IF(AND(ISNUMBER(C'+i+'),C'+i+'>=0),B'+i+'*C'+i+',"")';
    data.push(row(i, cells("A"+i,name) + formula("B"+i,qty,summary.perMinute[key]) +
      cells("C"+i,rates?.[key],2) + formula("D"+i,charge,cost?.componentsPerMinute[key]) + cells("E"+i,basis)));
  }
  const letters = [1,2,3].map(i => 'ISNUMBER(FIND(MID(B2,'+i+',1),"ABCDEFGHIJKLMNOPQRSTUVWXYZ"))').join(",");
  const complete = 'AND(LEN(B2)=3,' + letters + ',COUNT(C7:C14)=8,MIN(C7:C14)>=0)';
  data.push(
    row(15,cells("A15","Custo por minuto",1)+formula("D15",'IF('+complete+',SUM(D7:D14),"")',cost?.perMinute,6)),
    row(16,cells("A16","Custo da amostra",1)+formula("D16",'IF(ISNUMBER(D15),D15*$B$3,"")',cost?.total,6)),
    row(17,cells("A17","Condições do ensaio e uso observado",1),23),
    row(18,cells("A18","Limite de vCPU")+cells("B18",capacity.vcpus)),
    row(19,cells("A19","Limite de memória (GiB)")+cells("B19",capacity.gib)),
    row(20,cells("A20","Chamadas por entrega")+cells("B20",capacity.requests)),
    row(21,cells("A21","Retenção máxima (h)")+cells("B21",capacity.retentionHours)),
    row(22,cells("A22","CPU usada (s/min)")+formula("B22",sum("S")+"/$B$3",summary.perMinute.processCpuSeconds,4)),
    row(23,cells("A23","Pico RSS amostrado (MiB)")+
      formula("B23","MAX("+range("K")+")/1048576",summary.measured.rssPeakBytes/1048576,4)),
    row(25,cells("A25","Fonte dos dados · 30 exportações sequenciais na imagem isolada do serviço. Veja a aba Medições.")),
    row(26,cells("A26","A estimativa usa a capacidade alocada. A CPU observada e o pico de memória são informativos.")),
    row(27,cells("A27","Amostra sem tráfego externo. Confirme a unidade de cada tarifa com o provedor.")),
  );
  const merges = [1,4,17,25,26,27].map(i => '<mergeCell ref="A'+i+':E'+i+'"/>');
  return sheet([31,20,23,22,57], data, 6,
    '<mergeCells count="6">'+merges.join("")+'</mergeCells><dataValidations count="1">' +
    '<dataValidation type="decimal" operator="greaterThanOrEqual" showErrorMessage="1" allowBlank="1" ' +
    'error="Informe um número não negativo." sqref="C7:C14"><formula1>0</formula1></dataValidation></dataValidations>');
}

// XLSX usa o empacotador ZIP do projeto. O arquivo não inclui macros,
// vínculos externos, fórmulas oriundas de entrada ou uma tabela de preços.
const styles = '<styleSheet xmlns="'+main+'">' +
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="0.000000000"/>' +
  '<numFmt numFmtId="165" formatCode="0.000"/></numFmts>' +
  '<fonts count="4">'+["263A3B","193D3B","13499D","FFFFFF"].map((color,i) =>
    '<font>'+(i===1||i===3?'<b/>':'')+'<sz val="'+(i===3?14:10)+'"/><color rgb="FF'+color+'"/><name val="Arial"/></font>').join("")+
  '</fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
  ["E0EAE8","FFF4CD","164641"].map(c => '<fill><patternFill patternType="solid"><fgColor rgb="FF'+c+'"/><bgColor indexed="64"/></patternFill></fill>').join("")+
  '</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="7">'+[[0,0,0],[1,2,0],[2,3,164],[0,0,164],[0,0,165],[3,4,0],[1,2,164]].map(([font,fill,format]) =>
    '<xf numFmtId="'+format+'" fontId="'+font+'" fillId="'+fill+'" borderId="0" xfId="0" applyFont="1" ' +
    'applyFill="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>').join("")+
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

function links(items: [string, string][]) {
  return xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    items.map(([type, target], i) => '<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join("") +
    '</Relationships>');
}

export function workbook(samples: ServiceSample[], report: ServiceReport, rates?: unknown) {
  if (samples.length !== 30 || report.valid !== 30 || !report.perMinute) throw new Error("Medição incompleta.");
  const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  const parts = [
    ["workbook.xml","sheet.main"], ["styles.xml","styles"],
    ["worksheets/sheet1.xml","worksheet"], ["worksheets/sheet2.xml","worksheet"],
  ];
  const ordered = samples.slice().sort((a,b) => a.run-b.run);
  return zipSync({
    "[Content_Types].xml": xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
      '<Default Extension="xml" ContentType="application/xml"/>'+
      parts.map(([path,type]) => '<Override PartName="/xl/'+path+'" ContentType="'+mime+type+'+xml"/>').join("")+'</Types>'),
    "_rels/.rels": links([["officeDocument","xl/workbook.xml"]]),
    "xl/workbook.xml": xml('<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+
      '<sheet name="Custo por minuto" sheetId="1" r:id="rId1"/><sheet name="Medições" sheetId="2" r:id="rId2"/>'+
      '</sheets><calcPr calcId="191029" calcMode="auto" fullCalcOnLoad="1"/></workbook>'),
    "xl/_rels/workbook.xml.rels": links([["worksheet","worksheets/sheet1.xml"],["worksheet","worksheets/sheet2.xml"],
      ["styles","styles.xml"]]),
    "xl/styles.xml": xml(styles),
    "xl/worksheets/sheet1.xml": model(report, rates),
    "xl/worksheets/sheet2.xml": details(ordered),
  }, { mtime: new Date(2000, 0, 1), level: 6 });
}

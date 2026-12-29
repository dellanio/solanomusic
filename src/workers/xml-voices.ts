// Preserva as quatro primeiras vozes antigas de cada pauta. As demais
// ocupam outro grupo de quatro, após todas as pautas da mesma parte.
export const xmlVoiceLimit = 8;
export function xmlVoice(staff: number, index: number, staffCount: number) {
  return (index < 4 ? 0 : staffCount * 4) + staff * 4 + index % 4 + 1;
}

export function pianoVoiceOwner(number: number) {
  return Math.floor((number - 1) / 4) % 2;
}

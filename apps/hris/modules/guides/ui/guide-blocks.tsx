import type { GuideBlock } from '../rules/guide-pages';

type Block = GuideBlock & { url?: string };

/** Isi halaman panduan dari blok (bukan HTML). Gambar dibuka penuh di tab baru (diperbesar). */
export function GuideBlocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-3">
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'heading':
            return <h2 key={index} className="pt-2 text-lg font-semibold">{block.text}</h2>;
          case 'paragraph':
            return <p key={index} className="whitespace-pre-line text-sm leading-relaxed">{block.text}</p>;
          case 'bullets':
            return (
              <ul key={index} className="list-disc space-y-1 pl-5 text-sm">
                {block.items.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            );
          case 'image':
            return (
              <figure key={index} className="space-y-1">
                <a href={block.url} target="_blank" rel="noreferrer" title="Buka gambar ukuran penuh">
                  {/* eslint-disable-next-line @next/next/no-img-element -- berkas terlindungi lewat rute HRIS, bukan next/image */}
                  <img src={block.url} alt={block.caption || 'Gambar panduan'} loading="lazy" className="max-h-[28rem] w-auto max-w-full rounded-lg border border-line" />
                </a>
                {block.caption && <figcaption className="text-xs text-ink-muted">{block.caption}</figcaption>}
              </figure>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}

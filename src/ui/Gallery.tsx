/* A contact sheet of the catalog, for checking models: open /?gallery=1, optionally with
   &group=seating or &style=midcentury to narrow it, &find=word to match ids, or &variants=1 to see every color. */
import { useEffect, useMemo, useState } from 'react';
import { renderThumbnails } from '../engine/thumbnails';
import type { ThumbRequest } from '../engine/thumbnails';
import { groupOf, TRUST_LABEL, sizeTrust } from '../model/catalog';
import { inchesRound } from '../model/units';
import { getState } from '../store';
import { urlOption } from '../store/prefs';

export function Gallery() {
  const [pics, setPics] = useState<Record<string, string>>({});
  const requests = useMemo(() => {
    const group = urlOption('group');
    const every = urlOption('variants') === '1';
    const style = urlOption('style');
    const find = urlOption('find');
    const items = Object.values(getState().items).filter((i) => (!group || groupOf(i) === group) && (!style || i.style === style) && (!find || i.id.includes(find)));
    return items.flatMap((item): (ThumbRequest & { label: string })[] =>
      every && item.variants
        ? item.variants.map((v) => ({ item, variant: v.id, key: `${item.id}:${v.id}`, label: `${item.name} · ${v.name}` }))
        : [{ item, key: item.id, label: item.name }]);
  }, []);

  // &big=1 draws them large, and &from=x,y,z looks from that direction (x right, y up, z front)
  const big = urlOption('big') === '1';
  const from = urlOption('from');

  useEffect(() => {
    const view = { w: big ? 900 : 360, h: big ? 640 : 260, from: from ? (from.split(',').map(Number) as [number, number, number]) : undefined };
    renderThumbnails(requests, getState().items, (key, url) => setPics((p) => ({ ...p, [key]: url })), view);
  }, [requests, big, from]);

  return (
    <div className="gallery" style={big ? { gridTemplateColumns: 'repeat(auto-fill, minmax(700px, 1fr))' } : undefined}>
      {requests.map((r) => (
        <figure key={r.key}>
          {pics[r.key] ? <img src={pics[r.key]} alt="" /> : <div className="g-wait" />}
          <figcaption>
            <strong>{r.label}</strong>
            <span>{inchesRound(r.item.w)} × {inchesRound(r.item.d)} × {inchesRound(r.item.h)} · {TRUST_LABEL[sizeTrust(r.item)]}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

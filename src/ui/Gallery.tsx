/* A contact sheet of the catalog, for checking models: open /?gallery=1, optionally with
   &group=seating or &style=midcentury to narrow it, or &variants=1 to see every color. */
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
    const items = Object.values(getState().items).filter((i) => (!group || groupOf(i) === group) && (!style || i.style === style));
    return items.flatMap((item): (ThumbRequest & { label: string })[] =>
      every && item.variants
        ? item.variants.map((v) => ({ item, variant: v.id, key: `${item.id}:${v.id}`, label: `${item.name} · ${v.name}` }))
        : [{ item, key: item.id, label: item.name }]);
  }, []);

  useEffect(() => {
    renderThumbnails(requests, getState().items, (key, url) => setPics((p) => ({ ...p, [key]: url })), { w: 360, h: 260 });
  }, [requests]);

  return (
    <div className="gallery">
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

/** What the colours of the drawings and the model mean. */
export function HeatKey({ mine = false }: { mine?: boolean }) {
  return (
    <ul className="heat-key" aria-label="Colours">
      <li><span data-heat="open" />Open</li>
      <li><span data-heat="late" />Some late</li>
      <li><span data-heat="clear" />Nothing open</li>
      {mine && <li><span data-mine />Your room</li>}
    </ul>
  );
}

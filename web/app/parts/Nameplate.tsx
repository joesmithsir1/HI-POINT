import logo from '../../shared/hi-pointe-logo.webp';

export function Nameplate({ name, onCrestClick }: { name: string; onCrestClick?: () => void }) {
  return (
    <div class="nameplate">
      <div class="crest nameplate-crest" onClick={onCrestClick}>
        <img src={logo} alt="Hi-Pointe Cannabis" width="960" height="484" draggable={false} />
      </div>
      <div class="nameplate-rule" aria-hidden="true">
        <span />
      </div>
      <p class="nameplate-name">{name}</p>
    </div>
  );
}

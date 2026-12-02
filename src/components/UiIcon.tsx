import { getAssetPath } from '../assets/manifest';

export type UiIconName = 'caretUp' | 'caretDown' | 'close' | 'plus' | 'warning' | 'lock' | 'play' | 'sound' | 'mute' | 'reset' | 'pause';
export function UiIcon({ name }: { name: UiIconName }) {
  return <img className="ui-pixel-icon" data-ui-icon={name} src={getAssetPath(`ui.icon.${name}`)} width={24} height={24} alt="" aria-hidden="true" draggable={false} />;
}

import type { AlertButton } from 'react-native';
import { colors, fonts } from '../theme';

const buttonStyle = (b: AlertButton) => {
  const base = 'min-height:44px;padding:0 18px;border-radius:12px;font:700 15px system-ui;cursor:pointer;';
  if (b.style === 'destructive') return `${base}background:#fff;border:1.5px solid ${colors.danger};color:${colors.danger}`;
  if (b.style === 'cancel') return `${base}background:#fff;border:1.5px solid ${colors.blue};color:${colors.blue}`;
  return `${base}background:${colors.pink};border:0;color:${colors.text}`;
};

/** Avisos y confirmaciones en Windows, con los mismos parámetros que Alert en el teléfono. */
export const Alert = {
  alert(title: string, message?: string, buttons: AlertButton[] = [{ text: 'Aceptar' }]) {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('style', `border:0;border-radius:20px;padding:24px;width:min(440px,90vw);box-sizing:border-box;background:${colors.surfaceSoft};color:${colors.text}`);
    const heading = document.createElement('h2');
    heading.textContent = title;
    heading.setAttribute('style', `margin:0 0 8px;font:20px/27px ${fonts.title}`);
    const text = document.createElement('p');
    text.textContent = message ?? '';
    text.setAttribute('style', 'margin:0 0 20px;font:15px/21px system-ui;overflow-wrap:anywhere');
    const row = document.createElement('div');
    row.setAttribute('style', 'display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end');

    const close = (button?: AlertButton) => {
      dialog.close();
      dialog.remove();
      button?.onPress?.();
    };
    for (const b of buttons) {
      const element = document.createElement('button');
      element.textContent = b.text ?? 'Aceptar';
      element.setAttribute('style', buttonStyle(b));
      element.onclick = () => close(b);
      row.append(element);
    }
    dialog.oncancel = (e) => {
      e.preventDefault();
      close(buttons.find((b) => b.style === 'cancel'));
    };
    dialog.append(heading, text, row);
    document.body.append(dialog);
    dialog.showModal();
  },
};
